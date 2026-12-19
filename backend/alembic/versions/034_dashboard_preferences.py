"""Persist dashboard panel visibility per user."""

from alembic import op
import sqlalchemy as sa

revision = "034"
down_revision = "033"
branch_labels = None
depends_on = None

FIELDS = ("accounts", "spending", "income", "recent")


def upgrade():
    for field in FIELDS:
        op.add_column(
            "users",
            sa.Column(f"dashboard_show_{field}", sa.Boolean(), nullable=False, server_default=sa.true()),
        )


def downgrade():
    for field in reversed(FIELDS):
        op.drop_column("users", f"dashboard_show_{field}")
