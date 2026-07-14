from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.exports.company_csv_exporter import export_companies_to_csv
from app.imports.company_csv_importer import import_companies_from_csv
from app.repositories.company_repository import (
    create_company,
    delete_company,
    find_duplicate_company,
    get_company,
    list_companies,
    recalculate_company_score,
    update_company,
)
from app.schemas.company import CompanyCreate, CompanyRead, CompanyScoreRead, CompanyUpdate
from app.services.contact_role_recommender import recommend_contact_roles
from app.utils.domain import normalize_domain


router = APIRouter(prefix="/companies", tags=["Companies"])


@router.post("/", response_model=CompanyRead, status_code=status.HTTP_201_CREATED)
def add_company(company_data: CompanyCreate, db: Session = Depends(get_db)) -> CompanyRead:
    normalized_domain = normalize_domain(company_data.company_domain or company_data.website)
    duplicate = find_duplicate_company(db, company_data.company_name, normalized_domain)

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A company with this name and domain already exists.",
        )

    return create_company(db, company_data)


@router.get("/", response_model=list[CompanyRead])
def get_companies(
    category: Optional[str] = Query(default=None),
    country: Optional[str] = Query(default=None),
    company_size: Optional[str] = Query(default=None),
    internship_available: Optional[bool] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    response_probability: Optional[str] = Query(default=None),
    hires_in_india: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[CompanyRead]:
    return list_companies(
        db=db,
        category=category,
        country=country,
        company_size=company_size,
        internship_available=internship_available,
        priority=priority,
        response_probability=response_probability,
        hires_in_india=hires_in_india,
        search=search,
    )


@router.post("/import/csv")
async def import_companies_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, int | list[str]]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a CSV file.",
        )

    content = await file.read()
    return import_companies_from_csv(db, content)


@router.get("/export/csv")
def export_companies_csv(db: Session = Depends(get_db)) -> Response:
    companies = list_companies(db)
    csv_content = export_companies_to_csv(companies)

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=companies.csv"},
    )


@router.get("/{company_id}", response_model=CompanyRead)
def view_company(company_id: int, db: Session = Depends(get_db)) -> CompanyRead:
    company = get_company(db, company_id)

    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

    return company


@router.put("/{company_id}", response_model=CompanyRead)
def edit_company(
    company_id: int,
    company_data: CompanyUpdate,
    db: Session = Depends(get_db),
) -> CompanyRead:
    company = get_company(db, company_id)

    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

    update_data = company_data.model_dump(exclude_unset=True)
    next_company_name = update_data.get("company_name", company.company_name)

    if "company_domain" in update_data or "website" in update_data:
        next_domain = normalize_domain(
            update_data.get("company_domain") or update_data.get("website") or company.website
        )
    else:
        next_domain = company.company_domain

    duplicate = find_duplicate_company(
        db,
        next_company_name,
        next_domain,
        exclude_company_id=company_id,
    )

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another company with this name and domain already exists.",
        )

    return update_company(db, company, company_data)


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_company(company_id: int, db: Session = Depends(get_db)) -> None:
    company = get_company(db, company_id)

    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

    delete_company(db, company)


@router.get("/{company_id}/recommended-contact-roles")
def get_recommended_contact_roles(
    company_id: int,
    db: Session = Depends(get_db),
) -> list[dict[str, str | int]]:
    company = get_company(db, company_id)

    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

    return recommend_contact_roles(company)


@router.post("/{company_id}/recalculate-score", response_model=CompanyScoreRead)
def recalculate_score(company_id: int, db: Session = Depends(get_db)) -> CompanyScoreRead:
    company = get_company(db, company_id)

    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")

    updated_company = recalculate_company_score(db, company)

    return CompanyScoreRead(
        company_id=updated_company.id,
        company_name=updated_company.company_name,
        score=updated_company.score,
        priority=updated_company.priority,
        response_probability=updated_company.response_probability,
    )
