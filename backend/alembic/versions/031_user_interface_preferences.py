"""Store user interface preferences.

Revision ID: 031
Revises: 030
"""
from alembic import op
import sqlalchemy as sa

revision = "031"
down_revision = "030"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("interface_language", sa.String(2), nullable=True))
    op.add_column("users", sa.Column("interface_theme", sa.String(6), nullable=True))


def downgrade():
    op.drop_column("users", "interface_theme")
    op.drop_column("users", "interface_language")
