from alembic import op
import sqlalchemy as sa

revision = "032"
down_revision = "031"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("currency_refresh_minutes", sa.Integer(), nullable=False, server_default="60"))
    op.add_column("users", sa.Column("currency_show_rate_date", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade():
    op.drop_column("users", "currency_show_rate_date")
    op.drop_column("users", "currency_refresh_minutes")
