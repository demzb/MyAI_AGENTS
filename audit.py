"""Audit Engagement Models"""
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
    UniqueConstraint,
    Numeric,
    Enum as SQLEnum,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class AuditType(str, enum.Enum):
    """Types of audit engagements"""
    FINANCIAL = "financial"
    PERFORMANCE = "performance"
    COMPLIANCE = "compliance"
    IT = "it"
    PROCUREMENT = "procurement"
    FOLLOW_UP = "follow_up"
    SPECIAL = "special"
    PRE_IMPLEMENTATION = "pre_implementation"
    POST_IMPLEMENTATION = "post_implementation"


class AuditStatus(str, enum.Enum):
    """Audit engagement status"""
    PLANNING = "planning"
    FIELDWORK = "fieldwork"
    REPORTING = "reporting"
    COMPLETED = "completed"
    ARCHIVED = "archived"
    CANCELLED = "cancelled"


class RiskRating(str, enum.Enum):
    """Overall audit risk rating"""
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class Audit(Base):
    """Audit engagement model"""
    __tablename__ = "audits"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    audit_number: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    audit_type: Mapped[AuditType] = mapped_column(
        SQLEnum(AuditType, native_enum=False),
        nullable=False,
        index=True
    )
    status: Mapped[AuditStatus] = mapped_column(
        SQLEnum(AuditStatus, native_enum=False),
        default=AuditStatus.PLANNING,
        nullable=False,
        index=True
    )
    risk_rating: Mapped[Optional[RiskRating]] = mapped_column(
        SQLEnum(RiskRating, native_enum=False),
        nullable=True
    )
    lead_auditor_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    assigned_team: Mapped[List[UUID]] = mapped_column(JSON, nullable=False, default=list)
    entity_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    entity_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    financial_year: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    planning_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    planning_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    fieldwork_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    fieldwork_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    reporting_deadline: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    actual_completion_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    budget_hours: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    actual_hours: Mapped[float] = mapped_column(Numeric(10, 2), default=0, nullable=False)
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
    lead_auditor: Mapped[Optional["User"]] = relationship("User", back_populates="led_audits", foreign_keys=[lead_auditor_id])
    created_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="created_audits", foreign_keys=[created_by])
    findings: Mapped[List["Finding"]] = relationship("Finding", back_populates="audit", cascade="all, delete-orphan")
    documents: Mapped[List["Document"]] = relationship("Document", back_populates="audit")
    financial_transactions: Mapped[List["FinancialTransaction"]] = relationship("FinancialTransaction", back_populates="audit", cascade="all, delete-orphan")
    procurement_records: Mapped[List["ProcurementRecord"]] = relationship("ProcurementRecord", back_populates="audit", cascade="all, delete-orphan")
    risk_assessments: Mapped[List["RiskAssessment"]] = relationship("RiskAssessment", back_populates="audit", cascade="all, delete-orphan")
    control_evaluations: Mapped[List["ControlEvaluation"]] = relationship("ControlEvaluation", back_populates="audit", cascade="all, delete-orphan")
    agent_conversations: Mapped[List["AgentConversation"]] = relationship("AgentConversation", back_populates="audit", cascade="all, delete-orphan")
    agent_tasks: Mapped[List["AgentTask"]] = relationship("AgentTask", back_populates="audit", cascade="all, delete-orphan")

    # Table constraints
    __table_args__ = (
        Index("ix_audits_entity_financial_year", "entity_name", "financial_year"),
        Index("ix_audits_status_type", "status", "audit_type"),
    )

    def __repr__(self) -> str:
        return f"<Audit(id={self.id}, number='{self.audit_number}', title='{self.title}', status='{self.status}')>"