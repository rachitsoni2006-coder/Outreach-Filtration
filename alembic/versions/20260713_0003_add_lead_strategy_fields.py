"""add lead strategy fields

Revision ID: 20260713_0003
Revises: 20260712_0002
Create Date: 2026-07-13 23:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260713_0003"
down_revision: Union[str, None] = "20260712_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("lead_contacts", sa.Column("lead_score", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("lead_contacts", sa.Column("lead_priority", sa.String(length=100), nullable=False, server_default="D - Low"))
    op.add_column("lead_contacts", sa.Column("lead_segment", sa.String(length=100), nullable=False, server_default="General"))
    op.add_column("lead_contacts", sa.Column("recommended_outreach_angle", sa.Text(), nullable=True))
    op.add_column("lead_contacts", sa.Column("batch_number", sa.Integer(), nullable=True))
    op.create_index(op.f("ix_lead_contacts_batch_number"), "lead_contacts", ["batch_number"], unique=False)
    op.create_index(op.f("ix_lead_contacts_lead_priority"), "lead_contacts", ["lead_priority"], unique=False)
    op.create_index(op.f("ix_lead_contacts_lead_score"), "lead_contacts", ["lead_score"], unique=False)
    op.create_index(op.f("ix_lead_contacts_lead_segment"), "lead_contacts", ["lead_segment"], unique=False)
    op.alter_column("lead_contacts", "lead_score", server_default=None)
    op.alter_column("lead_contacts", "lead_priority", server_default=None)
    op.alter_column("lead_contacts", "lead_segment", server_default=None)


def downgrade() -> None:
    op.drop_index(op.f("ix_lead_contacts_lead_segment"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_lead_score"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_lead_priority"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_batch_number"), table_name="lead_contacts")
    op.drop_column("lead_contacts", "batch_number")
    op.drop_column("lead_contacts", "recommended_outreach_angle")
    op.drop_column("lead_contacts", "lead_segment")
    op.drop_column("lead_contacts", "lead_priority")
    op.drop_column("lead_contacts", "lead_score")
