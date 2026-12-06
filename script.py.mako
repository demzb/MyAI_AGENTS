"""Migration script template"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic
revision: str = ${repr(up_revision)}
down_revision: str = ${repr(down_revision)}
branch_labels: str = ${repr(branch_labels)}
depends_on: str = ${repr(depends_on)}


def upgrade() -> None:
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    ${downgrades if downgrades else "pass"}