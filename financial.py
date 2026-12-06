"""Financial Transaction Models"""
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
    Boolean,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class FinancialTransaction(Base):
    """Financial transaction model for analysis"""
    __tablename__ = "financial_transactions"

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
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    transaction_ref: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    account_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    account_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    debit_amount: Mapped[float] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    credit_amount: Mapped[float] = mapped_column(Numeric(15, 2), default=0, nullable=False)
    balance: Mapped[Optional[float]] = mapped_column(Numeric(15, 2), nullable=True)
    cost_center: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    project_code: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    vendor_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    invoice_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    payment_method: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    batch_reference: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # Anomaly detection
    is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    anomaly_reasons: Mapped[List[str]] = mapped_column(JSON, nullable=False, default=list)
    row_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    audit: Mapped["Audit"] = relationship("Audit", back_populates="financial_transactions")
    document: Mapped[Optional["Document"]] = relationship("Document", back_populates="financial_transactions")

    # Table constraints
    __table_args__ = (
        Index("ix_financial_transactions_audit_date", "audit_id", "transaction_date"),
        Index("ix_financial_transactions_account", "account_code", "transaction_date"),
        Index("ix_financial_transactions_vendor", "vendor_name"),
        Index("ix_financial_transactions_amounts", "debit_amount", "credit_amount"),
        Index("ix_financial_transactions_anomaly_hash", "is_anomaly", "row_hash"),
    )

    def __repr__(self) -> str:
        return f"<FinancialTransaction(id={self.id}, date={self.transaction_date}, ref='{self.transaction_ref}', debit={self.debit_amount}, credit={self.credit_amount})>"