"""Persist the default transaction page size per user."""

from alembic import op
import sqlalchemy as sa

revision = "035"
down_revision = "034"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "users",
        sa.Column("transactions_page_size", sa.Integer(), nullable=False, server_default="20"),
    )


def downgrade():
    op.drop_column("users", "transactions_page_size")
