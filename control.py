"""Internal Control Evaluation Models"""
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
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ControlType(str, enum.Enum):
    """Control type"""
    PREVENTIVE = "preventive"
    DETECTIVE = "detective"
    CORRECTIVE = "corrective"
    COMPENSATING = "compensating"


class ControlFrequency(str, enum.Enum):
    """Control frequency"""
    CONTINUOUS = "continuous"
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    ANNUALLY = "annually"
    AD_HOC = "ad_hoc"


class ControlEffectiveness(str, enum.Enum):
    """Control effectiveness rating"""
    EFFECTIVE = "effective"
    PARTIALLY_EFFECTIVE = "partially_effective"
    INEFFECTIVE = "ineffective"
    NOT_TESTED = "not_tested"


class OverallRating(str, enum.Enum):
    """Overall control rating"""
    STRONG = "strong"
    ADEQUATE = "adequate"
    NEEDS_IMPROVEMENT = "needs_improvement"
    WEAK = "weak"


class ControlEvaluation(Base):
    """Internal control evaluation model"""
    __tablename__ = "control_evaluations"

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
    control_area: Mapped[str] = mapped_column(String(100), nullable=False)
    control_objective: Mapped[str] = mapped_column(Text, nullable=False)
    control_description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    control_type: Mapped[Optional[ControlType]] = mapped_column(
        SQLEnum(ControlType, native_enum=False),
        nullable=True
    )
    control_frequency: Mapped[Optional[ControlFrequency]] = mapped_column(
        SQLEnum(ControlFrequency, native_enum=False),
        nullable=True
    )
    design_effectiveness: Mapped[Optional[ControlEffectiveness]] = mapped_column(
        SQLEnum(ControlEffectiveness, native_enum=False),
        nullable=True
    )
    operating_effectiveness: Mapped[Optional[ControlEffectiveness]] = mapped_column(
        SQLEnum(ControlEffectiveness, native_enum=False),
        nullable=True
    )
    testing_approach: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sample_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    exceptions_found: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    exception_details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    overall_rating: Mapped[Optional[OverallRating]] = mapped_column(
        SQLEnum(OverallRating, native_enum=False),
        nullable=True
    )

    evaluated_by: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    evaluated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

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
    audit: Mapped["Audit"] = relationship("Audit", back_populates="control_evaluations")
    evaluator: Mapped[Optional["User"]] = relationship("User", foreign_keys=[evaluated_by])

    # Table constraints
    __table_args__ = (
        Index("ix_control_evaluations_audit_area", "audit_id", "control_area"),
        Index("ix_control_evaluations_rating", "overall_rating"),
    )

    def __repr__(self) -> str:
        return f"<ControlEvaluation(id={self.id}, area='{self.control_area}', rating='{self.overall_rating}')>"