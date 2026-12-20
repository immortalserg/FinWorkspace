"""Add optional per-declaration household profile data."""
from alembic import op
import sqlalchemy as sa

revision = "037"
down_revision = "036"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tax_declarations", sa.Column("household_profile", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("tax_declarations", "household_profile")
