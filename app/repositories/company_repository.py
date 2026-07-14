from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.company import Company
from app.schemas.company import CompanyCreate, CompanyUpdate
from app.scoring.company_score import score_company
from app.utils.domain import normalize_domain


def get_company(db: Session, company_id: int) -> Company | None:
    return db.get(Company, company_id)


def find_duplicate_company(
    db: Session,
    company_name: str,
    company_domain: str | None,
    exclude_company_id: int | None = None,
) -> Company | None:
    query = select(Company).where(func.lower(Company.company_name) == company_name.lower())

    if company_domain:
        query = query.where(Company.company_domain == company_domain)

    if exclude_company_id:
        query = query.where(Company.id != exclude_company_id)

    return db.scalar(query)


def list_companies(
    db: Session,
    category: str | None = None,
    country: str | None = None,
    company_size: str | None = None,
    internship_available: bool | None = None,
    priority: str | None = None,
    response_probability: str | None = None,
    hires_in_india: bool | None = None,
    search: str | None = None,
) -> list[Company]:
    query = select(Company).order_by(Company.score.desc(), Company.company_name.asc())

    if category:
        query = query.where(Company.company_category == category)
    if country:
        query = query.where(Company.country == country)
    if company_size:
        query = query.where(Company.company_size == company_size)
    if internship_available is not None:
        query = query.where(Company.internship_available == internship_available)
    if priority:
        query = query.where(Company.priority == priority)
    if response_probability:
        query = query.where(Company.response_probability == response_probability)
    if hires_in_india is not None:
        query = query.where(Company.hires_in_india == hires_in_india)
    if search:
        query = query.where(Company.company_name.ilike(f"%{search}%"))

    return list(db.scalars(query).all())


def create_company(db: Session, company_data: CompanyCreate) -> Company:
    data = company_data.model_dump()
    data["company_domain"] = normalize_domain(data.get("company_domain") or data.get("website"))

    company = Company(**data)
    score_data = score_company(company)
    company.score = int(score_data["score"])
    company.priority = str(score_data["priority"])
    company.response_probability = str(score_data["response_probability"])

    db.add(company)
    db.commit()
    db.refresh(company)

    return company


def update_company(db: Session, company: Company, company_data: CompanyUpdate) -> Company:
    data = company_data.model_dump(exclude_unset=True)

    if "company_domain" in data or "website" in data:
        data["company_domain"] = normalize_domain(data.get("company_domain") or data.get("website") or company.website)

    for field, value in data.items():
        setattr(company, field, value)

    score_data = score_company(company)
    company.score = int(score_data["score"])
    company.priority = str(score_data["priority"])
    company.response_probability = str(score_data["response_probability"])

    db.commit()
    db.refresh(company)

    return company


def delete_company(db: Session, company: Company) -> None:
    db.delete(company)
    db.commit()


def recalculate_company_score(db: Session, company: Company) -> Company:
    score_data = score_company(company)
    company.score = int(score_data["score"])
    company.priority = str(score_data["priority"])
    company.response_probability = str(score_data["response_probability"])

    db.commit()
    db.refresh(company)

    return company
