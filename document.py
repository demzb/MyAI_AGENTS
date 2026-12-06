"""Document Models"""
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
    BigInteger,
    Enum as SQLEnum,
    Integer,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class DocumentStatus(str, enum.Enum):
    """Document processing status"""
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    PROCESSED = "processed"
    FAILED = "failed"
    ARCHIVED = "archived"
    QUARANTINED = "quarantined"


class DocumentCategory(str, enum.Enum):
    """Document category"""
    FINANCIAL_STATEMENT = "financial_statement"
    PROCUREMENT = "procurement"
    CONTRACT = "contract"
    POLICY = "policy"
    EVIDENCE = "evidence"
    REPORT = "report"
    CORRESPONDENCE = "correspondence"
    REGULATION = "regulation"
    STANDARD = "standard"
    MANUAL = "manual"
    OTHER = "other"


class OCRStatus(str, enum.Enum):
    """OCR processing status"""
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    NOT_REQUIRED = "not_required"


class DocumentType(str, enum.Enum):
    """Document file type"""
    PDF = "pdf"
    WORD = "word"
    EXCEL = "excel"
    CSV = "csv"
    IMAGE = "image"
    SCANNED = "scanned"


class Document(Base):
    """Document model for uploaded files"""
    __tablename__ = "documents"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    audit_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("audits.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    document_type: Mapped[DocumentType] = mapped_column(
        SQLEnum(DocumentType, native_enum=False),
        nullable=False
    )
    category: Mapped[Optional[DocumentCategory]] = mapped_column(
        SQLEnum(DocumentCategory, native_enum=False),
        nullable=True,
        index=True
    )
    status: Mapped[DocumentStatus] = mapped_column(
        SQLEnum(DocumentStatus, native_enum=False),
        default=DocumentStatus.UPLOADED,
        nullable=False,
        index=True
    )
    ocr_status: Mapped[OCRStatus] = mapped_column(
        SQLEnum(OCRStatus, native_enum=False),
        default=OCRStatus.PENDING,
        nullable=False
    )
    extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    metadata: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    page_count: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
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
    audit: Mapped[Optional["Audit"]] = relationship("Audit", back_populates="documents")
    uploaded_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="uploaded_documents")
    chunks: Mapped[List["DocumentChunk"]] = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
    financial_transactions: Mapped[List["FinancialTransaction"]] = relationship("FinancialTransaction", back_populates="document")
    procurement_records: Mapped[List["ProcurementRecord"]] = relationship("ProcurementRecord", back_populates="document")

    # Table constraints
    __table_args__ = (
        Index("ix_documents_audit_status", "audit_id", "status"),
        Index("ix_documents_type_category", "document_type", "category"),
        Index("ix_documents_uploaded_by", "uploaded_by"),
    )

    def __repr__(self) -> str:
        return f"<Document(id={self.id}, filename='{self.filename}', type='{self.document_type}', status='{self.status}')>"


class DocumentChunk(Base):
    """Document chunks for RAG with vector embeddings"""
    __tablename__ = "document_chunks"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    document_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[Optional[List[float]]] = mapped_column(
        # Using JSON for now, will use vector type in migration
        JSON,
        nullable=True
    )
    page_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    section_title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    metadata: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    document: Mapped["Document"] = relationship("Document", back_populates="chunks")

    # Table constraints
    __table_args__ = (
        Index("ix_document_chunks_document_index", "document_id", "chunk_index"),
    )

    def __repr__(self) -> str:
        return f"<DocumentChunk(id={self.id}, document_id={self.document_id}, index={self.chunk_index})>"