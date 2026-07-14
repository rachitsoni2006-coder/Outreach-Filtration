from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TargetContactRoleBase(BaseModel):
    role_title: str
    role_category: str
    contact_priority: int
    reason_to_contact: str | None = None
    suitable_for_company_size: str | None = None
    search_keywords: str | None = None


class TargetContactRoleCreate(TargetContactRoleBase):
    company_id: int


class TargetContactRoleRead(TargetContactRoleBase):
    id: int
    company_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
