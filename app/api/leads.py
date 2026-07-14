from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.exports.lead_contact_csv_exporter import export_lead_contacts_to_csv
from app.imports.lead_contact_csv_importer import import_lead_contacts_from_csv
from app.repositories.lead_contact_repository import (
    create_lead_contact,
    delete_lead_contact,
    find_duplicate_lead_contact,
    get_lead_strategy_summary,
    get_lead_contact,
    list_lead_contacts,
    recalculate_lead_strategies,
    update_lead_contact,
)
from app.schemas.lead_contact import LeadContactCreate, LeadContactRead, LeadContactUpdate


router = APIRouter(prefix="/leads", tags=["Leads"])


@router.post("/", response_model=LeadContactRead, status_code=status.HTTP_201_CREATED)
def add_lead_contact(lead_data: LeadContactCreate, db: Session = Depends(get_db)) -> LeadContactRead:
    duplicate = find_duplicate_lead_contact(db, lead_data)

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A lead with this LinkedIn URL, work email, or company/name/title already exists.",
        )

    return create_lead_contact(db, lead_data)


@router.get("/", response_model=list[LeadContactRead])
def get_lead_contacts(
    company_id: Optional[int] = Query(default=None),
    company_name: Optional[str] = Query(default=None),
    role_category: Optional[str] = Query(default=None),
    lead_priority: Optional[str] = Query(default=None),
    lead_segment: Optional[str] = Query(default=None),
    batch_number: Optional[int] = Query(default=None),
    seniority: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    country: Optional[str] = Query(default=None),
    outreach_status: Optional[str] = Query(default=None),
    source: Optional[str] = Query(default=None),
    has_email: Optional[bool] = Query(default=None),
    has_linkedin: Optional[bool] = Query(default=None),
    matched_company: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[LeadContactRead]:
    return list_lead_contacts(
        db=db,
        company_id=company_id,
        company_name=company_name,
        role_category=role_category,
        lead_priority=lead_priority,
        lead_segment=lead_segment,
        batch_number=batch_number,
        seniority=seniority,
        department=department,
        country=country,
        outreach_status=outreach_status,
        source=source,
        has_email=has_email,
        has_linkedin=has_linkedin,
        matched_company=matched_company,
        search=search,
    )


@router.post("/import/csv")
async def import_leads_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a CSV file.",
        )

    content = await file.read()
    return import_lead_contacts_from_csv(db, content, source_file=file.filename)


@router.get("/strategy/summary")
def get_strategy_summary(db: Session = Depends(get_db)) -> dict[str, object]:
    return get_lead_strategy_summary(db)


@router.post("/strategy/recalculate")
def recalculate_strategy(db: Session = Depends(get_db)) -> dict[str, int]:
    return recalculate_lead_strategies(db)


@router.get("/export/csv")
def export_leads_csv(db: Session = Depends(get_db)) -> Response:
    leads = list_lead_contacts(db)
    csv_content = export_lead_contacts_to_csv(leads)

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=lead_contacts.csv"},
    )


@router.get("/export/batch/{batch_number}/csv")
def export_lead_batch_csv(batch_number: int, db: Session = Depends(get_db)) -> Response:
    leads = list_lead_contacts(db, batch_number=batch_number)
    csv_content = export_lead_contacts_to_csv(leads)

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=lead_batch_{batch_number}.csv"},
    )


@router.get("/{lead_id}", response_model=LeadContactRead)
def view_lead_contact(lead_id: int, db: Session = Depends(get_db)) -> LeadContactRead:
    lead = get_lead_contact(db, lead_id)

    if not lead:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead contact not found.")

    return lead


@router.put("/{lead_id}", response_model=LeadContactRead)
def edit_lead_contact(
    lead_id: int,
    lead_data: LeadContactUpdate,
    db: Session = Depends(get_db),
) -> LeadContactRead:
    lead = get_lead_contact(db, lead_id)

    if not lead:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead contact not found.")

    return update_lead_contact(db, lead, lead_data)


@router.delete("/{lead_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_lead_contact(lead_id: int, db: Session = Depends(get_db)) -> None:
    lead = get_lead_contact(db, lead_id)

    if not lead:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead contact not found.")

    delete_lead_contact(db, lead)
