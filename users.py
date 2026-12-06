"""Users and Roles Endpoints"""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
import structlog

from app.database import get_db
from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS
from app.core.security import get_current_user, require_permission, require_role
from app.core.exceptions import NotFoundError, ValidationError
from pydantic import BaseModel, EmailStr, Field

logger = structlog.get_logger()

router = APIRouter()


# Pydantic schemas
class RoleBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    description: Optional[str] = None
    permissions: dict = Field(default_factory=dict)


class RoleCreate(RoleBase):
    pass


class RoleUpdate(BaseModel):
    description: Optional[str] = None
    permissions: Optional[dict] = None


class RoleResponse(RoleBase):
    id: UUID
    created_at: str

    class Config:
        from_attributes = True


class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    role_id: Optional[UUID] = None
    role_name: Optional[str] = None
    department: Optional[str] = None
    position: Optional[str] = None
    is_active: bool
    last_login: Optional[str] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=12)
    full_name: str
    role_id: Optional[UUID] = None
    department: Optional[str] = None
    position: Optional[str] = None


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role_id: Optional[UUID] = None
    department: Optional[str] = None
    position: Optional[str] = None
    is_active: Optional[bool] = None


class UserListResponse(BaseModel):
    users: List[UserResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


@router.get("/roles", response_model=List[RoleResponse], summary="List all roles")
async def list_roles(
    current_user: User = Depends(require_permission("users", "read")),
    db: AsyncSession = Depends(get_db),
) -> List[RoleResponse]:
    """List all roles with their permissions"""
    result = await db.execute(select(Role).order_by(Role.name))
    roles = result.scalars().all()
    return [RoleResponse.model_validate(role) for role in roles]


@router.post("/roles", response_model=RoleResponse, status_code=status.HTTP_201_CREATED, summary="Create role")
async def create_role(
    role_data: RoleCreate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> RoleResponse:
    """Create a new role (admin only)"""
    # Check if role name already exists
    result = await db.execute(select(Role).where(Role.name == role_data.name))
    if result.scalar_one_or_none():
        raise ValidationError("Role name already exists")

    role = Role(
        name=role_data.name,
        description=role_data.description,
        permissions=role_data.permissions or DEFAULT_ROLE_PERMISSIONS.get(role_data.name, {}),
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)

    logger.info("Role created", role_id=str(role.id), name=role.name, by=str(current_user.id))
    return RoleResponse.model_validate(role)


@router.get("/roles/{role_id}", response_model=RoleResponse, summary="Get role by ID")
async def get_role(
    role_id: UUID,
    current_user: User = Depends(require_permission("users", "read")),
    db: AsyncSession = Depends(get_db),
) -> RoleResponse:
    """Get role by ID"""
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise NotFoundError("Role", str(role_id))
    return RoleResponse.model_validate(role)


@router.patch("/roles/{role_id}", response_model=RoleResponse, summary="Update role")
async def update_role(
    role_id: UUID,
    role_data: RoleUpdate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> RoleResponse:
    """Update role (admin only)"""
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise NotFoundError("Role", str(role_id))

    if role_data.description is not None:
        role.description = role_data.description
    if role_data.permissions is not None:
        role.permissions = role_data.permissions

    await db.commit()
    await db.refresh(role)

    logger.info("Role updated", role_id=str(role.id), by=str(current_user.id))
    return RoleResponse.model_validate(role)


@router.delete("/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete role")
async def delete_role(
    role_id: UUID,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete role (admin only)"""
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise NotFoundError("Role", str(role_id))

    # Check if role is assigned to users
    user_count_result = await db.execute(select(func.count(User.id)).where(User.role_id == role_id))
    user_count = user_count_result.scalar() or 0
    if user_count > 0:
        raise ValidationError(f"Cannot delete role assigned to {user_count} users")

    await db.delete(role)
    await db.commit()

    logger.info("Role deleted", role_id=str(role_id), by=str(current_user.id))


@router.get("", response_model=UserListResponse, summary="List users")
async def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    role_id: Optional[UUID] = Query(None),
    is_active: Optional[bool] = Query(None),
    current_user: User = Depends(require_permission("users", "read")),
    db: AsyncSession = Depends(get_db),
) -> UserListResponse:
    """List users with pagination and filters"""
    query = select(User).options(selectinload(User.role))

    # Apply filters
    if search:
        query = query.where(
            (User.email.ilike(f"%{search}%")) |
            (User.full_name.ilike(f"%{search}%")) |
            (User.department.ilike(f"%{search}%"))
        )
    if role_id:
        query = query.where(User.role_id == role_id)
    if is_active is not None:
        query = query.where(User.is_active == is_active)

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Apply pagination
    query = query.order_by(User.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    users = result.scalars().all()

    user_responses = []
    for user in users:
        user_responses.append(UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role_id=user.role_id,
            role_name=user.role.name if user.role else None,
            department=user.department,
            position=user.position,
            is_active=user.is_active,
            last_login=user.last_login.isoformat() if user.last_login else None,
            created_at=user.created_at.isoformat(),
            updated_at=user.updated_at.isoformat(),
        ))

    return UserListResponse(
        users=user_responses,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED, summary="Create user")
async def create_user(
    user_data: UserCreate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Create a new user (admin only)"""
    from app.core.security import validate_password_strength, get_password_hash

    # Validate password
    errors = validate_password_strength(user_data.password)
    if errors:
        raise ValidationError("Password does not meet requirements", {"errors": errors})

    # Check email uniqueness
    result = await db.execute(select(User).where(User.email == user_data.email))
    if result.scalar_one_or_none():
        raise ValidationError("Email already registered")

    # Validate role if provided
    if user_data.role_id:
        role_result = await db.execute(select(Role).where(Role.id == user_data.role_id))
        if not role_result.scalar_one_or_none():
            raise NotFoundError("Role", str(user_data.role_id))

    user = User(
        email=user_data.email,
        password_hash=get_password_hash(user_data.password),
        full_name=user_data.full_name,
        role_id=user_data.role_id,
        department=user_data.department,
        position=user_data.position,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    logger.info("User created", user_id=str(user.id), email=user.email, by=str(current_user.id))

    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role_id=user.role_id,
        role_name=user.role.name if user.role else None,
        department=user.department,
        position=user.position,
        is_active=user.is_active,
        last_login=None,
        created_at=user.created_at.isoformat(),
        updated_at=user.updated_at.isoformat(),
    )


@router.get("/{user_id}", response_model=UserResponse, summary="Get user by ID")
async def get_user(
    user_id: UUID,
    current_user: User = Depends(require_permission("users", "read")),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Get user by ID"""
    result = await db.execute(
        select(User).options(selectinload(User.role)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User", str(user_id))

    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role_id=user.role_id,
        role_name=user.role.name if user.role else None,
        department=user.department,
        position=user.position,
        is_active=user.is_active,
        last_login=user.last_login.isoformat() if user.last_login else None,
        created_at=user.created_at.isoformat(),
        updated_at=user.updated_at.isoformat(),
    )


@router.patch("/{user_id}", response_model=UserResponse, summary="Update user")
async def update_user(
    user_id: UUID,
    user_data: UserUpdate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Update user (admin only)"""
    result = await db.execute(
        select(User).options(selectinload(User.role)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User", str(user_id))

    # Prevent self-deactivation
    if user_data.is_active is False and user.id == current_user.id:
        raise ValidationError("Cannot deactivate your own account")

    # Validate role if provided
    if user_data.role_id:
        role_result = await db.execute(select(Role).where(Role.id == user_data.role_id))
        if not role_result.scalar_one_or_none():
            raise NotFoundError("Role", str(user_data.role_id))

    if user_data.full_name is not None:
        user.full_name = user_data.full_name
    if user_data.role_id is not None:
        user.role_id = user_data.role_id
    if user_data.department is not None:
        user.department = user_data.department
    if user_data.position is not None:
        user.position = user_data.position
    if user_data.is_active is not None:
        user.is_active = user_data.is_active

    await db.commit()
    await db.refresh(user)

    logger.info("User updated", user_id=str(user.id), by=str(current_user.id))

    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role_id=user.role_id,
        role_name=user.role.name if user.role else None,
        department=user.department,
        position=user.position,
        is_active=user.is_active,
        last_login=user.last_login.isoformat() if user.last_login else None,
        created_at=user.created_at.isoformat(),
        updated_at=user.updated_at.isoformat(),
    )


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete user")
async def delete_user(
    user_id: UUID,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete user (admin only)"""
    if user_id == current_user.id:
        raise ValidationError("Cannot delete your own account")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User", str(user_id))

    await db.delete(user)
    await db.commit()

    logger.info("User deleted", user_id=str(user_id), by=str(current_user.id))