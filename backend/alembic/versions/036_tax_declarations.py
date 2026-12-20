"""Add owner-scoped tax declaration draft metadata."""
from alembic import op
import sqlalchemy as sa

revision = "036"
down_revision = "035"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "tax_declarations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("country", sa.String(2), nullable=False),
        sa.Column("tax_year", sa.Integer(), nullable=False),
        sa.Column("form_code", sa.String(20), nullable=False),
        sa.Column("pack_version", sa.String(50), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("status = 'draft'", name="ck_tax_declarations_status"),
    )
    op.create_index("ix_tax_declarations_user_id", "tax_declarations", ["user_id"])


def downgrade():
    op.drop_index("ix_tax_declarations_user_id", table_name="tax_declarations")
    op.drop_table("tax_declarations")
