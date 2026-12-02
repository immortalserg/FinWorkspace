from alembic import op
import sqlalchemy as sa

revision = "033"
down_revision = "032"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("currency_rate_provider", sa.String(24), nullable=False, server_default="exchange-rate-api"))


def downgrade():
    op.drop_column("users", "currency_rate_provider")
