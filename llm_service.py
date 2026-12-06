"""LLM Provider Service with Fallback Support"""
import asyncio
import json
import time
from typing import List, Dict, Any, Optional, AsyncGenerator
from dataclasses import dataclass
from enum import Enum
import structlog
import httpx
from openai import AsyncOpenAI
from openai.types.chat import ChatCompletionMessageParam

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.llm import LLMProvider, LLMProviderType, ModelPurpose

logger = structlog.get_logger()


class ProviderStatus(Enum):
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNHEALTHY = "unhealthy"
    UNKNOWN = "unknown"


@dataclass
class ModelConfig:
    id: str
    purpose: ModelPurpose
    max_tokens: int
    supports_streaming: bool = True
    supports_tools: bool = True


@dataclass
class LLMResponse:
    content: str
    model: str
    provider: str
    usage: Dict[str, int]
    latency_ms: int


@dataclass
class HealthCheckResult:
    provider_id: str
    provider_name: str
    status: ProviderStatus
    latency_ms: Optional[int] = None
    error: Optional[str] = None
    models_checked: int = 0


class LLMProviderClient:
    """Client for a specific LLM provider"""

    def __init__(self, provider: LLMProvider):
        self.provider = provider
        self.client: Optional[AsyncOpenAI] = None
        self._initialize_client()

    def _initialize_client(self):
        """Initialize the OpenAI-compatible client"""
        api_key = self.provider.api_key_encrypted
        # In production, decrypt the key here
        # For now, assume it's stored in plain text (dev only)
        base_url = self.provider.api_base_url

        if self.provider.provider_type == LLMProviderType.AZURE:
            # Azure OpenAI requires different initialization
            self.client = AsyncOpenAI(
                api_key=api_key,
                azure_endpoint=base_url,
                api_version="2024-02-01",
            )
        else:
            self.client = AsyncOpenAI(
                api_key=api_key,
                base_url=base_url,
                timeout=httpx.Timeout(self.provider.timeout_seconds),
                max_retries=self.provider.max_retries,
            )

    async def complete(
        self,
        messages: List[ChatCompletionMessageParam],
        model: str,
        temperature: float = 0.1,
        max_tokens: Optional[int] = None,
        tools: Optional[List[Dict]] = None,
        tool_choice: Optional[str] = None,
    ) -> LLMResponse:
        """Complete a chat request"""
        start_time = time.time()

        try:
            kwargs = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
            }
            if max_tokens:
                kwargs["max_tokens"] = max_tokens
            if tools:
                kwargs["tools"] = tools
                kwargs["tool_choice"] = tool_choice or "auto"

            response = await self.client.chat.completions.create(**kwargs)

            latency_ms = int((time.time() - start_time) * 1000)

            return LLMResponse(
                content=response.choices[0].message.content or "",
                model=model,
                provider=self.provider.name,
                usage={
                    "prompt_tokens": response.usage.prompt_tokens if response.usage else 0,
                    "completion_tokens": response.usage.completion_tokens if response.usage else 0,
                    "total_tokens": response.usage.total_tokens if response.usage else 0,
                },
                latency_ms=latency_ms,
            )

        except Exception as e:
            logger.error("LLM completion failed", provider=self.provider.name, model=model, error=str(e))
            raise

    async def stream_complete(
        self,
        messages: List[ChatCompletionMessageParam],
        model: str,
        temperature: float = 0.1,
        max_tokens: Optional[int] = None,
    ) -> AsyncGenerator[str, None]:
        """Stream a chat completion"""
        try:
            kwargs = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "stream": True,
            }
            if max_tokens:
                kwargs["max_tokens"] = max_tokens

            stream = await self.client.chat.completions.create(**kwargs)

            async for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content

        except Exception as e:
            logger.error("LLM streaming failed", provider=self.provider.name, model=model, error=str(e))
            raise

    async def health_check(self) -> HealthCheckResult:
        """Check provider health"""
        start_time = time.time()

        try:
            # Try a simple completion
            test_messages = [{"role": "user", "content": "Hello"}]
            # Use the first available model
            models = self.provider.models
            if not models:
                return HealthCheckResult(
                    provider_id=str(self.provider.id),
                    provider_name=self.provider.name,
                    status=ProviderStatus.UNHEALTHY,
                    error="No models configured",
                )

            test_model = models[0].get("id", "gpt-3.5-turbo")
            await self.complete(test_messages, test_model, max_tokens=5)

            latency_ms = int((time.time() - start_time) * 1000)

            return HealthCheckResult(
                provider_id=str(self.provider.id),
                provider_name=self.provider.name,
                status=ProviderStatus.HEALTHY,
                latency_ms=latency_ms,
                models_checked=1,
            )

        except Exception as e:
            latency_ms = int((time.time() - start_time) * 1000)
            return HealthCheckResult(
                provider_id=str(self.provider.id),
                provider_name=self.provider.name,
                status=ProviderStatus.UNHEALTHY,
                latency_ms=latency_ms,
                error=str(e),
            )


