"""Audit Engagement Tests"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import uuid4
from datetime import date

from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS
from app.models.audit import Audit, AuditType, AuditStatus, RiskRating
from app.core.security import get_password_hash


@pytest.fixture
async def audit_manager_role(db: AsyncSession):
    role = Role(
        name=UserRole.AUDIT_MANAGER.value,
        description="Audit Manager",
        permissions=DEFAULT_ROLE_PERMISSIONS[UserRole.AUDIT_MANAGER],
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return role


@pytest.fixture
async def audit_manager_user(db: AsyncSession, audit_manager_role: Role):
    user = User(
        email="manager@test.com",
        password_hash=get_password_hash("TestPassword123!"),
        full_name="Test Manager",
        role_id=audit_manager_role.id,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@pytest.fixture
async def auth_headers(client: AsyncClient, audit_manager_user: User):
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": "manager@test.com", "password": "TestPassword123!"},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestAudits:
    @pytest.mark.asyncio
    async def test_create_audit(self, client: AsyncClient, auth_headers: dict):
        response = await client.post(
            "/api/v1/audits",
            json={
                "audit_number": "AUD-2024-001",
                "title": "Financial Audit of Ministry of Finance",
                "description": "Annual financial audit",
                "audit_type": "financial",
                "entity_name": "Ministry of Finance",
                "entity_code": "MOF",
                "financial_year": "2024",
                "risk_rating": "high",
            },
            headers=auth_headers,
        )
        assert response.status_code == 201
        data = response.json()
        assert data["audit_number"] == "AUD-2024-001"
        assert data["title"] == "Financial Audit of Ministry of Finance"
        assert data["status"] == "planning"

    @pytest.mark.asyncio
    async def test_create_duplicate_audit_number(self, client: AsyncClient, auth_headers: dict):
        # Create first audit
        await client.post(
            "/api/v1/audits",
            json={
                "audit_number": "AUD-2024-001",
                "title": "First Audit",
                "audit_type": "financial",
            },
            headers=auth_headers,
        )

        # Try to create duplicate
        response = await client.post(
            "/api/v1/audits",
            json={
                "audit_number": "AUD-2024-001",
                "title": "Second Audit",
                "audit_type": "compliance",
            },
            headers=auth_headers,
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_list_audits(self, client: AsyncClient, auth_headers: dict):
        response = await client.get("/api/v1/audits", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "audits" in data
        assert "total" in data
        assert "page" in data

    @pytest.mark.asyncio
    async def test_list_audits_with_filters(self, client: AsyncClient, auth_headers: dict):
        response = await client.get(
            "/api/v1/audits?status=planning&audit_type=financial",
            headers=auth_headers,
        )
        assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_get_audit(self, client: AsyncClient, auth_headers: dict):
        # Create audit first
        create_response = await client.post(
            "/api/v1/audits",
            json={
                "audit_number": "AUD-2024-002",
                "title": "Test Audit for Get",
                "audit_type": "performance",
            },
            headers=auth_headers,
        )
        audit_id = create_response.json()["id"]

        # Get audit
        response = await client.get(f"/api/v1/audits/{audit_id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == audit_id
        assert data["audit_number"] == "AUD-2024-002"

    @pytest.mark.asyncio
    async def test_get_nonexistent_audit(self, client: AsyncClient, auth_headers: dict):
        response = await client.get(f"/api/v1/audits/{uuid4()}", headers=auth_headers)
        assert response.status_code == 404

    @pytest.mark.asyncio
    async def test_update_audit(self, client: AsyncClient, auth_headers: dict):
        create_response = await client.post(
            "/api/v1/audits",
            json={
                "audit_number": "AUD-2024-003",
                "title": "Audit to Update",
                "audit_type": "it",
            },
            headers=auth_headers,
        )
        audit_id = create_response.json()["id"]

        response = await client.patch(
            f"/api/v1/audits/{audit_id}",
            json={
                "title": "Updated Title",
                "status": "fieldwork",
                "risk_rating": "medium",
            },
            headers=auth_headers,
        )
        assert response.status_code == 200
        data = response.json()
        assert data["title"] == "Updated Title"
        assert data["status"] == "fieldwork"
        assert data["risk_rating"] == "medium"

    @pytest.mark.asyncio
    async def test_audit_stats(self, client: AsyncClient, auth_headers: dict):
        response = await client.get("/api/v1/audits/stats", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "total" in data
        assert "by_status" in data
        assert "by_type" in data
        assert "by_risk_rating" in data