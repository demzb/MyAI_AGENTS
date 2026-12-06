"""Application Configuration Module"""
import os
from functools import lru_cache
from typing import List, Optional
from pydantic_settings import BaseSettings
from pydantic import Field, validator


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""

    # Application
    APP_NAME: str = "Government Audit Intelligence Platform"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = Field(default="development", description="development, staging, production")
    DEBUG: bool = Field(default=True, description="Enable debug mode")
    LOG_LEVEL: str = Field(default="INFO", description="Logging level")

    # API
    API_V1_PREFIX: str = "/api/v1"
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000

    # Database
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://audit_user:audit_secure_password@localhost:5432/audit_intelligence",
        description="PostgreSQL async connection string"
    )
    DATABASE_POOL_SIZE: int = 20
    DATABASE_MAX_OVERFLOW: int = 10
    DATABASE_POOL_TIMEOUT: int = 30

    # Redis
    REDIS_URL: str = Field(default="redis://localhost:6379", description="Redis connection string")
    REDIS_MAX_CONNECTIONS: int = 50

    # MinIO / S3
    MINIO_ENDPOINT: str = Field(default="localhost:9000", description="MinIO endpoint")
    MINIO_ACCESS_KEY: str = Field(default="minioadmin", description="MinIO access key")
    MINIO_SECRET_KEY: str = Field(default="minioadmin123", description="MinIO secret key")
    MINIO_BUCKET: str = Field(default="audit-documents", description="Default bucket name")
    MINIO_SECURE: bool = Field(default=False, description="Use HTTPS for MinIO")
    MINIO_REGION: str = Field(default="us-east-1", description="MinIO region")

    # Security
    SECRET_KEY: str = Field(
        default="your-super-secret-key-change-in-production-min-32-chars",
        description="JWT secret key (min 32 chars)"
    )
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_MIN_LENGTH: int = 12
    PASSWORD_REQUIRE_UPPERCASE: bool = True
    PASSWORD_REQUIRE_LOWERCASE: bool = True
    PASSWORD_REQUIRE_NUMBERS: bool = True
    PASSWORD_REQUIRE_SPECIAL: bool = True

    # CORS
    CORS_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://localhost:8000"],
        description="Allowed CORS origins"
    )
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["*"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]

    # File Upload
    MAX_FILE_SIZE: int = Field(default=500_000_000, description="Max file size in bytes (500MB)")
    ALLOWED_FILE_TYPES: List[str] = Field(
        default=[
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/csv",
            "image/png",
            "image/jpeg",
            "image/tiff",
            "image/bmp",
        ],
        description="Allowed MIME types for upload"
    )
    UPLOAD_DIR: str = Field(default="./uploads", description="Local upload directory")
    QUARANTINE_DIR: str = Field(default="./uploads/quarantine", description="Quarantine directory for scanned files")

    # OCR
    TESSERACT_CMD: str = Field(default="tesseract", description="Tesseract executable path")
    TESSERACT_LANG: str = Field(default="eng", description="Tesseract language")
    OCR_DPI: int = Field(default=300, description="OCR DPI for PDF to image conversion")

    # LLM Providers
    LLM_CONFIG_PATH: str = Field(default="./config/llm_providers.json", description="Path to LLM provider config")

    # Celery
    CELERY_BROKER_URL: str = Field(default="redis://localhost:6379/0", description="Celery broker URL")
    CELERY_RESULT_BACKEND: str = Field(default="redis://localhost:6379/1", description="Celery result backend")
    CELERY_TASK_TRACK_STARTED: bool = True
    CELERY_TASK_TIME_LIMIT: int = 3600  # 1 hour
    CELERY_WORKER_PREFETCH_MULTIPLIER: int = 1

    # Vector Search
    EMBEDDING_MODEL: str = Field(default="sentence-transformers/all-MiniLM-L6-v2", description="Embedding model")
    EMBEDDING_DIMENSION: int = Field(default=384, description="Embedding dimension")
    VECTOR_SIMILARITY_THRESHOLD: float = Field(default=0.7, description="Minimum similarity for vector search")
    VECTOR_SEARCH_LIMIT: int = Field(default=20, description="Default vector search limit")

    # RAG
    CHUNK_SIZE: int = Field(default=512, description="Text chunk size for RAG")
    CHUNK_OVERLAP: int = Field(default=50, description="Chunk overlap for RAG")
    MAX_CONTEXT_TOKENS: int = Field(default=8000, description="Max tokens for RAG context")
    RERANK_MODEL: str = Field(default="cross-encoder/ms-marco-MiniLM-L-6-v2", description="Cross-encoder for reranking")

    # Audit Logging
    AUDIT_LOG_ENABLED: bool = Field(default=True, description="Enable audit logging")
    AUDIT_LOG_RETENTION_DAYS: int = Field(default=2555, description="Audit log retention (7 years)")

    # Monitoring
    ENABLE_METRICS: bool = Field(default=True, description="Enable Prometheus metrics")
    METRICS_PORT: int = Field(default=9090, description="Metrics port")

    # Email (for notifications)
    SMTP_HOST: Optional[str] = Field(default=None, description="SMTP host")
    SMTP_PORT: int = Field(default=587, description="SMTP port")
    SMTP_USER: Optional[str] = Field(default=None, description="SMTP username")
    SMTP_PASSWORD: Optional[str] = Field(default=None, description="SMTP password")
    SMTP_TLS: bool = Field(default=True, description="Use TLS for SMTP")
    EMAIL_FROM: str = Field(default="noreply@audit.gov.gm", description="From email address")

    # Webhooks
    WEBHOOK_SECRET: Optional[str] = Field(default=None, description="Webhook signing secret")
    WEBHOOK_TIMEOUT: int = Field(default=30, description="Webhook timeout in seconds")

    @validator("SECRET_KEY")
    def validate_secret_key(cls, v):
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters long")
        return v

    @validator("CORS_ORIGINS", pre=True)
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",")]
        return v

    @validator("ALLOWED_FILE_TYPES", pre=True)
    def parse_allowed_file_types(cls, v):
        if isinstance(v, str):
            return [t.strip() for t in v.split(",")]
        return v

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance"""
    return Settings()


# Export commonly used settings
settings = get_settings()