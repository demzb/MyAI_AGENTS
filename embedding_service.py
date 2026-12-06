"""Embedding Service for Vector Generation"""
from typing import List, Optional
import structlog
import numpy as np
from sentence_transformers import SentenceTransformer
import torch

from app.config import settings

logger = structlog.get_logger()


class EmbeddingService:
    """Service for generating text embeddings"""

    def __init__(self):
        self._model: Optional[SentenceTransformer] = None
        self._model_name = settings.EMBEDDING_MODEL
        self._dimension = settings.EMBEDDING_DIMENSION

    def _load_model(self) -> SentenceTransformer:
        """Lazy load the embedding model"""
        if self._model is None:
            logger.info("Loading embedding model", model=self._model_name)
            # Use CPU for compatibility
            self._model = SentenceTransformer(self._model_name, device="cpu")
            logger.info("Embedding model loaded", dimension=self._model.get_sentence_embedding_dimension())
        return self._model

    async def get_embedding(self, text: str) -> List[float]:
        """Generate embedding for a single text"""
        if not text or not text.strip():
            return [0.0] * self._dimension

        try:
            model = self._load_model()
            # Run in thread pool to avoid blocking
            import asyncio
            loop = asyncio.get_event_loop()
            embedding = await loop.run_in_executor(
                None,
                lambda: model.encode(text, convert_to_numpy=True, normalize_embeddings=True)
            )
            return embedding.tolist()
        except Exception as e:
            logger.error("Embedding generation failed", error=str(e))
            # Return zero vector as fallback
            return [0.0] * self._dimension

    async def get_embeddings_batch(self, texts: List[str]) -> List[List[float]]:
        """Generate embeddings for multiple texts"""
        if not texts:
            return []

        try:
            model = self._load_model()
            import asyncio
            loop = asyncio.get_event_loop()
            embeddings = await loop.run_in_executor(
                None,
                lambda: model.encode(texts, convert_to_numpy=True, normalize_embeddings=True, batch_size=32)
            )
            return embeddings.tolist()
        except Exception as e:
            logger.error("Batch embedding generation failed", error=str(e))
            return [[0.0] * self._dimension] * len(texts)

    def get_dimension(self) -> int:
        """Get embedding dimension"""
        return self._dimension

    def cosine_similarity(self, a: List[float], b: List[float]) -> float:
        """Calculate cosine similarity between two embeddings"""
        if not a or not b:
            return 0.0
        a_arr = np.array(a)
        b_arr = np.array(b)
        return float(np.dot(a_arr, b_arr) / (np.linalg.norm(a_arr) * np.linalg.norm(b_arr)))


# Singleton instance
embedding_service = EmbeddingService()