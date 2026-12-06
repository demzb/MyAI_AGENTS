"""User and Role Models"""
import enum
from datetime import datetime
from typing import List, Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    JSON,
    Index,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UserRole(str, enum.Enum):
    """System roles"""
    ADMIN = "admin"
    AUDIT_MANAGER = "audit_manager"
    SENIOR_AUDITOR = "senior_auditor"
    AUDITOR = "auditor"
    VIEWER = "viewer"


class Role(Base):
    """Role model with permissions"""
    __tablename__ = "roles"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    permissions: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    users: Mapped[List["User"]] = relationship("User", back_populates="role")

    def __repr__(self) -> str:
        return f"<Role(id={self.id}, name='{self.name}')>"


class User(Base):
    """User model with authentication and profile"""
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("roles.id", ondelete="SET NULL"),
        nullable=True
    )
    department: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    position: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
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
    role: Mapped[Optional["Role"]] = relationship("Role", back_populates="users")
    led_audits: Mapped[List["Audit"]] = relationship("Audit", back_populates="lead_auditor", foreign_keys="Audit.lead_auditor_id")
    created_audits: Mapped[List["Audit"]] = relationship("Audit", back_populates="created_by_user", foreign_keys="Audit.created_by")
    assigned_findings: Mapped[List["Finding"]] = relationship("Finding", back_populates="responsible_officer", foreign_keys="Finding.responsible_officer_id")
    created_findings: Mapped[List["Finding"]] = relationship("Finding", back_populates="created_by_user", foreign_keys="Finding.created_by")
    approved_findings: Mapped[List["Finding"]] = relationship("Finding", back_populates="approved_by_user", foreign_keys="Finding.approved_by")
    uploaded_documents: Mapped[List["Document"]] = relationship("Document", back_populates="uploaded_by_user")
    created_knowledge: Mapped[List["KnowledgeDocument"]] = relationship("KnowledgeDocument", back_populates="uploaded_by_user")
    agent_conversations: Mapped[List["AgentConversation"]] = relationship("AgentConversation", back_populates="user")
    audit_logs: Mapped[List["AuditLog"]] = relationship("AuditLog", back_populates="user")
    created_llm_providers: Mapped[List["LLMProvider"]] = relationship("LLMProvider", back_populates="created_by_user")

    def __repr__(self) -> str:
        return f"<User(id={self.id}, email='{self.email}', role='{self.role_id}')>"


# Default permissions for each role
DEFAULT_ROLE_PERMISSIONS = {
    UserRole.ADMIN: {
        "users": ["create", "read", "update", "delete", "manage_roles"],
        "audits": ["create", "read", "update", "delete", "manage_all"],
        "findings": ["create", "read", "update", "delete", "approve", "manage_all"],
        "documents": ["create", "read", "update", "delete", "manage_all"],
        "knowledge_base": ["create", "read", "update", "delete", "manage_all"],
        "agents": ["run", "configure", "view_logs"],
        "llm_providers": ["create", "read", "update", "delete", "test"],
        "reports": ["generate", "export", "manage_templates"],
        "settings": ["read", "update"],
        "audit_logs": ["read"],
    },
    UserRole.AUDIT_MANAGER: {
        "users": ["read"],
        "audits": ["create", "read", "update", "manage_assigned"],
        "findings": ["create", "read", "update", "approve", "manage_assigned"],
        "documents": ["create", "read", "update", "manage_assigned"],
        "knowledge_base": ["create", "read", "update"],
        "agents": ["run", "view_logs"],
        "llm_providers": ["read"],
        "reports": ["generate", "export"],
        "settings": ["read"],
        "audit_logs": ["read"],
    },
    UserRole.SENIOR_AUDITOR: {
        "users": ["read"],
        "audits": ["create", "read", "update", "manage_assigned"],
        "findings": ["create", "read", "update", "manage_assigned"],
        "documents": ["create", "read", "update", "manage_assigned"],
        "knowledge_base": ["read"],
        "agents": ["run", "view_logs"],
        "llm_providers": ["read"],
        "reports": ["generate"],
        "settings": ["read"],
        "audit_logs": [],
    },
    UserRole.AUDITOR: {
        "users": ["read"],
        "audits": ["read", "update_own"],
        "findings": ["create", "read", "update_own"],
        "documents": ["create", "read", "update_own"],
        "knowledge_base": ["read"],
        "agents": ["run"],
        "llm_providers": [],
        "reports": ["generate"],
        "settings": ["read"],
        "audit_logs": [],
    },
    UserRole.VIEWER: {
        "users": [],
        "audits": ["read"],
        "findings": ["read"],
        "documents": ["read"],
        "knowledge_base": ["read"],
        "agents": [],
        "llm_providers": [],
        "reports": ["read"],
        "settings": [],
        "audit_logs": [],
    },
}