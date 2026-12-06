"""Dashboard Endpoints"""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
import structlog

from app.database import get_db
from app.models.audit import Audit, AuditStatus, AuditType
from app.models.finding import Finding, FindingStatus, RiskLevel
from app.models.document import Document
from app.models.agent import AgentTask, TaskStatus, AgentType
from app.models.user import User
from app.core.security import get_current_user, require_permission
from pydantic import BaseModel
from datetime import date, datetime, timedelta

logger = structlog.get_logger()

router = APIRouter()


class DashboardMetricsResponse(BaseModel):
    total_audits: int
    completed_audits: int
    ongoing_audits: int
    outstanding_findings: int
    high_risk_findings: int
    recommendations_implemented: int
    recommendations_overdue: int
    financial_exposure_identified: float
    by_status: dict
    by_type: dict
    by_risk_rating: dict
    overdue: int
    completed_this_month: int


class AIActivityResponse(BaseModel):
    id: str
    agent_type: AgentType
    task_type: str
    audit_id: str
    audit_title: str
    status: TaskStatus
    created_at: str
    completed_at: Optional[str]


@router.get("/metrics", response_model=DashboardMetricsResponse, summary="Get dashboard metrics")
async def get_dashboard_metrics(
    current_user: User = Depends(require_permission("audits", "read")),
    db: AsyncSession = Depends(get_db),
) -> DashboardMetricsResponse:
    """Get comprehensive dashboard metrics"""
    # Base query with user filtering
    base_audit_query = select(Audit)
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        base_audit_query = base_audit_query.where(
            or_(
                Audit.lead_auditor_id == current_user.id,
                Audit.assigned_team.contains([str(current_user.id)]),
            )
        )

    # Total audits
    total_result = await db.execute(select(func.count()).select_from(base_audit_query.subquery()))
    total_audits = total_result.scalar() or 0

    # By status
    status_result = await db.execute(
        select(Audit.status, func.count(Audit.id))
        .select_from(base_audit_query.subquery())
        .group_by(Audit.status)
    )
    by_status = {row[0]: row[1] for row in status_result.all()}

    # By type
    type_result = await db.execute(
        select(Audit.audit_type, func.count(Audit.id))
        .select_from(base_audit_query.subquery())
        .group_by(Audit.audit_type)
    )
    by_type = {row[0]: row[1] for row in type_result.all()}

    # By risk rating
    risk_result = await db.execute(
        select(Audit.risk_rating, func.count(Audit.id))
        .select_from(base_audit_query.subquery())
        .group_by(Audit.risk_rating)
    )
    by_risk_rating = {row[0]: row[1] for row in risk_result.all() if row[0]}

    # Completed audits
    completed_audits = by_status.get(AuditStatus.COMPLETED.value, 0)

    # Ongoing audits (planning, fieldwork, reporting)
    ongoing_statuses = [AuditStatus.PLANNING.value, AuditStatus.FIELDWORK.value, AuditStatus.REPORTING.value]
    ongoing_audits = sum(by_status.get(s, 0) for s in ongoing_statuses)

    # Overdue audits
    overdue_result = await db.execute(
        select(func.count(Audit.id))
        .select_from(base_audit_query.subquery())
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
    completed_month_result = await db.execute(
        select(func.count(Audit.id))
        .select_from(base_audit_query.subquery())
        .where(
            and_(
                Audit.status == AuditStatus.COMPLETED,
                Audit.actual_completion_date >= first_of_month,
            )
        )
    )
    completed_this_month = completed_month_result.scalar() or 0

    # Findings metrics
    base_finding_query = select(Finding)
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        base_finding_query = base_finding_query.where(
            or_(
                Finding.responsible_officer_id == current_user.id,
                Finding.created_by == current_user.id,
            )
        )

    # Outstanding findings (open, in_progress)
    outstanding_statuses = [FindingStatus.OPEN.value, FindingStatus.IN_PROGRESS.value]
    outstanding_result = await db.execute(
        select(func.count(Finding.id))
        .select_from(base_finding_query.subquery())
        .where(Finding.status.in_(outstanding_statuses))
    )
    outstanding_findings = outstanding_result.scalar() or 0

    # High risk findings
    high_risk_result = await db.execute(
        select(func.count(Finding.id))
        .select_from(base_finding_query.subquery())
        .where(Finding.risk_level.in_([RiskLevel.CRITICAL.value, RiskLevel.HIGH.value]))
    )
    high_risk_findings = high_risk_result.scalar() or 0

    # Recommendations implemented
    implemented_result = await db.execute(
        select(func.count(Finding.id))
        .select_from(base_finding_query.subquery())
        .where(Finding.status == FindingStatus.IMPLEMENTED.value)
    )
    recommendations_implemented = implemented_result.scalar() or 0

    # Recommendations overdue
    overdue_finding_result = await db.execute(
        select(func.count(Finding.id))
        .select_from(base_finding_query.subquery())
        .where(
            and_(
                Finding.implementation_deadline < date.today(),
                Finding.status.in_([FindingStatus.OPEN.value, FindingStatus.IN_PROGRESS.value]),
            )
        )
    )
    recommendations_overdue = overdue_finding_result.scalar() or 0

    # Financial exposure
    exposure_result = await db.execute(
        select(func.sum(Finding.financial_exposure))
        .select_from(base_finding_query.subquery())
        .where(Finding.financial_exposure.isnot(None))
    )
    financial_exposure = float(exposure_result.scalar() or 0)

    return DashboardMetricsResponse(
        total_audits=total_audits,
        completed_audits=completed_audits,
        ongoing_audits=ongoing_audits,
        outstanding_findings=outstanding_findings,
        high_risk_findings=high_risk_findings,
        recommendations_implemented=recommendations_implemented,
        recommendations_overdue=recommendations_overdue,
        financial_exposure_identified=financial_exposure,
        by_status=by_status,
        by_type=by_type,
        by_risk_rating=by_risk_rating,
        overdue=overdue,
        completed_this_month=completed_this_month,
    )


@router.get("/ai-activities", response_model=List[AIActivityResponse], summary="Get recent AI activities")
async def get_ai_activities(
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_permission("agents", "run")),
    db: AsyncSession = Depends(get_db),
) -> List[AIActivityResponse]:
    """Get recent AI agent activities"""
    query = (
        select(AgentTask, Audit)
        .join(Audit, AgentTask.audit_id == Audit.id)
        .order_by(AgentTask.created_at.desc())
        .limit(limit)
    )

    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        query = query.where(
            or_(
                Audit.lead_auditor_id == current_user.id,
                Audit.assigned_team.contains([str(current_user.id)]),
            )
        )

    result = await db.execute(query)
    rows = result.all()

    activities = []
    for task, audit in rows:
        activities.append(AIActivityResponse(
            id=str(task.id),
            agent_type=task.agent_type,
            task_type=task.task_type,
            audit_id=str(audit.id),
            audit_title=audit.title,
            status=task.status,
            created_at=task.created_at.isoformat(),
            completed_at=task.completed_at.isoformat() if task.completed_at else None,
        ))

    return activities


