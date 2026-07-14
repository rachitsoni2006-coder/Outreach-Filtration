"""create companies and target contact roles

Revision ID: 20260711_0001
Revises:
Create Date: 2026-07-11 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260711_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "companies",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column("website", sa.String(length=500), nullable=True),
        sa.Column("company_domain", sa.String(length=255), nullable=True),
        sa.Column("linkedin_url", sa.String(length=500), nullable=True),
        sa.Column("careers_url", sa.String(length=500), nullable=True),
        sa.Column("industry", sa.String(length=255), nullable=True),
        sa.Column("company_category", sa.String(length=100), nullable=True),
        sa.Column("company_size", sa.String(length=100), nullable=True),
        sa.Column("employee_count", sa.Integer(), nullable=True),
        sa.Column("headquarters", sa.String(length=255), nullable=True),
        sa.Column("city", sa.String(length=100), nullable=True),
        sa.Column("country", sa.String(length=100), nullable=True),
        sa.Column("remote_friendly", sa.Boolean(), nullable=False),
        sa.Column("hires_in_india", sa.Boolean(), nullable=False),
        sa.Column("internship_available", sa.Boolean(), nullable=False),
        sa.Column("internship_url", sa.String(length=500), nullable=True),
        sa.Column("funding_stage", sa.String(length=100), nullable=True),
        sa.Column("source", sa.String(length=255), nullable=True),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("priority", sa.String(length=50), nullable=False),
        sa.Column("response_probability", sa.String(length=50), nullable=False),
        sa.Column("target_role_category", sa.String(length=100), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("last_checked", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("company_name", "company_domain", name="uq_company_name_domain"),
    )
    op.create_index(op.f("ix_companies_company_category"), "companies", ["company_category"], unique=False)
    op.create_index(op.f("ix_companies_company_domain"), "companies", ["company_domain"], unique=False)
    op.create_index(op.f("ix_companies_company_name"), "companies", ["company_name"], unique=False)
    op.create_index(op.f("ix_companies_company_size"), "companies", ["company_size"], unique=False)
    op.create_index(op.f("ix_companies_country"), "companies", ["country"], unique=False)
    op.create_index(op.f("ix_companies_id"), "companies", ["id"], unique=False)
    op.create_index(op.f("ix_companies_priority"), "companies", ["priority"], unique=False)
    op.create_index(op.f("ix_companies_response_probability"), "companies", ["response_probability"], unique=False)

    op.create_table(
        "target_contact_roles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_id", sa.Integer(), nullable=False),
        sa.Column("role_title", sa.String(length=255), nullable=False),
        sa.Column("role_category", sa.String(length=100), nullable=False),
        sa.Column("contact_priority", sa.Integer(), nullable=False),
        sa.Column("reason_to_contact", sa.Text(), nullable=True),
        sa.Column("suitable_for_company_size", sa.String(length=100), nullable=True),
        sa.Column("search_keywords", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_target_contact_roles_company_id"), "target_contact_roles", ["company_id"], unique=False)
    op.create_index(op.f("ix_target_contact_roles_id"), "target_contact_roles", ["id"], unique=False)
    op.create_index(op.f("ix_target_contact_roles_role_category"), "target_contact_roles", ["role_category"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_target_contact_roles_role_category"), table_name="target_contact_roles")
    op.drop_index(op.f("ix_target_contact_roles_id"), table_name="target_contact_roles")
    op.drop_index(op.f("ix_target_contact_roles_company_id"), table_name="target_contact_roles")
    op.drop_table("target_contact_roles")

    op.drop_index(op.f("ix_companies_response_probability"), table_name="companies")
    op.drop_index(op.f("ix_companies_priority"), table_name="companies")
    op.drop_index(op.f("ix_companies_id"), table_name="companies")
    op.drop_index(op.f("ix_companies_country"), table_name="companies")
    op.drop_index(op.f("ix_companies_company_size"), table_name="companies")
    op.drop_index(op.f("ix_companies_company_name"), table_name="companies")
    op.drop_index(op.f("ix_companies_company_domain"), table_name="companies")
    op.drop_index(op.f("ix_companies_company_category"), table_name="companies")
    op.drop_table("companies")
