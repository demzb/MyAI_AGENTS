"""Audit Findings Endpoints"""
from typing import List, Optional
from uuid import UUID
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, and_
from sqlalchemy.orm import selectinload
import structlog

from app.database import get_db
from app.models.finding import Finding, FindingStatus, FindingCategory, RiskLevel
from app.models.audit import Audit
from app.models.user import User
from app.core.security import get_current_user, require_permission, require_role
from app.core.exceptions import NotFoundError, ValidationError
from pydantic import BaseModel, Field

logger = structlog.get_logger()

router = APIRouter()


# Pydantic schemas
class FindingBase(BaseModel):
    finding_number: str = Field(..., min_length=1, max_length=50)
    title: str = Field(..., min_length=1, max_length=255)
    criteria: str = Field(..., min_length=1)
    condition: str = Field(..., min_length=1)
    cause: str = Field(..., min_length=1)
    effect_risk: str = Field(..., min_length=1)
    recommendation: str = Field(..., min_length=1)
    management_response: Optional[str] = None
    responsible_officer_id: Optional[UUID] = None
    implementation_deadline: Optional[date] = None
    risk_level: RiskLevel = RiskLevel.MEDIUM
    finding_category: FindingCategory = FindingCategory.OTHER
    financial_exposure: Optional[float] = Field(None, ge=0)
    evidence_references: List[UUID] = Field(default_factory=list)


class FindingCreate(FindingBase):
    pass


class FindingUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    criteria: Optional[str] = None
    condition: Optional[str] = None
    cause: Optional[str] = None
    effect_risk: Optional[str] = None
    recommendation: Optional[str] = None
    management_response: Optional[str] = None
    responsible_officer_id: Optional[UUID] = None
    implementation_deadline: Optional[date] = None
    risk_level: Optional[RiskLevel] = None
    finding_category: Optional[FindingCategory] = None
    status: Optional[FindingStatus] = None
    financial_exposure: Optional[float] = Field(None, ge=0)
    evidence_references: Optional[List[UUID]] = None


