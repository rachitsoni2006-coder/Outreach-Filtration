from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Company(Base):
    __tablename__ = "companies"

    __table_args__ = (
        UniqueConstraint("company_name", "company_domain", name="uq_company_name_domain"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    company_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    website: Mapped[str | None] = mapped_column(String(500))
    company_domain: Mapped[str | None] = mapped_column(String(255), index=True)
    linkedin_url: Mapped[str | None] = mapped_column(String(500))
    careers_url: Mapped[str | None] = mapped_column(String(500))

    industry: Mapped[str | None] = mapped_column(String(255))
    company_category: Mapped[str | None] = mapped_column(String(100), index=True)
    company_size: Mapped[str | None] = mapped_column(String(100), index=True)
    employee_count: Mapped[int | None] = mapped_column(Integer)

    headquarters: Mapped[str | None] = mapped_column(String(255))
    city: Mapped[str | None] = mapped_column(String(100))
    country: Mapped[str | None] = mapped_column(String(100), index=True)

    remote_friendly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    hires_in_india: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    internship_available: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    internship_url: Mapped[str | None] = mapped_column(String(500))

    funding_stage: Mapped[str | None] = mapped_column(String(100))
    source: Mapped[str | None] = mapped_column(String(255))

    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    priority: Mapped[str] = mapped_column(String(50), default="Low", nullable=False, index=True)
    response_probability: Mapped[str] = mapped_column(String(50), default="Low", nullable=False, index=True)

    target_role_category: Mapped[str | None] = mapped_column(String(100))
    notes: Mapped[str | None] = mapped_column(Text)

    last_checked: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    target_contact_roles: Mapped[list["TargetContactRole"]] = relationship(
        back_populates="company",
        cascade="all, delete-orphan",
    )
    lead_contacts: Mapped[list["LeadContact"]] = relationship(
        back_populates="company",
        passive_deletes=True,
    )
