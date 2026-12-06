"""Custom Middleware"""
import time
import uuid
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse
import structlog

from app.config import settings
from app.database import AsyncSessionLocal
from app.models.audit_log import AuditLog

logger = structlog.get_logger()


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Add request ID to all requests for tracing"""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id

        # Add to response headers
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


class AuditLogMiddleware(BaseHTTPMiddleware):
    """Audit logging middleware for security and compliance"""

    # Paths to exclude from audit logging
    EXCLUDED_PATHS = {
        "/health",
        "/health/ready",
        "/docs",
        "/redoc",
        "/openapi.json",
        "/favicon.ico",
    }

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip audit logging for excluded paths
        if request.url.path in self.EXCLUDED_PATHS:
            return await call_next(request)

        start_time = time.time()
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))

        # Extract user info if available
        user_id = None
        if hasattr(request.state, "user") and request.state.user:
            user_id = request.state.user.id

        # Get client IP
        client_ip = request.client.host if request.client else None
        # Check for forwarded headers
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()

        # Process request
        response = await call_next(request)

        # Calculate duration
        duration_ms = int((time.time() - start_time) * 1000)

        # Log audit entry (fire and forget - don't block response)
        if settings.AUDIT_LOG_ENABLED:
            try:
                await self._log_audit_entry(
                    request=request,
                    response=response,
                    user_id=user_id,
                    client_ip=client_ip,
                    duration_ms=duration_ms,
                    request_id=request_id,
                )
            except Exception as e:
                logger.error("Failed to write audit log", error=str(e))

        return response

    async def _log_audit_entry(
        self,
        request: Request,
        response: Response,
        user_id: str,
        client_ip: str,
        duration_ms: int,
        request_id: str,
    ) -> None:
        """Write audit log entry to database"""
        # Determine action from method and path
        action = f"{request.method} {request.url.path}"

        # Determine resource type and ID from path
        resource_type = None
        resource_id = None
        path_parts = request.url.path.strip("/").split("/")
        if len(path_parts) >= 2 and path_parts[0] == "api":
            # /api/v1/audits/{id} -> resource_type=audits, resource_id={id}
            if len(path_parts) >= 4:
                resource_type = path_parts[2]
                if path_parts[3] not in {"list", "create", "search"}:
                    try:
                        resource_id = path_parts[3]
                    except ValueError:
                        pass

        async with AsyncSessionLocal() as db:
            audit_log = AuditLog(
                user_id=user_id,
                action=action,
                resource_type=resource_type,
                resource_id=resource_id,
                ip_address=client_ip,
                user_agent=request.headers.get("User-Agent"),
                success=response.status_code < 400,
                error_message=None if response.status_code < 400 else f"HTTP {response.status_code}",
            )
            db.add(audit_log)
            await db.commit()


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Rate limiting middleware using Redis"""

    def __init__(self, app, requests_per_minute: int = 60):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip rate limiting for health checks
        if request.url.path in {"/health", "/health/ready"}:
            return await call_next(request)

        # Get client identifier (IP or user ID)
        client_id = request.client.host if request.client else "unknown"
        if hasattr(request.state, "user") and request.state.user:
            client_id = f"user:{request.state.user.id}"

        # Check rate limit (simplified - in production use Redis with sliding window)
        # This is a placeholder - implement with Redis in production
        return await call_next(request)