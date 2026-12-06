"""Authentication Tests"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS
from app.core.security import get_password_hash


@pytest.fixture
async def admin_role(db: AsyncSession):
    role = Role(
        name=UserRole.ADMIN.value,
        description="Administrator",
        permissions=DEFAULT_ROLE_PERMISSIONS[UserRole.ADMIN],
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return role


@pytest.fixture
async def admin_user(db: AsyncSession, admin_role: Role):
    user = User(
        email="admin@test.com",
        password_hash=get_password_hash("TestPassword123!"),
        full_name="Test Admin",
        role_id=admin_role.id,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@pytest.fixture
async def auth_headers(client: AsyncClient, admin_user: User):
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": "admin@test.com", "password": "TestPassword123!"},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class TestAuth:
    @pytest.mark.asyncio
    async def test_login_success(self, client: AsyncClient, admin_user: User):
        response = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@test.com", "password": "TestPassword123!"},
        )
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["email"] == "admin@test.com"

    @pytest.mark.asyncio
    async def test_login_invalid_password(self, client: AsyncClient, admin_user: User):
        response = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@test.com", "password": "WrongPassword123!"},
        )
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_login_nonexistent_user(self, client: AsyncClient):
        response = await client.post(
            "/api/v1/auth/login",
            data={"username": "nonexistent@test.com", "password": "TestPassword123!"},
        )
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_get_current_user(self, client: AsyncClient, auth_headers: dict):
        response = await client.get("/api/v1/auth/me", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["email"] == "admin@test.com"
        assert data["full_name"] == "Test Admin"

    @pytest.mark.asyncio
    async def test_refresh_token(self, client: AsyncClient, admin_user: User):
        response = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@test.com", "password": "TestPassword123!"},
        )
        assert response.status_code == 200
        # Refresh token is in cookie, test would need cookie handling
        # This is a placeholder for the refresh test

    @pytest.mark.asyncio
    async def test_change_password(self, client: AsyncClient, auth_headers: dict):
        response = await client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": "TestPassword123!",
                "new_password": "NewPassword456!@#",
            },
            headers=auth_headers,
        )
        assert response.status_code == 200

        # Verify new password works
        response = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@test.com", "password": "NewPassword456!@#"},
        )
        assert response.status_code == 200