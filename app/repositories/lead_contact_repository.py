from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.models.company import Company
from app.models.lead_contact import LeadContact
from app.scoring.lead_score import score_lead_contact
from app.schemas.lead_contact import LeadContactCreate, LeadContactUpdate
from app.services.contact_role_recommender import get_role_category
from app.utils.domain import normalize_domain


def get_lead_contact(db: Session, lead_id: int) -> LeadContact | None:
    return db.get(LeadContact, lead_id)


def find_company_for_lead(
    db: Session,
    company_name: str | None,
    company_domain: str | None,
) -> Company | None:
    normalized_domain = normalize_domain(company_domain)

    if normalized_domain:
        company = db.scalar(select(Company).where(Company.company_domain == normalized_domain))
        if company:
            return company

    if company_name:
        return db.scalar(select(Company).where(func.lower(Company.company_name) == company_name.lower()))

    return None


def find_duplicate_lead_contact(
    db: Session,
    lead_data: LeadContactCreate,
    exclude_lead_id: int | None = None,
) -> LeadContact | None:
    conditions = []

    if lead_data.linkedin_url:
        conditions.append(func.lower(LeadContact.linkedin_url) == lead_data.linkedin_url.lower())

    if lead_data.work_email:
        conditions.append(
            and_(
                func.lower(LeadContact.work_email) == lead_data.work_email.lower(),
                func.lower(LeadContact.full_name) == lead_data.full_name.lower(),
            )
        )

    conditions.append(
        and_(
            func.lower(LeadContact.company_name) == lead_data.company_name.lower(),
            func.lower(LeadContact.full_name) == lead_data.full_name.lower(),
            func.lower(LeadContact.job_title) == lead_data.job_title.lower(),
        )
    )

    query = select(LeadContact).where(or_(*conditions))

    if exclude_lead_id:
        query = query.where(LeadContact.id != exclude_lead_id)

    return db.scalar(query)


def list_lead_contacts(
    db: Session,
    company_id: int | None = None,
    company_name: str | None = None,
    role_category: str | None = None,
    lead_priority: str | None = None,
    lead_segment: str | None = None,
    batch_number: int | None = None,
    seniority: str | None = None,
    department: str | None = None,
    country: str | None = None,
    outreach_status: str | None = None,
    source: str | None = None,
    has_email: bool | None = None,
    has_linkedin: bool | None = None,
    matched_company: bool | None = None,
    search: str | None = None,
) -> list[LeadContact]:
    query = select(LeadContact).order_by(
        LeadContact.batch_number.asc().nullslast(),
        LeadContact.lead_score.desc(),
        LeadContact.contact_priority.asc(),
        LeadContact.company_name.asc(),
    )

    if company_id is not None:
        query = query.where(LeadContact.company_id == company_id)
    if company_name:
        query = query.where(LeadContact.company_name.ilike(f"%{company_name}%"))
    if role_category:
        query = query.where(LeadContact.role_category == role_category)
    if lead_priority:
        query = query.where(LeadContact.lead_priority == lead_priority)
    if lead_segment:
        query = query.where(LeadContact.lead_segment == lead_segment)
    if batch_number is not None:
        query = query.where(LeadContact.batch_number == batch_number)
    if seniority:
        query = query.where(LeadContact.seniority == seniority)
    if department:
        query = query.where(LeadContact.department == department)
    if country:
        query = query.where(LeadContact.country == country)
    if outreach_status:
        query = query.where(LeadContact.outreach_status == outreach_status)
    if source:
        query = query.where(LeadContact.source == source)
    if has_email is True:
        query = query.where(LeadContact.work_email.is_not(None))
    elif has_email is False:
        query = query.where(LeadContact.work_email.is_(None))
    if has_linkedin is True:
        query = query.where(LeadContact.linkedin_url.is_not(None))
    elif has_linkedin is False:
        query = query.where(LeadContact.linkedin_url.is_(None))
    if matched_company is True:
        query = query.where(LeadContact.company_id.is_not(None))
    elif matched_company is False:
        query = query.where(LeadContact.company_id.is_(None))
    if search:
        query = query.where(
            or_(
                LeadContact.full_name.ilike(f"%{search}%"),
                LeadContact.job_title.ilike(f"%{search}%"),
                LeadContact.company_name.ilike(f"%{search}%"),
            )
        )

    return list(db.scalars(query).all())


