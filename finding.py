"""Audit Finding Models"""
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
    Boolean,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class FindingStatus(str, enum.Enum):
    """Finding status"""
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    IMPLEMENTED = "implemented"
    REJECTED = "rejected"
    DEFERRED = "deferred"
    SUPERSEDED = "superseded"


class FindingCategory(str, enum.Enum):
    """Finding category"""
    FINANCIAL = "financial"
    PROCUREMENT = "procurement"
    COMPLIANCE = "compliance"
    CONTROL = "control"
    IT = "it"
    OPERATIONAL = "operational"
    GOVERNANCE = "governance"
    FRAUD = "fraud"
    OTHER = "other"


class RiskLevel(str, enum.Enum):
    """Risk level for findings"""
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFORMATIONAL = "informational"


class Finding(Base):
    """Audit finding model with required structure"""
    __tablename__ = "findings"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    audit_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("audits.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    finding_number: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)

    # Required finding structure
    criteria: Mapped[str] = mapped_column(Text, nullable=False)
    condition: Mapped[str] = mapped_column(Text, nullable=False)
    cause: Mapped[str] = mapped_column(Text, nullable=False)
    effect_risk: Mapped[str] = mapped_column(Text, nullable=False)
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    management_response: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    responsible_officer_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    implementation_deadline: Mapped[Optional[date]] = mapped_column(Date, nullable=True)

    risk_level: Mapped[RiskLevel] = mapped_column(
        SQLEnum(RiskLevel, native_enum=False),
        default=RiskLevel.MEDIUM,
        nullable=False,
        index=True
    )
    finding_category: Mapped[FindingCategory] = mapped_column(
        SQLEnum(FindingCategory, native_enum=False),
        default=FindingCategory.OTHER,
        nullable=False,
        index=True
    )
    status: Mapped[FindingStatus] = mapped_column(
        SQLEnum(FindingStatus, native_enum=False),
        default=FindingStatus.OPEN,
        nullable=False,
        index=True
    )
    evidence_references: Mapped[List[UUID]] = mapped_column(JSON, nullable=False, default=list)
    financial_exposure: Mapped[Optional[float]] = mapped_column(Numeric(15, 2), nullable=True)

    # Approval workflow
    created_by: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    approved_by: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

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
    audit: Mapped["Audit"] = relationship("Audit", back_populates="findings")
    responsible_officer: Mapped[Optional["User"]] = relationship("User", back_populates="assigned_findings", foreign_keys=[responsible_officer_id])
    created_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="created_findings", foreign_keys=[created_by])
    approved_by_user: Mapped[Optional["User"]] = relationship("User", back_populates="approved_findings", foreign_keys=[approved_by])

    # Table constraints
    __table_args__ = (
        UniqueConstraint("audit_id", "finding_number", name="uq_audit_finding_number"),
        Index("ix_findings_audit_status", "audit_id", "status"),
        Index("ix_findings_category_risk", "finding_category", "risk_level"),
        Index("ix_findings_deadline", "implementation_deadline"),
    )

    def __repr__(self) -> str:
        return f"<Finding(id={self.id}, number='{self.finding_number}', title='{self.title}', risk='{self.risk_level}')>"