@router.get("/audit-trends", summary="Get audit trends for charts")
async def get_audit_trends(
    months: int = Query(6, ge=1, le=24),
    current_user: User = Depends(require_permission("audits", "read")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get audit trends for the last N months"""
    end_date = date.today()
    start_date = end_date - timedelta(days=months * 30)

    base_query = select(Audit).where(Audit.created_at >= start_date)
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        base_query = base_query.where(
            or_(
                Audit.lead_auditor_id == current_user.id,
                Audit.assigned_team.contains([str(current_user.id)]),
            )
        )

    # Group by month and status
    monthly_data = {}
    for i in range(months):
        month_start = (end_date.replace(day=1) - timedelta(days=i * 30)).replace(day=1)
        month_end = (month_start + timedelta(days=32)).replace(day=1) - timedelta(days=1)
        month_key = month_start.strftime("%b")

        status_result = await db.execute(
            select(Audit.status, func.count(Audit.id))
            .select_from(base_query.subquery())
            .where(
                and_(
                    Audit.created_at >= month_start,
                    Audit.created_at <= month_end,
                )
            )
            .group_by(Audit.status)
        )
        monthly_data[month_key] = {row[0]: row[1] for row in status_result.all()}

    # Reverse to chronological order
    monthly_data = dict(reversed(list(monthly_data.items())))

    return {
        "months": list(monthly_data.keys()),
        "data": monthly_data,
    }


@router.get("/finding-trends", summary="Get finding trends for charts")
async def get_finding_trends(
    months: int = Query(6, ge=1, le=24),
    current_user: User = Depends(require_permission("findings", "read")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get finding trends by risk level"""
    end_date = date.today()
    start_date = end_date - timedelta(days=months * 30)

    base_query = select(Finding).where(Finding.created_at >= start_date)
    if current_user.role and current_user.role.name not in ["admin", "audit_manager"]:
        base_query = base_query.where(
            or_(
                Finding.responsible_officer_id == current_user.id,
                Finding.created_by == current_user.id,
            )
        )

    risk_levels = [RiskLevel.CRITICAL.value, RiskLevel.HIGH.value, RiskLevel.MEDIUM.value, RiskLevel.LOW.value, RiskLevel.INFORMATIONAL.value]
    monthly_data = {}

    for i in range(months):
        month_start = (end_date.replace(day=1) - timedelta(days=i * 30)).replace(day=1)
        month_end = (month_start + timedelta(days=32)).replace(day=1) - timedelta(days=1)
        month_key = month_start.strftime("%b")

        risk_result = await db.execute(
            select(Finding.risk_level, func.count(Finding.id))
            .select_from(base_query.subquery())
            .where(
                and_(
                    Finding.created_at >= month_start,
                    Finding.created_at <= month_end,
                )
            )
            .group_by(Finding.risk_level)
        )
        monthly_data[month_key] = {row[0]: row[1] for row in risk_result.all()}

    monthly_data = dict(reversed(list(monthly_data.items())))

    return {
        "months": list(monthly_data.keys()),
        "risk_levels": risk_levels,
        "data": monthly_data,
    }