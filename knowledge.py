"""Knowledge Base Models"""
import enum
from datetime import date, datetime
from typing import List, Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    String,
    Text,
    Date,
    DateTime,
    ForeignKey,
    JSON,
    Index,
    BigInteger,
    Enum as SQLEnum,
    Integer,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class KnowledgeDocumentType(str, enum.Enum):
    """Knowledge document type"""
    LEGISLATION = "legislation"
    REGULATION = "regulation"
    STANDARD = "standard"
    MANUAL = "manual"
    CIRCULAR = "circular"
    POLICY = "policy"
    CISA_MATERIAL = "cisa_material"
    GUIDANCE = "guidance"
    TEMPLATE = "template"
    OTHER = "other"


class KnowledgeDocumentStatus(str, enum.Enum):
    """Knowledge document status"""
    ACTIVE = "active"
    ARCHIVED = "archived"
    SUPERSEDED = "superseded"
    DRAFT = "draft"


class KnowledgeDocument(Base):
    """Knowledge base document model"""
    __tablename__ = "knowledge_documents"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    document_type: Mapped[KnowledgeDocumentType] = mapped_column(
        SQLEnum(KnowledgeDocumentType, native_enum=False),
        nullable=False,
        index=True
    )
    jurisdiction: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    effective_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    version: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    source_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    tags: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    file_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    file_size: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status: Mapped[KnowledgeDocumentStatus] = mapped_column(
        SQLEnum(KnowledgeDocumentStatus, native_enum=False),
        default=KnowledgeDocumentStatus.ACTIVE,
        nullable=False,
        index=True
    )
    uploaded_by: Mapped[Optional[UUID]] = mapped_column(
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
    uploaded_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="created_knowledge")
    chunks: Mapped[List["KnowledgeChunk"]] = relationship("KnowledgeChunk", back_populates="knowledge_document", cascade="all, delete-orphan")

    # Table constraints
    __table_args__ = (
        Index("ix_knowledge_documents_type_status", "document_type", "status"),
        Index("ix_knowledge_documents_effective", "effective_date"),
        Index("ix_knowledge_documents_tags", "tags"),
    )

    def __repr__(self) -> str:
        return f"<KnowledgeDocument(id={self.id}, title='{self.title}', type='{self.document_type}', status='{self.status}')>"


class KnowledgeChunk(Base):
    """Knowledge document chunks for RAG with vector embeddings"""
    __tablename__ = "knowledge_chunks"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    knowledge_document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("knowledge_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[Optional[List[float]]] = mapped_column(
        JSON,
        nullable=True
    )
    page_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    section_reference: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    metadata: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    knowledge_document: Mapped["KnowledgeDocument"] = relationship("KnowledgeDocument", back_populates="chunks")

    # Table constraints
    __table_args__ = (
        Index("ix_knowledge_chunks_doc_index", "knowledge_document_id", "chunk_index"),
    )

    def __repr__(self) -> str:
        return f"<KnowledgeChunk(id={self.id}, doc_id={self.knowledge_document_id}, index={self.chunk_index})>"