def apply_lead_strategy(lead: LeadContact, company: Company | None = None) -> LeadContact:
    strategy = score_lead_contact(lead, company=company)
    lead.lead_score = int(strategy["lead_score"])
    lead.lead_priority = str(strategy["lead_priority"])
    lead.lead_segment = str(strategy["lead_segment"])
    lead.recommended_outreach_angle = str(strategy["recommended_outreach_angle"])
    lead.batch_number = int(strategy["batch_number"])

    return lead


def create_lead_contact(db: Session, lead_data: LeadContactCreate) -> LeadContact:
    data = lead_data.model_dump()
    data["company_domain"] = normalize_domain(data.get("company_domain"))

    if not data.get("role_category"):
        data["role_category"] = get_role_category(data["job_title"])

    company = find_company_for_lead(db, data.get("company_name"), data.get("company_domain"))
    if company:
        data["company_id"] = company.id
        data["company_domain"] = company.company_domain or data.get("company_domain")

    lead = LeadContact(**data)
    apply_lead_strategy(lead, company=company)

    db.add(lead)
    db.commit()
    db.refresh(lead)

    return lead


def update_lead_contact(db: Session, lead: LeadContact, lead_data: LeadContactUpdate) -> LeadContact:
    data = lead_data.model_dump(exclude_unset=True)

    if "company_domain" in data:
        data["company_domain"] = normalize_domain(data.get("company_domain"))

    next_company_name = data.get("company_name", lead.company_name)
    next_company_domain = data.get("company_domain", lead.company_domain)
    company = find_company_for_lead(db, next_company_name, next_company_domain)
    if company:
        data["company_id"] = company.id
        data["company_domain"] = company.company_domain or data.get("company_domain")

    if data.get("job_title") and not data.get("role_category"):
        data["role_category"] = get_role_category(data["job_title"])

    for field, value in data.items():
        setattr(lead, field, value)

    strategy_company = company or (db.get(Company, lead.company_id) if lead.company_id else None)
    apply_lead_strategy(lead, company=strategy_company)

    db.commit()
    db.refresh(lead)

    return lead


def delete_lead_contact(db: Session, lead: LeadContact) -> None:
    db.delete(lead)
    db.commit()


def recalculate_lead_strategies(db: Session) -> dict[str, int]:
    leads = list(db.scalars(select(LeadContact)).all())

    for lead in leads:
        company = db.get(Company, lead.company_id) if lead.company_id else None
        apply_lead_strategy(lead, company=company)

    db.commit()

    return {"updated": len(leads)}


def get_lead_strategy_summary(db: Session) -> dict[str, object]:
    leads = list(db.scalars(select(LeadContact)).all())

    summary: dict[str, object] = {
        "total_leads": len(leads),
        "matched_to_companies": sum(1 for lead in leads if lead.company_id is not None),
        "with_email": sum(1 for lead in leads if lead.work_email),
        "with_linkedin": sum(1 for lead in leads if lead.linkedin_url),
        "not_contacted": sum(1 for lead in leads if lead.outreach_status == "Not Contacted"),
        "by_priority": {},
        "by_segment": {},
        "by_batch": {},
    }

    for lead in leads:
        by_priority = summary["by_priority"]
        by_segment = summary["by_segment"]
        by_batch = summary["by_batch"]

        assert isinstance(by_priority, dict)
        assert isinstance(by_segment, dict)
        assert isinstance(by_batch, dict)

        by_priority[lead.lead_priority] = by_priority.get(lead.lead_priority, 0) + 1
        by_segment[lead.lead_segment] = by_segment.get(lead.lead_segment, 0) + 1
        batch_key = str(lead.batch_number or "unbatched")
        by_batch[batch_key] = by_batch.get(batch_key, 0) + 1

    return summary
