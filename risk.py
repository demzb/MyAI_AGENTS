"""Risk Assessment Models"""
import enum
from datetime import datetime
from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    String,
    Text,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Enum as SQLEnum,
    Computed,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class RiskStatus(str, enum.Enum):
    """Risk assessment status"""
    IDENTIFIED = "identified"
    ASSESSED = "assessed"
    MITIGATED = "mitigated"
    MONITORING = "monitoring"
    CLOSED = "closed"


class RiskAssessment(Base):
    """Risk assessment model"""
    __tablename__ = "risk_assessments"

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
    risk_area: Mapped[str] = mapped_column(String(100), nullable=False)
    risk_description: Mapped[str] = mapped_column(Text, nullable=False)

    # Inherent risk
    inherent_likelihood: Mapped[int] = mapped_column(Integer, nullable=False)  # 1-5
    inherent_impact: Mapped[int] = mapped_column(Integer, nullable=False)  # 1-5
    inherent_risk_score: Mapped[int] = mapped_column(
        Integer,
        Computed("inherent_likelihood * inherent_impact"),
        nullable=False
    )

    # Control effectiveness
    control_effectiveness: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1-5

    # Residual risk
    residual_likelihood: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1-5
    residual_impact: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1-5
    residual_risk_score: Mapped[Optional[int]] = mapped_column(
        Integer,
        Computed("residual_likelihood * residual_impact"),
        nullable=True
    )

    risk_owner_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    mitigation_strategy: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    status: Mapped[RiskStatus] = mapped_column(
        SQLEnum(RiskStatus, native_enum=False),
        default=RiskStatus.IDENTIFIED,
        nullable=False,
        index=True
    )

    assessed_by: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    assessed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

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
    audit: Mapped["Audit"] = relationship("Audit", back_populates="risk_assessments")
    risk_owner: Mapped[Optional["User"]] = relationship("User", foreign_keys=[risk_owner_id])
    assessor: Mapped[Optional["User"]] = relationship("User", foreign_keys=[assessed_by])

    # Table constraints
    __table_args__ = (
        Index("ix_risk_assessments_audit_status", "audit_id", "status"),
        Index("ix_risk_assessments_score", "inherent_risk_score"),
    )

    def __repr__(self) -> str:
        return f"<RiskAssessment(id={self.id}, area='{self.risk_area}', inherent_score={self.inherent_risk_score})>"