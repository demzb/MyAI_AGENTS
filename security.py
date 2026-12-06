"""Security Utilities - Password Hashing, JWT, Permissions"""
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from uuid import UUID
import secrets

from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import structlog

from app.config import settings
from app.database import get_db
from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS

logger = structlog.get_logger()

# Password hashing
pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")

# JWT
oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/login")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a hash"""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password"""
    return pwd_context.hash(password)


def validate_password_strength(password: str) -> List[str]:
    """Validate password meets requirements, return list of errors"""
    errors = []
    if len(password) < settings.PASSWORD_MIN_LENGTH:
        errors.append(f"Password must be at least {settings.PASSWORD_MIN_LENGTH} characters")
    if settings.PASSWORD_REQUIRE_UPPERCASE and not any(c.isupper() for c in password):
        errors.append("Password must contain at least one uppercase letter")
    if settings.PASSWORD_REQUIRE_LOWERCASE and not any(c.islower() for c in password):
        errors.append("Password must contain at least one lowercase letter")
    if settings.PASSWORD_REQUIRE_NUMBERS and not any(c.isdigit() for c in password):
        errors.append("Password must contain at least one number")
    if settings.PASSWORD_REQUIRE_SPECIAL and not any(c in "!@#$%^&*()_+-=[]{}|;:,.<>?" for c in password):
        errors.append("Password must contain at least one special character")
    return errors


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create JWT refresh token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> dict:
    """Decode and validate JWT token"""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload
    except JWTError as e:
        logger.warning("JWT decode error", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Get current authenticated user from token"""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_token(token)
    if payload.get("type") != "access":
        raise credentials_exception

    user_id: str = payload.get("sub")
    if user_id is None:
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == UUID(user_id)))
    user = result.scalar_one_or_none()

    if user is None:
        raise credentials_exception

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled",
        )

    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Get current active user (alias for clarity)"""
    return current_user


def require_permission(resource: str, action: str):
    """Dependency factory for permission checking"""
    async def permission_checker(current_user: User = Depends(get_current_active_user)) -> User:
        # Load user's role with permissions
        if not current_user.role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User has no assigned role",
            )

        permissions = current_user.role.permissions
        resource_perms = permissions.get(resource, [])

        if action not in resource_perms and "manage_all" not in resource_perms:
            # Check for "manage_assigned" or "update_own" patterns
            if action == "update" and "update_own" in resource_perms:
                # This would need additional context to verify ownership
                pass
            elif action == "read" and "read" in resource_perms:
                pass
            else:
                logger.warning(
                    "Permission denied",
                    user_id=str(current_user.id),
                    resource=resource,
                    action=action,
                    user_permissions=resource_perms,
                )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Insufficient permissions: {resource}.{action}",
                )

        return current_user

    return permission_checker


def require_role(*allowed_roles: UserRole):
    """Dependency factory for role checking"""
    async def role_checker(current_user: User = Depends(get_current_active_user)) -> User:
        if not current_user.role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User has no assigned role",
            )

        if current_user.role.name not in [r.value for r in allowed_roles]:
            logger.warning(
                "Role access denied",
                user_id=str(current_user.id),
                user_role=current_user.role.name,
                required_roles=[r.value for r in allowed_roles],
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Required role: {', '.join(r.value for r in allowed_roles)}",
            )

        return current_user

    return role_checker


class PermissionChecker:
    """Permission checker for use in services"""

    def __init__(self, user: User):
        self.user = user
        self.permissions = user.role.permissions if user.role else {}

    def can(self, resource: str, action: str, resource_owner_id: Optional[UUID] = None) -> bool:
        """Check if user can perform action on resource"""
        if not self.permissions:
            return False

        resource_perms = self.permissions.get(resource, [])

        # Admin has all permissions
        if "manage_all" in resource_perms:
            return True

        # Direct permission
        if action in resource_perms:
            return True

        # Own resource permissions
        if resource_owner_id and self.user.id == resource_owner_id:
            if f"{action}_own" in resource_perms:
                return True

        # Assigned resource permissions (for managers)
        if f"manage_assigned" in resource_perms:
            # This would need additional context to verify assignment
            return True

        return False

    def get_allowed_actions(self, resource: str) -> List[str]:
        """Get list of allowed actions for a resource"""
        return self.permissions.get(resource, [])


def generate_secure_token(length: int = 32) -> str:
    """Generate a secure random token"""
    return secrets.token_urlsafe(length)


def hash_token(token: str) -> str:
    """Hash a token for storage"""
    return get_password_hash(token)


def verify_token_hash(token: str, hashed_token: str) -> bool:
    """Verify a token against its hash"""
    return verify_password(token, hashed_token)