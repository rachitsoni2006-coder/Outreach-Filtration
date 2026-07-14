from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.target_contact_role import TargetContactRoleRead


class CompanyBase(BaseModel):
    website: str | None = None
    company_domain: str | None = None
    linkedin_url: str | None = None
    careers_url: str | None = None
    industry: str | None = None
    company_category: str | None = None
    company_size: str | None = None
    employee_count: int | None = None
    headquarters: str | None = None
    city: str | None = None
    country: str | None = None
    remote_friendly: bool = False
    hires_in_india: bool = False
    internship_available: bool = False
    internship_url: str | None = None
    funding_stage: str | None = None
    source: str | None = None
    priority: str = "Low"
    response_probability: str = "Low"
    target_role_category: str | None = None
    notes: str | None = None
    last_checked: date | None = None


class CompanyCreate(CompanyBase):
    company_name: str = Field(min_length=1, max_length=255)


class CompanyUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=255)
    website: str | None = None
    company_domain: str | None = None
    linkedin_url: str | None = None
    careers_url: str | None = None
    industry: str | None = None
    company_category: str | None = None
    company_size: str | None = None
    employee_count: int | None = None
    headquarters: str | None = None
    city: str | None = None
    country: str | None = None
    remote_friendly: bool | None = None
    hires_in_india: bool | None = None
    internship_available: bool | None = None
    internship_url: str | None = None
    funding_stage: str | None = None
    source: str | None = None
    priority: str | None = None
    response_probability: str | None = None
    target_role_category: str | None = None
    notes: str | None = None
    last_checked: date | None = None


class CompanyRead(CompanyBase):
    id: int
    company_name: str
    score: int
    created_at: datetime
    updated_at: datetime
    target_contact_roles: list[TargetContactRoleRead] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class CompanyScoreRead(BaseModel):
    company_id: int
    company_name: str
    score: int
    priority: str
    response_probability: str
