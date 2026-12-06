"""Authentication Endpoints"""
from datetime import timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import structlog

from app.config import settings
from app.database import get_db
from app.models.user import User
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    validate_password_strength,
    get_current_user,
    oauth2_scheme,
)
from app.core.exceptions import AuthenticationError, ValidationError
from app.core.middleware import AuditLogMiddleware

logger = structlog.get_logger()

router = APIRouter()


@router.post("/login", response_model=dict, summary="User login")
async def login(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Authenticate user and return access/refresh tokens"""
    # Find user by email
    result = await db.execute(select(User).where(User.email == form_data.username))
    user = result.scalar_one_or_none()

    if not user or not verify_password(form_data.password, user.password_hash):
        logger.warning("Failed login attempt", email=form_data.username)
        raise AuthenticationError("Incorrect email or password")

    if not user.is_active:
        raise AuthenticationError("Account is disabled")

    # Update last login
    from datetime import datetime
    user.last_login = datetime.utcnow()
    await db.commit()

    # Create tokens
    access_token = create_access_token(
        data={"sub": str(user.id), "email": user.email, "role": user.role.name if user.role else None}
    )
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    # Set refresh token as httpOnly cookie
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.ENVIRONMENT == "production",
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
    )

    logger.info("User logged in", user_id=str(user.id), email=user.email)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role.name if user.role else None,
            "department": user.department,
            "position": user.position,
        },
    }


@router.post("/refresh", response_model=dict, summary="Refresh access token")
async def refresh_token(
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Refresh access token using refresh token from cookie"""
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        raise AuthenticationError("Refresh token not found")

    try:
        payload = decode_token(refresh_token)
        if payload.get("type") != "refresh":
            raise AuthenticationError("Invalid token type")

        user_id = payload.get("sub")
        if not user_id:
            raise AuthenticationError("Invalid token")

        # Verify user exists and is active
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()

        if not user or not user.is_active:
            raise AuthenticationError("User not found or disabled")

        # Create new tokens
        access_token = create_access_token(
            data={"sub": str(user.id), "email": user.email, "role": user.role.name if user.role else None}
        )
        new_refresh_token = create_refresh_token(data={"sub": str(user.id)})

        # Update refresh token cookie
        response.set_cookie(
            key="refresh_token",
            value=new_refresh_token,
            httponly=True,
            secure=settings.ENVIRONMENT == "production",
            samesite="lax",
            max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        )

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        }

    except Exception as e:
        logger.warning("Token refresh failed", error=str(e))
        raise AuthenticationError("Invalid or expired refresh token")


@router.post("/logout", response_model=dict, summary="User logout")
async def logout(response: Response) -> dict:
    """Logout user and clear refresh token cookie"""
    response.delete_cookie(key="refresh_token", httponly=True, secure=settings.ENVIRONMENT == "production", samesite="lax")
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=dict, summary="Get current user profile")
async def get_current_user_profile(
    current_user: User = Depends(get_current_user),
) -> dict:
    """Get current authenticated user's profile"""
    return {
        "id": str(current_user.id),
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role.name if current_user.role else None,
        "role_permissions": current_user.role.permissions if current_user.role else {},
        "department": current_user.department,
        "position": current_user.position,
        "is_active": current_user.is_active,
        "last_login": current_user.last_login.isoformat() if current_user.last_login else None,
        "created_at": current_user.created_at.isoformat(),
    }


@router.post("/change-password", response_model=dict, summary="Change password")
async def change_password(
    current_password: str,
    new_password: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Change current user's password"""
    # Verify current password
    if not verify_password(current_password, current_user.password_hash):
        raise ValidationError("Current password is incorrect")

    # Validate new password
    errors = validate_password_strength(new_password)
    if errors:
        raise ValidationError("New password does not meet requirements", {"errors": errors})

    # Check if new password is different
    if verify_password(new_password, current_user.password_hash):
        raise ValidationError("New password must be different from current password")

    # Update password
    current_user.password_hash = get_password_hash(new_password)
    await db.commit()

    logger.info("Password changed", user_id=str(current_user.id))

    return {"message": "Password changed successfully"}


@router.post("/register", response_model=dict, summary="Register new user (admin only)")
async def register_user(
    email: str,
    password: str,
    full_name: str,
    role_id: Optional[str] = None,
    department: Optional[str] = None,
    position: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Register a new user (requires admin role)"""
    # Check permission - only admins can register users
    from app.core.security import require_role
    from app.models.user import UserRole
    # We'll check manually since we don't want to create circular dependency
    if not current_user.role or current_user.role.name != UserRole.ADMIN.value:
        raise HTTPException(status_code=403, detail="Only administrators can register users")

    # Validate email uniqueness
    result = await db.execute(select(User).where(User.email == email))
    if result.scalar_one_or_none():
        raise ValidationError("Email already registered")

    # Validate password
    errors = validate_password_strength(password)
    if errors:
        raise ValidationError("Password does not meet requirements", {"errors": errors})

    # Create user
    new_user = User(
        email=email,
        password_hash=get_password_hash(password),
        full_name=full_name,
        role_id=role_id,
        department=department,
        position=position,
        is_active=True,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    logger.info("User registered", user_id=str(new_user.id), email=new_user.email, by=str(current_user.id))

    return {
        "id": str(new_user.id),
        "email": new_user.email,
        "full_name": new_user.full_name,
        "role_id": str(new_user.role_id) if new_user.role_id else None,
        "message": "User registered successfully",
    }