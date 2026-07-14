from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class LeadContact(Base):
    __tablename__ = "lead_contacts"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    company_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    company_domain: Mapped[str | None] = mapped_column(String(255), index=True)

    full_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    first_name: Mapped[str | None] = mapped_column(String(100))
    last_name: Mapped[str | None] = mapped_column(String(100))
    job_title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    role_category: Mapped[str | None] = mapped_column(String(100), index=True)
    seniority: Mapped[str | None] = mapped_column(String(100), index=True)
    department: Mapped[str | None] = mapped_column(String(100), index=True)

    linkedin_url: Mapped[str | None] = mapped_column(String(500), index=True)
    work_email: Mapped[str | None] = mapped_column(String(255), index=True)
    email_status: Mapped[str | None] = mapped_column(String(100))

    city: Mapped[str | None] = mapped_column(String(100))
    country: Mapped[str | None] = mapped_column(String(100), index=True)
    location: Mapped[str | None] = mapped_column(String(255))

    source: Mapped[str] = mapped_column(String(100), default="Apollo/AmpleLeads", nullable=False, index=True)
    source_file: Mapped[str | None] = mapped_column(String(255))
    contact_priority: Mapped[int] = mapped_column(Integer, default=3, nullable=False, index=True)
    lead_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False, index=True)
    lead_priority: Mapped[str] = mapped_column(String(100), default="D - Low", nullable=False, index=True)
    lead_segment: Mapped[str] = mapped_column(String(100), default="General", nullable=False, index=True)
    recommended_outreach_angle: Mapped[str | None] = mapped_column(Text)
    batch_number: Mapped[int | None] = mapped_column(Integer, index=True)
    outreach_status: Mapped[str] = mapped_column(String(100), default="Not Contacted", nullable=False, index=True)
    notes: Mapped[str | None] = mapped_column(Text)

    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    company = relationship("Company", back_populates="lead_contacts")
