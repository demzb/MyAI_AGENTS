"""Procurement Record Models"""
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
    Numeric,
    Integer,
    Enum as SQLEnum,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ProcurementRecordType(str, enum.Enum):
    """Type of procurement record"""
    PLAN = "plan"
    TENDER = "tender"
    QUOTATION = "quotation"
    CONTRACT = "contract"
    VARIATION = "variation"
    PAYMENT = "payment"
    DELIVERY = "delivery"
    EVALUATION = "evaluation"
    AWARD = "award"


class ProcurementMethod(str, enum.Enum):
    """Procurement method"""
    OPEN_TENDER = "open_tender"
    RESTRICTED_TENDER = "restricted_tender"
    DIRECT_PROCUREMENT = "direct_procurement"
    RFQ = "rfq"
    SOLE_SOURCE = "sole_source"
    FRAMEWORK_AGREEMENT = "framework_agreement"
    EMERGENCY = "emergency"


class ComplianceStatus(str, enum.Enum):
    """Compliance status"""
    COMPLIANT = "compliant"
    NON_COMPLIANT = "non_compliant"
    UNDER_REVIEW = "under_review"
    NOT_APPLICABLE = "not_applicable"


class PaymentStatus(str, enum.Enum):
    """Payment status"""
    PENDING = "pending"
    PARTIAL = "partial"
    PAID = "paid"
    OVERDUE = "overdue"
    DISPUTED = "disputed"


class ProcurementRecord(Base):
    """Procurement record model"""
    __tablename__ = "procurement_records"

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
    document_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True
    )
    record_type: Mapped[ProcurementRecordType] = mapped_column(
        SQLEnum(ProcurementRecordType, native_enum=False),
        nullable=False,
        index=True
    )
    reference_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    procurement_method: Mapped[Optional[ProcurementMethod]] = mapped_column(
        SQLEnum(ProcurementMethod, native_enum=False),
        nullable=True
    )
    estimated_value: Mapped[Optional[float]] = mapped_column(Numeric(15, 2), nullable=True)
    awarded_value: Mapped[Optional[float]] = mapped_column(Numeric(15, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), default="GMD", nullable=False)
    supplier_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    supplier_tax_id: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    tender_open_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    tender_close_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    award_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    contract_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    contract_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    variation_number: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    variation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    variation_amount: Mapped[Optional[float]] = mapped_column(Numeric(15, 2), nullable=True)
    payment_status: Mapped[Optional[PaymentStatus]] = mapped_column(
        SQLEnum(PaymentStatus, native_enum=False),
        nullable=True
    )
    compliance_status: Mapped[Optional[ComplianceStatus]] = mapped_column(
        SQLEnum(ComplianceStatus, native_enum=False),
        nullable=True,
        index=True
    )
    compliance_issues: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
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
    audit: Mapped["Audit"] = relationship("Audit", back_populates="procurement_records")
    document: Mapped[Optional["Document"]] = relationship("Document", back_populates="procurement_records")

    # Table constraints
    __table_args__ = (
        Index("ix_procurement_audit_type", "audit_id", "record_type"),
        Index("ix_procurement_supplier", "supplier_name"),
        Index("ix_procurement_dates", "tender_open_date", "tender_close_date"),
        Index("ix_procurement_compliance", "compliance_status"),
    )

    def __repr__(self) -> str:
        return f"<ProcurementRecord(id={self.id}, type='{self.record_type}', ref='{self.reference_number}', supplier='{self.supplier_name}')>"