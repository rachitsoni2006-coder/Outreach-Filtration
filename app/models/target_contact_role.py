from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class TargetContactRole(Base):
    __tablename__ = "target_contact_roles"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    role_title: Mapped[str] = mapped_column(String(255), nullable=False)
    role_category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    contact_priority: Mapped[int] = mapped_column(Integer, nullable=False)
    reason_to_contact: Mapped[str | None] = mapped_column(Text)
    suitable_for_company_size: Mapped[str | None] = mapped_column(String(100))
    search_keywords: Mapped[str | None] = mapped_column(Text)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    company: Mapped["Company"] = relationship(back_populates="target_contact_roles")