class LLMService:
    """Main LLM service with provider management and fallback"""

    def __init__(self):
        self._clients: Dict[str, LLMProviderClient] = {}
        self._primary_provider_id: Optional[str] = None
        self._fallback_chain: List[str] = []

    async def initialize(self):
        """Load providers from database"""
        async with AsyncSessionLocal() as db:
            from sqlalchemy import select
            result = await db.execute(
                select(LLMProvider).where(LLMProvider.is_active == True).order_by(LLMProvider.is_primary.desc())
            )
            providers = result.scalars().all()

            for provider in providers:
                try:
                    client = LLMProviderClient(provider)
                    self._clients[str(provider.id)] = client

                    if provider.is_primary:
                        self._primary_provider_id = str(provider.id)
                    if provider.is_fallback:
                        self._fallback_chain.append(str(provider.id))

                except Exception as e:
                    logger.error("Failed to initialize provider", provider=provider.name, error=str(e))

            # If no primary, use first available
            if not self._primary_provider_id and self._clients:
                self._primary_provider_id = list(self._clients.keys())[0]

            logger.info("LLM service initialized",
                       primary=self._primary_provider_id,
                       fallback_chain=self._fallback_chain,
                       total_providers=len(self._clients))

    def _get_provider_chain(self, task_type: Optional[str] = None) -> List[str]:
        """Get ordered list of providers to try"""
        chain = []

        # Task-specific override
        if task_type and settings.LLM_ROUTING.get("task_overrides", {}).get(task_type):
            preferred = settings.LLM_ROUTING["task_overrides"][task_type]
            if preferred in self._clients:
                chain.append(preferred)

        # Primary
        if self._primary_provider_id and self._primary_provider_id not in chain:
            chain.append(self._primary_provider_id)

        # Fallback chain
        for pid in self._fallback_chain:
            if pid not in chain:
                chain.append(pid)

        # Any remaining
        for pid in self._clients:
            if pid not in chain:
                chain.append(pid)

        return chain

    async def complete(
        self,
        messages: List[ChatCompletionMessageParam],
        model: Optional[str] = None,
        task_type: Optional[str] = None,
        **kwargs
    ) -> LLMResponse:
        """Complete with automatic fallback"""
        provider_chain = self._get_provider_chain(task_type)

        last_error = None
        for provider_id in provider_chain:
            client = self._clients.get(provider_id)
            if not client:
                continue

            # Determine model to use
            use_model = model
            if not use_model:
                # Use first model from provider config
                models = client.provider.models
                if models:
                    use_model = models[0].get("id", "gpt-3.5-turbo")
                else:
                    use_model = "gpt-3.5-turbo"

            try:
                logger.info("Attempting completion", provider=client.provider.name, model=use_model)
                response = await client.complete(messages, use_model, **kwargs)
                logger.info("Completion successful", provider=client.provider.name, latency_ms=response.latency_ms)
                return response

            except Exception as e:
                last_error = e
                logger.warning("Provider failed, trying next", provider=client.provider.name, error=str(e))
                continue

        # All providers failed
        raise Exception(f"All LLM providers failed. Last error: {last_error}")

    async def stream_complete(
        self,
        messages: List[ChatCompletionMessageParam],
        model: Optional[str] = None,
        task_type: Optional[str] = None,
        **kwargs
    ) -> AsyncGenerator[str, None]:
        """Stream complete with fallback"""
        provider_chain = self._get_provider_chain(task_type)

        for provider_id in provider_chain:
            client = self._clients.get(provider_id)
            if not client:
                continue

            use_model = model
            if not use_model:
                models = client.provider.models
                if models:
                    use_model = models[0].get("id", "gpt-3.5-turbo")
                else:
                    use_model = "gpt-3.5-turbo"

            try:
                async for chunk in client.stream_complete(messages, use_model, **kwargs):
                    yield chunk
                return  # Success
            except Exception as e:
                logger.warning("Streaming provider failed, trying next", provider=client.provider.name, error=str(e))
                continue

        raise Exception("All LLM providers failed for streaming")

    async def health_check_all(self) -> List[HealthCheckResult]:
        """Check health of all providers"""
        results = []
        for client in self._clients.values():
            result = await client.health_check()
            results.append(result)
        return results

    def get_available_models(self) -> Dict[str, List[Dict]]:
        """Get all available models grouped by provider"""
        models = {}
        for provider_id, client in self._clients.items():
            models[client.provider.name] = client.provider.models
        return models


# Global service instance
llm_service = LLMService()