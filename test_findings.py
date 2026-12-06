"""Audit Findings Tests"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import uuid4

from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS
from app.models.audit import Audit, AuditType, AuditStatus
from app.models.finding import Finding, FindingStatus, FindingCategory, RiskLevel
from app.core.security import get_password_hash


@pytest.fixture
async def auditor_role(db: AsyncSession):
    role = Role(
        name=UserRole.AUDITOR.value,
        description="Auditor",
        permissions=DEFAULT_ROLE_PERMISSIONS[UserRole.AUDITOR],
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return role


@pytest.fixture
async def auditor_user(db: AsyncSession, auditor_role: Role):
    user = User(
        email="auditor@test.com",
        password_hash=get_password_hash("TestPassword123!"),
        full_name="Test Auditor",
        role_id=auditor_role.id,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@pytest.fixture
async def test_audit(db: AsyncSession, auditor_user: User):
    audit = Audit(
        audit_number="AUD-2024-TEST",
        title="Test Audit for Findings",
        audit_type=AuditType.FINANCIAL,
        status=AuditStatus.FIELDWORK,
        lead_auditor_id=auditor_user.id,
        created_by=auditor_user.id,
    )
    db.add(audit)
    await db.commit()
    await db.refresh(audit)
    return audit


@pytest.fixture
async def auth_headers(client: AsyncClient, auditor_user: User):
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": "auditor@test.com", "password": "TestPassword123!"},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestFindings:
    @pytest.mark.asyncio
    async def test_create_finding(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        response = await client.post(
            f"/api/v1/audits/{test_audit.id}/findings",
            json={
                "finding_number": "F-2024-001",
                "title": "Unsupported Expenditure",
                "criteria": "Public Finance Act 2014, Section 12(3)",
                "condition": "Expenditure of GMD 500,000 lacks supporting documentation",
                "cause": "Inadequate document retention procedures",
                "effect_risk": "Potential misappropriation of funds; financial exposure GMD 500,000",
                "recommendation": "Implement mandatory document retention policy and recover unsupported expenditure",
                "risk_level": "high",
                "finding_category": "financial",
                "financial_exposure": 500000,
            },
            headers=auth_headers,
        )
        assert response.status_code == 201
        data = response.json()
        assert data["finding_number"] == "F-2024-001"
        assert data["criteria"] == "Public Finance Act 2014, Section 12(3)"
        assert data["risk_level"] == "high"
        assert data["status"] == "open"

    @pytest.mark.asyncio
    async def test_create_finding_missing_required_fields(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        response = await client.post(
            f"/api/v1/audits/{test_audit.id}/findings",
            json={
                "finding_number": "F-2024-002",
                "title": "Incomplete Finding",
                # Missing required fields: criteria, condition, cause, effect_risk, recommendation
            },
            headers=auth_headers,
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_list_findings(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        response = await client.get(f"/api/v1/findings?audit_id={test_audit.id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "findings" in data
        assert "total" in data

    @pytest.mark.asyncio
    async def test_list_findings_with_filters(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        response = await client.get(
            f"/api/v1/findings?audit_id={test_audit.id}&risk_level=high&status=open",
            headers=auth_headers,
        )
        assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_get_finding(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        create_response = await client.post(
            f"/api/v1/audits/{test_audit.id}/findings",
            json={
                "finding_number": "F-2024-003",
                "title": "Test Finding for Get",
                "criteria": "Test criteria",
                "condition": "Test condition",
                "cause": "Test cause",
                "effect_risk": "Test effect",
                "recommendation": "Test recommendation",
            },
            headers=auth_headers,
        )
        finding_id = create_response.json()["id"]

        response = await client.get(f"/api/v1/findings/{finding_id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == finding_id
        assert data["finding_number"] == "F-2024-003"

    @pytest.mark.asyncio
    async def test_update_finding(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        create_response = await client.post(
            f"/api/v1/audits/{test_audit.id}/findings",
            json={
                "finding_number": "F-2024-004",
                "title": "Finding to Update",
                "criteria": "Test criteria",
                "condition": "Test condition",
                "cause": "Test cause",
                "effect_risk": "Test effect",
                "recommendation": "Test recommendation",
            },
            headers=auth_headers,
        )
        finding_id = create_response.json()["id"]

        response = await client.patch(
            f"/api/v1/findings/{finding_id}",
            json={
                "title": "Updated Finding Title",
                "risk_level": "critical",
                "status": "in_progress",
            },
            headers=auth_headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["title"] == "Updated Finding Title"
        assert data["risk_level"] == "critical"
        assert data["status"] == "in_progress"

    @pytest.mark.asyncio
    async def test_approve_finding(self, client: AsyncClient, auth_headers: dict, test_audit: Audit):
        # Need audit_manager role for approval - this test would need a different user
        # Placeholder for approval test
        pass