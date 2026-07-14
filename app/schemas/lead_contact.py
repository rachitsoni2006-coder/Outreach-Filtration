from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class LeadContactBase(BaseModel):
    company_id: int | None = None
    company_name: str = Field(min_length=1, max_length=255)
    company_domain: str | None = None
    full_name: str = Field(min_length=1, max_length=255)
    first_name: str | None = None
    last_name: str | None = None
    job_title: str = Field(min_length=1, max_length=255)
    role_category: str | None = None
    seniority: str | None = None
    department: str | None = None
    linkedin_url: str | None = None
    work_email: str | None = None
    email_status: str | None = None
    city: str | None = None
    country: str | None = None
    location: str | None = None
    source: str = "Apollo/AmpleLeads"
    source_file: str | None = None
    contact_priority: int = 3
    lead_score: int = 0
    lead_priority: str = "D - Low"
    lead_segment: str = "General"
    recommended_outreach_angle: str | None = None
    batch_number: int | None = None
    outreach_status: str = "Not Contacted"
    notes: str | None = None


class LeadContactCreate(LeadContactBase):
    pass


class LeadContactUpdate(BaseModel):
    company_id: int | None = None
    company_name: str | None = Field(default=None, min_length=1, max_length=255)
    company_domain: str | None = None
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    first_name: str | None = None
    last_name: str | None = None
    job_title: str | None = Field(default=None, min_length=1, max_length=255)
    role_category: str | None = None
    seniority: str | None = None
    department: str | None = None
    linkedin_url: str | None = None
    work_email: str | None = None
    email_status: str | None = None
    city: str | None = None
    country: str | None = None
    location: str | None = None
    source: str | None = None
    source_file: str | None = None
    contact_priority: int | None = None
    lead_score: int | None = None
    lead_priority: str | None = None
    lead_segment: str | None = None
    recommended_outreach_angle: str | None = None
    batch_number: int | None = None
    outreach_status: str | None = None
    notes: str | None = None


class LeadContactRead(LeadContactBase):
    id: int
    imported_at: datetime
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
