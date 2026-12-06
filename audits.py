"""Audit Engagement Endpoints"""
from typing import List, Optional
from uuid import UUID
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, and_
from sqlalchemy.orm import selectinload
import structlog

from app.database import get_db
from app.models.audit import Audit, AuditType, AuditStatus, RiskRating
from app.models.user import User
from app.core.security import get_current_user, require_permission
from app.core.exceptions import NotFoundError, ValidationError
from pydantic import BaseModel, Field

logger = structlog.get_logger()

router = APIRouter()


# Pydantic schemas
class AuditBase(BaseModel):
    audit_number: str = Field(..., min_length=1, max_length=50)
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    audit_type: AuditType
    entity_name: Optional[str] = None
    entity_code: Optional[str] = None
    financial_year: Optional[str] = None
    planning_start_date: Optional[date] = None
    planning_end_date: Optional[date] = None
    fieldwork_start_date: Optional[date] = None
    fieldwork_end_date: Optional[date] = None
    reporting_deadline: Optional[date] = None
    budget_hours: Optional[float] = Field(None, ge=0)
    risk_rating: Optional[RiskRating] = None


class AuditCreate(AuditBase):
    lead_auditor_id: Optional[UUID] = None
    assigned_team: List[UUID] = Field(default_factory=list)


class AuditUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    audit_type: Optional[AuditType] = None
    status: Optional[AuditStatus] = None
    risk_rating: Optional[RiskRating] = None
    lead_auditor_id: Optional[UUID] = None
    assigned_team: Optional[List[UUID]] = None
    entity_name: Optional[str] = None
    entity_code: Optional[str] = None
    financial_year: Optional[str] = None
    planning_start_date: Optional[date] = None
    planning_end_date: Optional[date] = None
    fieldwork_start_date: Optional[date] = None
    fieldwork_end_date: Optional[date] = None
    reporting_deadline: Optional[date] = None
    actual_completion_date: Optional[date] = None
    budget_hours: Optional[float] = Field(None, ge=0)
    actual_hours: Optional[float] = Field(None, ge=0)


