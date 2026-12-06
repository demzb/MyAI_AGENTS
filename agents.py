"""AI Agents Endpoints"""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
import structlog

from app.database import get_db
from app.models.agent import AgentConversation, AgentMessage, AgentTask, AgentType, ConversationStatus, TaskStatus
from app.models.audit import Audit
from app.models.user import User
from app.core.security import get_current_user, require_permission
from app.core.exceptions import NotFoundError, ValidationError
from pydantic import BaseModel, Field

logger = structlog.get_logger()

router = APIRouter()


# Pydantic schemas
class ConversationCreate(BaseModel):
    audit_id: UUID
    agent_type: AgentType
    title: Optional[str] = None


class ConversationResponse(BaseModel):
    id: UUID
    audit_id: UUID
    agent_type: AgentType
    user_id: Optional[UUID]
    title: Optional[str]
    context: dict
    status: ConversationStatus
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1)


class MessageResponse(BaseModel):
    id: UUID
    conversation_id: UUID
    role: str
    content: str
    tool_calls: List[dict]
    tool_results: List[dict]
    metadata: dict
    token_usage: Optional[dict]
    model_used: Optional[str]
    created_at: str

    class Config:
        from_attributes = True


class TaskCreate(BaseModel):
    audit_id: UUID
    agent_type: AgentType
    task_type: str
    input_data: dict


class TaskResponse(BaseModel):
    id: UUID
    audit_id: UUID
    conversation_id: Optional[UUID]
    agent_type: AgentType
    task_type: str
    input_data: dict
    output_data: Optional[dict]
    status: TaskStatus
    progress: int
    error_message: Optional[str]
    started_at: Optional[str]
    completed_at: Optional[str]
    created_at: str

    class Config:
        from_attributes = True


@router.get("/conversations", response_model=List[ConversationResponse], summary="List conversations")
async def list_conversations(
    audit_id: Optional[UUID] = Query(None),
    agent_type: Optional[AgentType] = Query(None),
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> List[ConversationResponse]:
    """List agent conversations"""
    query = select(AgentConversation).order_by(AgentConversation.created_at.desc())

    if audit_id:
        query = query.where(AgentConversation.audit_id == audit_id)
    if agent_type:
        query = query.where(AgentConversation.agent_type == agent_type)

    result = await db.execute(query)
    conversations = result.scalars().all()

    return [ConversationResponse.model_validate(c) for c in conversations]


@router.post("/conversations", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED, summary="Create conversation")
async def create_conversation(
    conversation_data: ConversationCreate,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> ConversationResponse:
    """Create a new agent conversation"""
    # Verify audit exists
    audit_result = await db.execute(select(Audit).where(Audit.id == conversation_data.audit_id))
    audit = audit_result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(conversation_data.audit_id))

    conversation = AgentConversation(
        **conversation_data.model_dump(),
        user_id=current_user.id,
        context={},
    )
    db.add(conversation)
    await db.commit()
    await db.refresh(conversation)

    logger.info("Agent conversation created", conversation_id=str(conversation.id), audit_id=str(conversation.audit_id), agent=conversation.agent_type, by=str(current_user.id))

    return ConversationResponse.model_validate(conversation)


@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse], summary="Get conversation messages")
async def get_conversation_messages(
    conversation_id: UUID,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> List[MessageResponse]:
    """Get messages for a conversation"""
    conv_result = await db.execute(select(AgentConversation).where(AgentConversation.id == conversation_id))
    conversation = conv_result.scalar_one_or_none()
    if not conversation:
        raise NotFoundError("Conversation", str(conversation_id))

    msg_result = await db.execute(
        select(AgentMessage)
        .where(AgentMessage.conversation_id == conversation_id)
        .order_by(AgentMessage.created_at.asc())
    )
    messages = msg_result.scalars().all()

    return [MessageResponse.model_validate(m) for m in messages]


@router.post("/conversations/{conversation_id}/messages", response_model=MessageResponse, summary="Send message to agent")
async def send_message(
    conversation_id: UUID,
    message_data: MessageCreate,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """Send a message to an agent and get response"""
    conv_result = await db.execute(select(AgentConversation).where(AgentConversation.id == conversation_id))
    conversation = conv_result.scalar_one_or_none()
    if not conversation:
        raise NotFoundError("Conversation", str(conversation_id))

    # Create user message
    user_message = AgentMessage(
        conversation_id=conversation_id,
        role="user",
        content=message_data.content,
        tool_calls=[],
        tool_results=[],
        metadata={},
    )
    db.add(user_message)

    # TODO: Call actual agent orchestrator here
    # For now, create a placeholder assistant response
    assistant_message = AgentMessage(
        conversation_id=conversation_id,
        role="assistant",
        content=f"[Agent {conversation.agent_type}] I received your message: '{message_data.content}'. This is a placeholder response. The actual agent orchestrator will be implemented in the next phase.",
        tool_calls=[],
        tool_results=[],
        metadata={"placeholder": True},
    )
    db.add(assistant_message)

    await db.commit()
    await db.refresh(assistant_message)

    return MessageResponse.model_validate(assistant_message)


@router.get("/tasks", response_model=List[TaskResponse], summary="List agent tasks")
async def list_tasks(
    audit_id: Optional[UUID] = Query(None),
    agent_type: Optional[AgentType] = Query(None),
    status: Optional[TaskStatus] = Query(None),
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> List[TaskResponse]:
    """List agent tasks"""
    query = select(AgentTask).order_by(AgentTask.created_at.desc())

    if audit_id:
        query = query.where(AgentTask.audit_id == audit_id)
    if agent_type:
        query = query.where(AgentTask.agent_type == agent_type)
    if status:
        query = query.where(AgentTask.status == status)

    result = await db.execute(query)
    tasks = result.scalars().all()

    return [TaskResponse.model_validate(t) for t in tasks]


@router.post("/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED, summary="Create agent task")
async def create_task(
    task_data: TaskCreate,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Create and queue an agent task"""
    # Verify audit exists
    audit_result = await db.execute(select(Audit).where(Audit.id == task_data.audit_id))
    audit = audit_result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(task_data.audit_id))

    task = AgentTask(
        **task_data.model_dump(),
        status=TaskStatus.PENDING,
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)

    # Queue task for processing
    from app.worker import agent_task
    agent_task.delay(str(task.id))

    logger.info("Agent task created", task_id=str(task.id), audit_id=str(task.audit_id), agent=task.agent_type, type=task.task_type, by=str(current_user.id))

    return TaskResponse.model_validate(task)


@router.get("/tasks/{task_id}", response_model=TaskResponse, summary="Get task by ID")
async def get_task(
    task_id: UUID,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Get task by ID"""
    result = await db.execute(select(AgentTask).where(AgentTask.id == task_id))
    task = result.scalar_one_or_none()
    if not task:
        raise NotFoundError("Task", str(task_id))

    return TaskResponse.model_validate(task)


@router.post("/tasks/{task_id}/cancel", response_model=TaskResponse, summary="Cancel task")
async def cancel_task(
    task_id: UUID,
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Cancel a running task"""
    result = await db.execute(select(AgentTask).where(AgentTask.id == task_id))
    task = result.scalar_one_or_none()
    if not task:
        raise NotFoundError("Task", str(task_id))

    if task.status not in [TaskStatus.PENDING, TaskStatus.RUNNING]:
        raise ValidationError("Can only cancel pending or running tasks")

    task.status = TaskStatus.CANCELLED
    await db.commit()
    await db.refresh(task)

    return TaskResponse.model_validate(task)