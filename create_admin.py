#!/usr/bin/env python
"""Script to create initial admin user"""
import asyncio
import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import AsyncSessionLocal, init_db
from app.models.user import User, Role, UserRole, DEFAULT_ROLE_PERMISSIONS
from app.core.security import get_password_hash
from sqlalchemy import select
import structlog

logger = structlog.get_logger()


async def create_admin():
    """Create initial admin user and roles"""
    await init_db()

    async with AsyncSessionLocal() as db:
        # Create default roles
        roles_to_create = [
            (UserRole.ADMIN, "System administrator with full access"),
            (UserRole.AUDIT_MANAGER, "Audit manager overseeing engagements"),
            (UserRole.SENIOR_AUDITOR, "Senior auditor leading fieldwork"),
            (UserRole.AUDITOR, "Auditor performing fieldwork"),
            (UserRole.VIEWER, "Read-only access to audits and findings"),
        ]

        for role_enum, description in roles_to_create:
            result = await db.execute(select(Role).where(Role.name == role_enum.value))
            if not result.scalar_one_or_none():
                role = Role(
                    name=role_enum.value,
                    description=description,
                    permissions=DEFAULT_ROLE_PERMISSIONS.get(role_enum, {}),
                )
                db.add(role)
                logger.info("Created role", role=role_enum.value)

        await db.commit()

        # Create admin user
        admin_email = os.getenv("ADMIN_EMAIL", "admin@audit.gov.gm")
        admin_password = os.getenv("ADMIN_PASSWORD", "ChangeMe123!@#")
        admin_name = os.getenv("ADMIN_NAME", "System Administrator")

        result = await db.execute(select(User).where(User.email == admin_email))
        if not result.scalar_one_or_none():
            admin_role_result = await db.execute(select(Role).where(Role.name == UserRole.ADMIN.value))
            admin_role = admin_role_result.scalar_one_or_none()

            admin = User(
                email=admin_email,
                password_hash=get_password_hash(admin_password),
                full_name=admin_name,
                role_id=admin_role.id if admin_role else None,
                department="Internal Audit",
                position="Chief Audit Executive",
                is_active=True,
            )
            db.add(admin)
            await db.commit()
            logger.info("Created admin user", email=admin_email)
            print(f"Admin user created: {admin_email}")
            print(f"Default password: {admin_password}")
            print("IMPORTANT: Change the password on first login!")
        else:
            logger.info("Admin user already exists", email=admin_email)
            print(f"Admin user already exists: {admin_email}")


if __name__ == "__main__":
    asyncio.run(create_admin())