class AuditResponse(BaseModel):
    id: UUID
    audit_number: str
    title: str
    description: Optional[str]
    audit_type: AuditType
    status: AuditStatus
    risk_rating: Optional[RiskRating]
    lead_auditor_id: Optional[UUID]
    lead_auditor_name: Optional[str] = None
    assigned_team: List[UUID]
    entity_name: Optional[str]
    entity_code: Optional[str]
    financial_year: Optional[str]
    planning_start_date: Optional[date]
    planning_end_date: Optional[date]
    fieldwork_start_date: Optional[date]
    fieldwork_end_date: Optional[date]
    reporting_deadline: Optional[date]
    actual_completion_date: Optional[date]
    budget_hours: Optional[float]
    actual_hours: float
    created_by: Optional[UUID]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class AuditListResponse(BaseModel):
    audits: List[AuditResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class AuditStatsResponse(BaseModel):
    total: int
    by_status: dict
    by_type: dict
    by_risk_rating: dict
    overdue: int
    completed_this_month: int


@router.get("", response_model=AuditListResponse, summary="List audits")
async def list_audits(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[AuditStatus] = Query(None),
    audit_type: Optional[AuditType] = Query(None),
    risk_rating: Optional[RiskRating] = Query(None),
    entity_name: Optional[str] = Query(None),
    financial_year: Optional[str] = Query(None),
    lead_auditor_id: Optional[UUID] = Query(None),
    current_user: User = Depends(require_permission("audits", "read")),
    db: AsyncSession = Depends(get_db),
) -> AuditListResponse:
    """List audits with pagination and filters"""
    query = select(Audit).options(
        selectinload(Audit.lead_auditor)
    )

    # Apply filters
    if search:
        query = query.where(
            or_(
                Audit.audit_number.ilike(f"%{search}%"),
                Audit.title.ilike(f"%{search}%"),
                Audit.entity_name.ilike(f"%{search}%"),
            )
        )
    if status:
        query = query.where(Audit.status == status)
    if audit_type:
        query = query.where(Audit.audit_type == audit_type)
    if risk_rating:
        query = query.where(Audit.risk_rating == risk_rating)
    if entity_name:
        query = query.where(Audit.entity_name.ilike(f"%{entity_name}%"))
    if financial_year:
        query = query.where(Audit.financial_year == financial_year)
    if lead_auditor_id:
        query = query.where(Audit.lead_auditor_id == lead_auditor_id)

    # For non-admin/manager users, filter to assigned audits
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        query = query.where(
            or_(
                Audit.lead_auditor_id == current_user.id,
                Audit.assigned_team.contains([str(current_user.id)]),
            )
        )

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Apply pagination and ordering
    query = query.order_by(Audit.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    audits = result.scalars().all()

    audit_responses = []
    for audit in audits:
        audit_responses.append(AuditResponse(
            id=audit.id,
            audit_number=audit.audit_number,
            title=audit.title,
            description=audit.description,
            audit_type=audit.audit_type,
            status=audit.status,
            risk_rating=audit.risk_rating,
            lead_auditor_id=audit.lead_auditor_id,
            lead_auditor_name=audit.lead_auditor.full_name if audit.lead_auditor else None,
            assigned_team=audit.assigned_team or [],
            entity_name=audit.entity_name,
            entity_code=audit.entity_code,
            financial_year=audit.financial_year,
            planning_start_date=audit.planning_start_date,
            planning_end_date=audit.planning_end_date,
            fieldwork_start_date=audit.fieldwork_start_date,
            fieldwork_end_date=audit.fieldwork_end_date,
            reporting_deadline=audit.reporting_deadline,
            actual_completion_date=audit.actual_completion_date,
            budget_hours=float(audit.budget_hours) if audit.budget_hours else None,
            actual_hours=float(audit.actual_hours) if audit.actual_hours else 0,
            created_by=audit.created_by,
            created_at=audit.created_at.isoformat(),
            updated_at=audit.updated_at.isoformat(),
        ))

    return AuditListResponse(
        audits=audit_responses,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get("/stats", response_model=AuditStatsResponse, summary="Get audit statistics")
async def get_audit_stats(
    current_user: User = Depends(require_permission("audits", "read")),
    db: AsyncSession = Depends(get_db),
) -> AuditStatsResponse:
    """Get audit portfolio statistics"""
    # Base query with user filtering
    base_query = select(Audit)
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        base_query = base_query.where(
            or_(
                Audit.lead_auditor_id == current_user.id,
                Audit.assigned_team.contains([str(current_user.id)]),
            )
        )

    # Total count
    total_result = await db.execute(select(func.count()).select_from(base_query.subquery()))
    total = total_result.scalar() or 0

    # By status
    status_result = await db.execute(
        select(Audit.status, func.count(Audit.id))
        .select_from(base_query.subquery())
        .group_by(Audit.status)
    )
    by_status = {row[0]: row[1] for row in status_result.all()}

    # By type
    type_result = await db.execute(
        select(Audit.audit_type, func.count(Audit.id))
        .select_from(base_query.subquery())
        .group_by(Audit.audit_type)
    )
    by_type = {row[0]: row[1] for row in type_result.all()}

    # By risk rating
    risk_result = await db.execute(
        select(Audit.risk_rating, func.count(Audit.id))
        .select_from(base_query.subquery())
        .group_by(Audit.risk_rating)
    )
    by_risk_rating = {row[0]: row[1] for row in risk_result.all() if row[0]}

    # Overdue (reporting deadline passed, not completed)
    overdue_result = await db.execute(
        select(func.count(Audit.id))
        .select_from(base_query.subquery())
        .where(
            and_(
                Audit.reporting_deadline < date.today(),
                Audit.status != AuditStatus.COMPLETED,
                Audit.status != AuditStatus.ARCHIVED,
            )
        )
    )
    overdue = overdue_result.scalar() or 0

    # Completed this month
    first_of_month = date.today().replace(day=1)
    completed_result = await db.execute(
        select(func.count(Audit.id))
        .select_from(base_query.subquery())
        .where(
            and_(
                Audit.status == AuditStatus.COMPLETED,
                Audit.actual_completion_date >= first_of_month,
            )
        )
    )
    completed_this_month = completed_result.scalar() or 0

    return AuditStatsResponse(
        total=total,
        by_status=by_status,
        by_type=by_type,
        by_risk_rating=by_risk_rating,
        overdue=overdue,
        completed_this_month=completed_this_month,
    )


@router.post("", response_model=AuditResponse, status_code=status.HTTP_201_CREATED, summary="Create audit")
async def create_audit(
    audit_data: AuditCreate,
    current_user: User = Depends(require_permission("audits", "create")),
    db: AsyncSession = Depends(get_db),
) -> AuditResponse:
    """Create a new audit engagement"""
    # Check audit_number uniqueness
    result = await db.execute(select(Audit).where(Audit.audit_number == audit_data.audit_number))
    if result.scalar_one_or_none():
        raise ValidationError("Audit number already exists")

    # Validate lead auditor if provided
    if audit_data.lead_auditor_id:
        lead_result = await db.execute(select(User).where(User.id == audit_data.lead_auditor_id))
        if not lead_result.scalar_one_or_none():
            raise NotFoundError("Lead auditor", str(audit_data.lead_auditor_id))

    # Validate assigned team members
    if audit_data.assigned_team:
        team_result = await db.execute(
            select(User.id).where(User.id.in_(audit_data.assigned_team))
        )
        found_ids = {row[0] for row in team_result.all()}
        missing = set(audit_data.assigned_team) - found_ids
        if missing:
            raise NotFoundError("Team members", str(missing))

    audit = Audit(
        **audit_data.model_dump(exclude={"lead_auditor_id", "assigned_team"}),
        lead_auditor_id=audit_data.lead_auditor_id,
        assigned_team=[str(uid) for uid in audit_data.assigned_team] if audit_data.assigned_team else [],
        created_by=current_user.id,
    )
    db.add(audit)
    await db.commit()
    await db.refresh(audit)

    # Load relationships for response
    await db.refresh(audit, ["lead_auditor"])

    logger.info("Audit created", audit_id=str(audit.id), number=audit.audit_number, by=str(current_user.id))

    return AuditResponse(
        id=audit.id,
        audit_number=audit.audit_number,
        title=audit.title,
        description=audit.description,
        audit_type=audit.audit_type,
        status=audit.status,
        risk_rating=audit.risk_rating,
        lead_auditor_id=audit.lead_auditor_id,
        lead_auditor_name=audit.lead_auditor.full_name if audit.lead_auditor else None,
        assigned_team=[UUID(uid) for uid in (audit.assigned_team or [])],
        entity_name=audit.entity_name,
        entity_code=audit.entity_code,
        financial_year=audit.financial_year,
        planning_start_date=audit.planning_start_date,
        planning_end_date=audit.planning_end_date,
        fieldwork_start_date=audit.fieldwork_start_date,
        fieldwork_end_date=audit.fieldwork_end_date,
        reporting_deadline=audit.reporting_deadline,
        actual_completion_date=audit.actual_completion_date,
        budget_hours=float(audit.budget_hours) if audit.budget_hours else None,
        actual_hours=float(audit.actual_hours) if audit.actual_hours else 0,
        created_by=audit.created_by,
        created_at=audit.created_at.isoformat(),
        updated_at=audit.updated_at.isoformat(),
    )


@router.get("/{audit_id}", response_model=AuditResponse, summary="Get audit by ID")
async def get_audit(
    audit_id: UUID,
    current_user: User = Depends(require_permission("audits", "read")),
    db: AsyncSession = Depends(get_db),
) -> AuditResponse:
    """Get audit by ID with full details"""
    result = await db.execute(
        select(Audit).options(selectinload(Audit.lead_auditor)).where(Audit.id == audit_id)
    )
    audit = result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(audit_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if audit.lead_auditor_id != current_user.id and str(current_user.id) not in (audit.assigned_team or []):
            raise HTTPException(status_code=403, detail="Access denied to this audit")

    return AuditResponse(
        id=audit.id,
        audit_number=audit.audit_number,
        title=audit.title,
        description=audit.description,
        audit_type=audit.audit_type,
        status=audit.status,
        risk_rating=audit.risk_rating,
        lead_auditor_id=audit.lead_auditor_id,
        lead_auditor_name=audit.lead_auditor.full_name if audit.lead_auditor else None,
        assigned_team=[UUID(uid) for uid in (audit.assigned_team or [])],
        entity_name=audit.entity_name,
        entity_code=audit.entity_code,
        financial_year=audit.financial_year,
        planning_start_date=audit.planning_start_date,
        planning_end_date=audit.planning_end_date,
        fieldwork_start_date=audit.fieldwork_start_date,
        fieldwork_end_date=audit.fieldwork_end_date,
        reporting_deadline=audit.reporting_deadline,
        actual_completion_date=audit.actual_completion_date,
        budget_hours=float(audit.budget_hours) if audit.budget_hours else None,
        actual_hours=float(audit.actual_hours) if audit.actual_hours else 0,
        created_by=audit.created_by,
        created_at=audit.created_at.isoformat(),
        updated_at=audit.updated_at.isoformat(),
    )


@router.patch("/{audit_id}", response_model=AuditResponse, summary="Update audit")
async def update_audit(
    audit_id: UUID,
    audit_data: AuditUpdate,
    current_user: User = Depends(require_permission("audits", "update")),
    db: AsyncSession = Depends(get_db),
) -> AuditResponse:
    """Update audit engagement"""
    result = await db.execute(
        select(Audit).options(selectinload(Audit.lead_auditor)).where(Audit.id == audit_id)
    )
    audit = result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(audit_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if audit.lead_auditor_id != current_user.id:
            raise HTTPException(status_code=403, detail="Only lead auditor or managers can update this audit")

    # Validate lead auditor if provided
    if audit_data.lead_auditor_id is not None:
        if audit_data.lead_auditor_id:
            lead_result = await db.execute(select(User).where(User.id == audit_data.lead_auditor_id))
            if not lead_result.scalar_one_or_none():
                raise NotFoundError("Lead auditor", str(audit_data.lead_auditor_id))
        audit.lead_auditor_id = audit_data.lead_auditor_id

    # Validate assigned team if provided
    if audit_data.assigned_team is not None:
        if audit_data.assigned_team:
            team_result = await db.execute(
                select(User.id).where(User.id.in_(audit_data.assigned_team))
            )
            found_ids = {row[0] for row in team_result.all()}
            missing = set(audit_data.assigned_team) - found_ids
            if missing:
                raise NotFoundError("Team members", str(missing))
        audit.assigned_team = [str(uid) for uid in audit_data.assigned_team] if audit_data.assigned_team else []

    # Update fields
    update_data = audit_data.model_dump(exclude={"lead_auditor_id", "assigned_team"}, exclude_unset=True)
    for field, value in update_data.items():
        setattr(audit, field, value)

    # Handle status transitions
    if audit_data.status == AuditStatus.COMPLETED and audit.status != AuditStatus.COMPLETED:
        audit.actual_completion_date = date.today()

    await db.commit()
    await db.refresh(audit, ["lead_auditor"])

    logger.info("Audit updated", audit_id=str(audit.id), by=str(current_user.id))

    return AuditResponse(
        id=audit.id,
        audit_number=audit.audit_number,
        title=audit.title,
        description=audit.description,
        audit_type=audit.audit_type,
        status=audit.status,
        risk_rating=audit.risk_rating,
        lead_auditor_id=audit.lead_auditor_id,
        lead_auditor_name=audit.lead_auditor.full_name if audit.lead_auditor else None,
        assigned_team=[UUID(uid) for uid in (audit.assigned_team or [])],
        entity_name=audit.entity_name,
        entity_code=audit.entity_code,
        financial_year=audit.financial_year,
        planning_start_date=audit.planning_start_date,
        planning_end_date=audit.planning_end_date,
        fieldwork_start_date=audit.fieldwork_start_date,
        fieldwork_end_date=audit.fieldwork_end_date,
        reporting_deadline=audit.reporting_deadline,
        actual_completion_date=audit.actual_completion_date,
        budget_hours=float(audit.budget_hours) if audit.budget_hours else None,
        actual_hours=float(audit.actual_hours) if audit.actual_hours else 0,
        created_by=audit.created_by,
        created_at=audit.created_at.isoformat(),
        updated_at=audit.updated_at.isoformat(),
    )


@router.delete("/{audit_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete audit")
async def delete_audit(
    audit_id: UUID,
    current_user: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete audit (admin only)"""
    from app.core.security import require_role
    from app.models.user import UserRole

    result = await db.execute(select(Audit).where(Audit.id == audit_id))
    audit = result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(audit_id))

    await db.delete(audit)
    await db.commit()

    logger.info("Audit deleted", audit_id=str(audit_id), by=str(current_user.id))