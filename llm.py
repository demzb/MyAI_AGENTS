"""LLM Provider Configuration Models"""
import enum
from datetime import datetime
from typing import List, Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    String,
    Text,
    DateTime,
    ForeignKey,
    JSON,
    Index,
    Integer,
    Boolean,
    Enum as SQLEnum,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class LLMProviderType(str, enum.Enum):
    """LLM Provider type"""
    OPENAI = "openai"
    AZURE = "azure"
    FREELLM = "freellm"
    OLLAMA = "ollama"
    CUSTOM = "custom"
    ANTHROPIC = "anthropic"
    COHERE = "cohere"
    GOOGLE = "google"


class ModelPurpose(str, enum.Enum):
    """Model purpose"""
    PRIMARY = "primary"
    FAST = "fast"
    FALLBACK = "fallback"
    EMBEDDING = "embedding"
    REASONING = "reasoning"
    CODE = "code"


class LLMProvider(Base):
    """LLM Provider configuration model"""
    __tablename__ = "llm_providers"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    provider_type: Mapped[LLMProviderType] = mapped_column(
        SQLEnum(LLMProviderType, native_enum=False),
        nullable=False
    )
    api_base_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    api_key_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    models: Mapped[List[dict]] = mapped_column(JSON, nullable=False, default=list)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_fallback: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    health_check_endpoint: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    timeout_seconds: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    max_retries: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    rate_limit_rpm: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    rate_limit_tpm: Mapped[int] = mapped_column(Integer, default=100000, nullable=False)
    created_by: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False
    )

    # Relationships
    created_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="created_llm_providers")

    # Table constraints
    __table_args__ = (
        Index("ix_llm_providers_active", "is_active"),
        Index("ix_llm_providers_primary_fallback", "is_primary", "is_fallback"),
    )

    def __repr__(self) -> str:
        return f"<LLMProvider(id={self.id}, name='{self.name}', type='{self.provider_type}', primary={self.is_primary})>"