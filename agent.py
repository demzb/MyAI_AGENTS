"""Agent Conversation and Task Models"""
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
    Enum as SQLEnum,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class AgentType(str, enum.Enum):
    """Specialized agent types"""
    PLANNING = "planning"
    FINANCIAL = "financial"
    PROCUREMENT = "procurement"
    RISK = "risk"
    CONTROL = "control"
    EVIDENCE = "evidence"
    REPORT = "report"
    FOLLOWUP = "followup"
    CISA = "cisa"


class ConversationStatus(str, enum.Enum):
    """Conversation status"""
    ACTIVE = "active"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class MessageRole(str, enum.Enum):
    """Message role in conversation"""
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"
    TOOL = "tool"


class TaskStatus(str, enum.Enum):
    """Agent task status"""
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class AgentConversation(Base):
    """Agent conversation model"""
    __tablename__ = "agent_conversations"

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
    agent_type: Mapped[AgentType] = mapped_column(
        SQLEnum(AgentType, native_enum=False),
        nullable=False,
        index=True
    )
    user_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    context: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    status: Mapped[ConversationStatus] = mapped_column(
        SQLEnum(ConversationStatus, native_enum=False),
        default=ConversationStatus.ACTIVE,
        nullable=False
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
    audit: Mapped["Audit"] = relationship("Audit", back_populates="agent_conversations")
    user: Mapped[Optional["User"]] = relationship("User", back_populates="agent_conversations")
    messages: Mapped[List["AgentMessage"]] = relationship("AgentMessage", back_populates="conversation", cascade="all, delete-orphan")
    tasks: Mapped[List["AgentTask"]] = relationship("AgentTask", back_populates="conversation")

    # Table constraints
    __table_args__ = (
        Index("ix_agent_conversations_audit_agent", "audit_id", "agent_type"),
    )

    def __repr__(self) -> str:
        return f"<AgentConversation(id={self.id}, audit_id={self.audit_id}, agent='{self.agent_type}')>"


class AgentMessage(Base):
    """Agent conversation message model"""
    __tablename__ = "agent_messages"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4
    )
    conversation_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("agent_conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    role: Mapped[MessageRole] = mapped_column(
        SQLEnum(MessageRole, native_enum=False),
        nullable=False
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    tool_calls: Mapped[List[dict]] = mapped_column(JSON, nullable=False, default=list)
    tool_results: Mapped[List[dict]] = mapped_column(JSON, nullable=False, default=list)
    metadata: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    token_usage: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    model_used: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    conversation: Mapped["AgentConversation"] = relationship("AgentConversation", back_populates="messages")

    # Table constraints
    __table_args__ = (
        Index("ix_agent_messages_conversation_created", "conversation_id", "created_at"),
    )

    def __repr__(self) -> str:
        return f"<AgentMessage(id={self.id}, conversation_id={self.conversation_id}, role='{self.role}')>"


class AgentTask(Base):
    """Agent task model for async processing"""
    __tablename__ = "agent_tasks"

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
    conversation_id: Mapped[Optional[UUID]] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("agent_conversations.id", ondelete="SET NULL"),
        nullable=True
    )
    agent_type: Mapped[AgentType] = mapped_column(
        SQLEnum(AgentType, native_enum=False),
        nullable=False,
        index=True
    )
    task_type: Mapped[str] = mapped_column(String(100), nullable=False)
    input_data: Mapped[dict] = mapped_column(JSON, nullable=False)
    output_data: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    status: Mapped[TaskStatus] = mapped_column(
        SQLEnum(TaskStatus, native_enum=False),
        default=TaskStatus.PENDING,
        nullable=False,
        index=True
    )
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.utcnow,
        nullable=False
    )

    # Relationships
    audit: Mapped["Audit"] = relationship("Audit", back_populates="agent_tasks")
    conversation: Mapped[Optional["AgentConversation"]] = relationship("AgentConversation", back_populates="tasks")

    # Table constraints
    __table_args__ = (
        Index("ix_agent_tasks_audit_status", "audit_id", "status"),
        Index("ix_agent_tasks_agent_type", "agent_type", "status"),
    )

    def __repr__(self) -> str:
        return f"<AgentTask(id={self.id}, agent='{self.agent_type}', type='{self.task_type}', status='{self.status}')>"