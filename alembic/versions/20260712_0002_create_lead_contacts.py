"""create lead contacts

Revision ID: 20260712_0002
Revises: 20260711_0001
Create Date: 2026-07-12 01:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260712_0002"
down_revision: Union[str, None] = "20260711_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "lead_contacts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=True),
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column("company_domain", sa.String(length=255), nullable=True),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("first_name", sa.String(length=100), nullable=True),
        sa.Column("last_name", sa.String(length=100), nullable=True),
        sa.Column("job_title", sa.String(length=255), nullable=False),
        sa.Column("role_category", sa.String(length=100), nullable=True),
        sa.Column("seniority", sa.String(length=100), nullable=True),
        sa.Column("department", sa.String(length=100), nullable=True),
        sa.Column("linkedin_url", sa.String(length=500), nullable=True),
        sa.Column("work_email", sa.String(length=255), nullable=True),
        sa.Column("email_status", sa.String(length=100), nullable=True),
        sa.Column("city", sa.String(length=100), nullable=True),
        sa.Column("country", sa.String(length=100), nullable=True),
        sa.Column("location", sa.String(length=255), nullable=True),
        sa.Column("source", sa.String(length=100), nullable=False),
        sa.Column("source_file", sa.String(length=255), nullable=True),
        sa.Column("contact_priority", sa.Integer(), nullable=False),
        sa.Column("outreach_status", sa.String(length=100), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("imported_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_lead_contacts_city"), "lead_contacts", ["city"], unique=False)
    op.create_index(op.f("ix_lead_contacts_company_domain"), "lead_contacts", ["company_domain"], unique=False)
    op.create_index(op.f("ix_lead_contacts_company_id"), "lead_contacts", ["company_id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_company_name"), "lead_contacts", ["company_name"], unique=False)
    op.create_index(op.f("ix_lead_contacts_contact_priority"), "lead_contacts", ["contact_priority"], unique=False)
    op.create_index(op.f("ix_lead_contacts_country"), "lead_contacts", ["country"], unique=False)
    op.create_index(op.f("ix_lead_contacts_department"), "lead_contacts", ["department"], unique=False)
    op.create_index(op.f("ix_lead_contacts_full_name"), "lead_contacts", ["full_name"], unique=False)
    op.create_index(op.f("ix_lead_contacts_id"), "lead_contacts", ["id"], unique=False)
    op.create_index(op.f("ix_lead_contacts_job_title"), "lead_contacts", ["job_title"], unique=False)
    op.create_index(op.f("ix_lead_contacts_linkedin_url"), "lead_contacts", ["linkedin_url"], unique=False)
    op.create_index(op.f("ix_lead_contacts_outreach_status"), "lead_contacts", ["outreach_status"], unique=False)
    op.create_index(op.f("ix_lead_contacts_role_category"), "lead_contacts", ["role_category"], unique=False)
    op.create_index(op.f("ix_lead_contacts_seniority"), "lead_contacts", ["seniority"], unique=False)
    op.create_index(op.f("ix_lead_contacts_source"), "lead_contacts", ["source"], unique=False)
    op.create_index(op.f("ix_lead_contacts_work_email"), "lead_contacts", ["work_email"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_lead_contacts_work_email"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_source"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_seniority"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_role_category"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_outreach_status"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_linkedin_url"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_job_title"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_id"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_full_name"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_department"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_country"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_contact_priority"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_company_name"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_company_id"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_company_domain"), table_name="lead_contacts")
    op.drop_index(op.f("ix_lead_contacts_city"), table_name="lead_contacts")
    op.drop_table("lead_contacts")