class FindingResponse(BaseModel):
    id: UUID
    audit_id: UUID
    finding_number: str
    title: str
    criteria: str
    condition: str
    cause: str
    effect_risk: str
    recommendation: str
    management_response: Optional[str]
    responsible_officer_id: Optional[UUID]
    responsible_officer_name: Optional[str] = None
    implementation_deadline: Optional[date]
    risk_level: RiskLevel
    finding_category: FindingCategory
    status: FindingStatus
    evidence_references: List[UUID]
    financial_exposure: Optional[float]
    created_by: Optional[UUID]
    approved_by: Optional[UUID]
    approved_at: Optional[str]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class FindingListResponse(BaseModel):
    findings: List[FindingResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


@router.get("", response_model=FindingListResponse, summary="List findings")
async def list_findings(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    audit_id: Optional[UUID] = Query(None),
    status: Optional[FindingStatus] = Query(None),
    risk_level: Optional[RiskLevel] = Query(None),
    finding_category: Optional[FindingCategory] = Query(None),
    responsible_officer_id: Optional[UUID] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(require_permission("findings", "read")),
    db: AsyncSession = Depends(get_db),
) -> FindingListResponse:
    """List findings with pagination and filters"""
    query = select(Finding).options(
        selectinload(Finding.responsible_officer),
        selectinload(Finding.audit),
    )

    # Apply filters
    if audit_id:
        query = query.where(Finding.audit_id == audit_id)
    if status:
        query = query.where(Finding.status == status)
    if risk_level:
        query = query.where(Finding.risk_level == risk_level)
    if finding_category:
        query = query.where(Finding.finding_category == finding_category)
    if responsible_officer_id:
        query = query.where(Finding.responsible_officer_id == responsible_officer_id)
    if search:
        query = query.where(
            or_(
                Finding.finding_number.ilike(f"%{search}%"),
                Finding.title.ilike(f"%{search}%"),
            )
        )

    # For non-admin/manager users, filter to relevant findings
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        query = query.where(
            or_(
                Finding.responsible_officer_id == current_user.id,
                Finding.created_by == current_user.id,
            )
        )

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Apply pagination and ordering
    query = query.order_by(Finding.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    findings = result.scalars().all()

    finding_responses = []
    for finding in findings:
        finding_responses.append(FindingResponse(
            id=finding.id,
            audit_id=finding.audit_id,
            finding_number=finding.finding_number,
            title=finding.title,
            criteria=finding.criteria,
            condition=finding.condition,
            cause=finding.cause,
            effect_risk=finding.effect_risk,
            recommendation=finding.recommendation,
            management_response=finding.management_response,
            responsible_officer_id=finding.responsible_officer_id,
            responsible_officer_name=finding.responsible_officer.full_name if finding.responsible_officer else None,
            implementation_deadline=finding.implementation_deadline,
            risk_level=finding.risk_level,
            finding_category=finding.finding_category,
            status=finding.status,
            evidence_references=finding.evidence_references or [],
            financial_exposure=float(finding.financial_exposure) if finding.financial_exposure else None,
            created_by=finding.created_by,
            approved_by=finding.approved_by,
            approved_at=finding.approved_at.isoformat() if finding.approved_at else None,
            created_at=finding.created_at.isoformat(),
            updated_at=finding.updated_at.isoformat(),
        ))

    return FindingListResponse(
        findings=finding_responses,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.post("", response_model=FindingResponse, status_code=status.HTTP_201_CREATED, summary="Create finding")
async def create_finding(
    audit_id: UUID,
    finding_data: FindingCreate,
    current_user: User = Depends(require_permission("findings", "create")),
    db: AsyncSession = Depends(get_db),
) -> FindingResponse:
    """Create a new audit finding"""
    # Verify audit exists and user has access
    audit_result = await db.execute(select(Audit).where(Audit.id == audit_id))
    audit = audit_result.scalar_one_or_none()
    if not audit:
        raise NotFoundError("Audit", str(audit_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if audit.lead_auditor_id != current_user.id and str(current_user.id) not in (audit.assigned_team or []):
            raise HTTPException(status_code=403, detail="Access denied to this audit")

    # Check finding_number uniqueness within audit
    existing = await db.execute(
        select(Finding).where(
            and_(
                Finding.audit_id == audit_id,
                Finding.finding_number == finding_data.finding_number,
            )
        )
    )
    if existing.scalar_one_or_none():
        raise ValidationError("Finding number already exists in this audit")

    # Validate responsible officer if provided
    if finding_data.responsible_officer_id:
        officer_result = await db.execute(select(User).where(User.id == finding_data.responsible_officer_id))
        if not officer_result.scalar_one_or_none():
            raise NotFoundError("Responsible officer", str(finding_data.responsible_officer_id))

    # Validate evidence references if provided
    if finding_data.evidence_references:
        from app.models.document import Document
        evidence_result = await db.execute(
            select(Document.id).where(Document.id.in_(finding_data.evidence_references))
        )
        found_ids = {row[0] for row in evidence_result.all()}
        missing = set(finding_data.evidence_references) - found_ids
        if missing:
            raise NotFoundError("Evidence documents", str(missing))

    finding = Finding(
        **finding_data.model_dump(),
        audit_id=audit_id,
        created_by=current_user.id,
    )
    db.add(finding)
    await db.commit()
    await db.refresh(finding, ["responsible_officer", "audit"])

    logger.info("Finding created", finding_id=str(finding.id), number=finding.finding_number, audit_id=str(audit_id), by=str(current_user.id))

    return FindingResponse(
        id=finding.id,
        audit_id=finding.audit_id,
        finding_number=finding.finding_number,
        title=finding.title,
        criteria=finding.criteria,
        condition=finding.condition,
        cause=finding.cause,
        effect_risk=finding.effect_risk,
        recommendation=finding.recommendation,
        management_response=finding.management_response,
        responsible_officer_id=finding.responsible_officer_id,
        responsible_officer_name=finding.responsible_officer.full_name if finding.responsible_officer else None,
        implementation_deadline=finding.implementation_deadline,
        risk_level=finding.risk_level,
        finding_category=finding.finding_category,
        status=finding.status,
        evidence_references=finding.evidence_references or [],
        financial_exposure=float(finding.financial_exposure) if finding.financial_exposure else None,
        created_by=finding.created_by,
        approved_by=finding.approved_by,
        approved_at=finding.approved_at.isoformat() if finding.approved_at else None,
        created_at=finding.created_at.isoformat(),
        updated_at=finding.updated_at.isoformat(),
    )


@router.get("/{finding_id}", response_model=FindingResponse, summary="Get finding by ID")
async def get_finding(
    finding_id: UUID,
    current_user: User = Depends(require_permission("findings", "read")),
    db: AsyncSession = Depends(get_db),
) -> FindingResponse:
    """Get finding by ID"""
    result = await db.execute(
        select(Finding)
        .options(selectinload(Finding.responsible_officer), selectinload(Finding.audit))
        .where(Finding.id == finding_id)
    )
    finding = result.scalar_one_or_none()
    if not finding:
        raise NotFoundError("Finding", str(finding_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if finding.responsible_officer_id != current_user.id and finding.created_by != current_user.id:
            # Check if user is on the audit team
            audit = finding.audit
            if audit.lead_auditor_id != current_user.id and str(current_user.id) not in (audit.assigned_team or []):
                raise HTTPException(status_code=403, detail="Access denied to this finding")

    return FindingResponse(
        id=finding.id,
        audit_id=finding.audit_id,
        finding_number=finding.finding_number,
        title=finding.title,
        criteria=finding.criteria,
        condition=finding.condition,
        cause=finding.cause,
        effect_risk=finding.effect_risk,
        recommendation=finding.recommendation,
        management_response=finding.management_response,
        responsible_officer_id=finding.responsible_officer_id,
        responsible_officer_name=finding.responsible_officer.full_name if finding.responsible_officer else None,
        implementation_deadline=finding.implementation_deadline,
        risk_level=finding.risk_level,
        finding_category=finding.finding_category,
        status=finding.status,
        evidence_references=finding.evidence_references or [],
        financial_exposure=float(finding.financial_exposure) if finding.financial_exposure else None,
        created_by=finding.created_by,
        approved_by=finding.approved_by,
        approved_at=finding.approved_at.isoformat() if finding.approved_at else None,
        created_at=finding.created_at.isoformat(),
        updated_at=finding.updated_at.isoformat(),
    )


@router.patch("/{finding_id}", response_model=FindingResponse, summary="Update finding")
async def update_finding(
    finding_id: UUID,
    finding_data: FindingUpdate,
    current_user: User = Depends(require_permission("findings", "update")),
    db: AsyncSession = Depends(get_db),
) -> FindingResponse:
    """Update finding"""
    result = await db.execute(
        select(Finding)
        .options(selectinload(Finding.responsible_officer), selectinload(Finding.audit))
        .where(Finding.id == finding_id)
    )
    finding = result.scalar_one_or_none()
    if not finding:
        raise NotFoundError("Finding", str(finding_id))

    # Check access for non-admin/manager
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        if finding.created_by != current_user.id:
            raise HTTPException(status_code=403, detail="Only the creator or managers can update this finding")

    # Validate responsible officer if provided
    if finding_data.responsible_officer_id is not None:
        if finding_data.responsible_officer_id:
            officer_result = await db.execute(select(User).where(User.id == finding_data.responsible_officer_id))
            if not officer_result.scalar_one_or_none():
                raise NotFoundError("Responsible officer", str(finding_data.responsible_officer_id))
        finding.responsible_officer_id = finding_data.responsible_officer_id

    # Validate evidence references if provided
    if finding_data.evidence_references is not None:
        if finding_data.evidence_references:
            from app.models.document import Document
            evidence_result = await db.execute(
                select(Document.id).where(Document.id.in_(finding_data.evidence_references))
            )
            found_ids = {row[0] for row in evidence_result.all()}
            missing = set(finding_data.evidence_references) - found_ids
            if missing:
                raise NotFoundError("Evidence documents", str(missing))
        finding.evidence_references = finding_data.evidence_references

    # Update fields
    update_data = finding_data.model_dump(
        exclude={"responsible_officer_id", "evidence_references"},
        exclude_unset=True
    )
    for field, value in update_data.items():
        setattr(finding, field, value)

    await db.commit()
    await db.refresh(finding, ["responsible_officer"])

    logger.info("Finding updated", finding_id=str(finding.id), by=str(current_user.id))

    return FindingResponse(
        id=finding.id,
        audit_id=finding.audit_id,
        finding_number=finding.finding_number,
        title=finding.title,
        criteria=finding.criteria,
        condition=finding.condition,
        cause=finding.cause,
        effect_risk=finding.effect_risk,
        recommendation=finding.recommendation,
        management_response=finding.management_response,
        responsible_officer_id=finding.responsible_officer_id,
        responsible_officer_name=finding.responsible_officer.full_name if finding.responsible_officer else None,
        implementation_deadline=finding.implementation_deadline,
        risk_level=finding.risk_level,
        finding_category=finding.finding_category,
        status=finding.status,
        evidence_references=finding.evidence_references or [],
        financial_exposure=float(finding.financial_exposure) if finding.financial_exposure else None,
        created_by=finding.created_by,
        approved_by=finding.approved_by,
        approved_at=finding.approved_at.isoformat() if finding.approved_at else None,
        created_at=finding.created_at.isoformat(),
        updated_at=finding.updated_at.isoformat(),
    )


@router.post("/{finding_id}/approve", response_model=FindingResponse, summary="Approve finding")
async def approve_finding(
    finding_id: UUID,
    current_user: User = Depends(require_role("audit_manager", "admin")),
    db: AsyncSession = Depends(get_db),
) -> FindingResponse:
    """Approve finding (requires audit_manager or admin role)"""
    from app.models.user import UserRole

    result = await db.execute(
        select(Finding)
        .options(selectinload(Finding.responsible_officer))
        .where(Finding.id == finding_id)
    )
    finding = result.scalar_one_or_none()
    if not finding:
        raise NotFoundError("Finding", str(finding_id))

    if finding.approved_at:
        raise ValidationError("Finding already approved")

    finding.approved_by = current_user.id
    finding.approved_at = datetime.utcnow()
    finding.status = FindingStatus.OPEN

    await db.commit()
    await db.refresh(finding, ["responsible_officer"])

    logger.info("Finding approved", finding_id=str(finding.id), by=str(current_user.id))

    return FindingResponse(
        id=finding.id,
        audit_id=finding.audit_id,
        finding_number=finding.finding_number,
        title=finding.title,
        criteria=finding.criteria,
        condition=finding.condition,
        cause=finding.cause,
        effect_risk=finding.effect_risk,
        recommendation=finding.recommendation,
        management_response=finding.management_response,
        responsible_officer_id=finding.responsible_officer_id,
        responsible_officer_name=finding.responsible_officer.full_name if finding.responsible_officer else None,
        implementation_deadline=finding.implementation_deadline,
        risk_level=finding.risk_level,
        finding_category=finding.finding_category,
        status=finding.status,
        evidence_references=finding.evidence_references or [],
        financial_exposure=float(finding.financial_exposure) if finding.financial_exposure else None,
        created_by=finding.created_by,
        approved_by=finding.approved_by,
        approved_at=finding.approved_at.isoformat() if finding.approved_at else None,
        created_at=finding.created_at.isoformat(),
        updated_at=finding.updated_at.isoformat(),
    )


@router.delete("/{finding_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete finding")
async def delete_finding(
    finding_id: UUID,
    current_user: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete finding (admin only)"""
    result = await db.execute(select(Finding).where(Finding.id == finding_id))
    finding = result.scalar_one_or_none()
    if not finding:
        raise NotFoundError("Finding", str(finding_id))

    await db.delete(finding)
    await db.commit()

    logger.info("Finding deleted", finding_id=str(finding_id), by=str(current_user.id))