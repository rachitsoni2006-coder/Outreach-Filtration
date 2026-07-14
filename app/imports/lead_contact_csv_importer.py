import csv
from io import StringIO
from typing import Any

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.repositories.lead_contact_repository import create_lead_contact, find_duplicate_lead_contact
from app.schemas.lead_contact import LeadContactCreate
from app.services.contact_role_recommender import get_role_category
from app.utils.domain import normalize_domain


FIELD_ALIASES: dict[str, tuple[str, ...]] = {
    "company_name": ("company_name", "company name", "company", "organization_name", "organization name", "account name"),
    "company_domain": (
        "company_domain",
        "company domain",
        "domain",
        "website",
        "company website",
        "organization website",
        "organization_website_url",
        "organization website url",
    ),
    "full_name": ("full_name", "full name", "name", "person name", "contact name"),
    "first_name": ("first_name", "first name", "first"),
    "last_name": ("last_name", "last name", "last"),
    "job_title": ("job_title", "job title", "title", "current title", "position"),
    "seniority": ("seniority", "seniority level", "person seniority"),
    "department": ("department", "departments", "person departments"),
    "linkedin_url": ("linkedin_url", "linkedin url", "linkedin", "person linkedin url", "person_linkedin_url"),
    "work_email": ("work_email", "work email", "email", "email address", "business email", "professional email"),
    "email_status": ("email_status", "email status", "email confidence", "email verification status"),
    "city": ("city", "person city"),
    "country": ("country", "person country"),
    "location": ("location", "person location"),
    "notes": ("notes", "note"),
}


def _normalize_header(value: str) -> str:
    return " ".join(value.strip().lower().replace("_", " ").replace("-", " ").split())


def _clean_value(value: Any) -> str | None:
    if value is None:
        return None

    cleaned = str(value).strip()
    return cleaned or None


def _get_value(row: dict[str, Any], aliases: tuple[str, ...]) -> str | None:
    normalized_row = {_normalize_header(key): value for key, value in row.items() if key is not None}

    for alias in aliases:
        value = _clean_value(normalized_row.get(_normalize_header(alias)))
        if value:
            return value

    return None


def _split_name(full_name: str) -> tuple[str | None, str | None]:
    parts = full_name.split()

    if not parts:
        return None, None

    if len(parts) == 1:
        return parts[0], None

    return parts[0], " ".join(parts[1:])


def get_contact_priority(job_title: str) -> int:
    title = job_title.lower()

    if any(term in title for term in ["university recruiter", "campus recruiter", "early careers", "internship", "graduate"]):
        return 1
    if any(term in title for term in ["technical recruiter", "engineering recruiter", "security recruiter", "talent acquisition"]):
        return 2
    if any(term in title for term in ["founder", "co-founder", "cto", "vp engineering", "head of engineering", "head of talent"]):
        return 2
    if any(term in title for term in ["engineering manager", "security manager", "information security", "cybersecurity"]):
        return 3

    return 4


def normalize_lead_row(row: dict[str, Any], source_file: str | None = None) -> dict[str, Any]:
    full_name = _get_value(row, FIELD_ALIASES["full_name"])
    first_name = _get_value(row, FIELD_ALIASES["first_name"])
    last_name = _get_value(row, FIELD_ALIASES["last_name"])

    if not full_name and (first_name or last_name):
        full_name = " ".join(part for part in [first_name, last_name] if part)

    if full_name and (not first_name or not last_name):
        inferred_first_name, inferred_last_name = _split_name(full_name)
        first_name = first_name or inferred_first_name
        last_name = last_name or inferred_last_name

    job_title = _get_value(row, FIELD_ALIASES["job_title"])
    company_name = _get_value(row, FIELD_ALIASES["company_name"])
    company_domain = normalize_domain(_get_value(row, FIELD_ALIASES["company_domain"]))

    normalized = {
        "company_name": company_name,
        "company_domain": company_domain,
        "full_name": full_name,
        "first_name": first_name,
        "last_name": last_name,
        "job_title": job_title,
        "role_category": get_role_category(job_title or "") if job_title else None,
        "seniority": _get_value(row, FIELD_ALIASES["seniority"]),
        "department": _get_value(row, FIELD_ALIASES["department"]),
        "linkedin_url": _get_value(row, FIELD_ALIASES["linkedin_url"]),
        "work_email": _get_value(row, FIELD_ALIASES["work_email"]),
        "email_status": _get_value(row, FIELD_ALIASES["email_status"]),
        "city": _get_value(row, FIELD_ALIASES["city"]),
        "country": _get_value(row, FIELD_ALIASES["country"]),
        "location": _get_value(row, FIELD_ALIASES["location"]),
        "source": "Apollo/AmpleLeads",
        "source_file": source_file,
        "contact_priority": get_contact_priority(job_title or ""),
        "outreach_status": "Not Contacted",
        "notes": _get_value(row, FIELD_ALIASES["notes"]),
    }

    return {key: value for key, value in normalized.items() if value is not None}


def import_lead_contacts_from_csv(
    db: Session,
    csv_content: bytes,
    source_file: str | None = None,
) -> dict[str, object]:
    decoded_content = csv_content.decode("utf-8-sig")
    reader = csv.DictReader(StringIO(decoded_content))

    created = 0
    skipped = 0
    duplicates = 0
    matched_to_companies = 0
    by_priority: dict[str, int] = {}
    by_segment: dict[str, int] = {}
    by_batch: dict[str, int] = {}
    errors: list[str] = []

    for row_number, row in enumerate(reader, start=2):
        normalized_row = normalize_lead_row(row, source_file=source_file)

        missing_fields = [
            field
            for field in ["company_name", "full_name", "job_title"]
            if not normalized_row.get(field)
        ]
        if missing_fields:
            skipped += 1
            errors.append(f"Row {row_number}: missing required fields: {', '.join(missing_fields)}.")
            continue

        try:
            lead_data = LeadContactCreate(**normalized_row)
        except ValidationError as exc:
            skipped += 1
            errors.append(f"Row {row_number}: {exc.errors()}")
            continue

        duplicate = find_duplicate_lead_contact(db, lead_data)
        if duplicate:
            skipped += 1
            duplicates += 1
            continue

        lead = create_lead_contact(db, lead_data)
        created += 1
        if lead.company_id is not None:
            matched_to_companies += 1

        by_priority[lead.lead_priority] = by_priority.get(lead.lead_priority, 0) + 1
        by_segment[lead.lead_segment] = by_segment.get(lead.lead_segment, 0) + 1
        batch_key = str(lead.batch_number or "unbatched")
        by_batch[batch_key] = by_batch.get(batch_key, 0) + 1

    return {
        "created": created,
        "skipped": skipped,
        "duplicates": duplicates,
        "matched_to_companies": matched_to_companies,
        "unmatched_companies": created - matched_to_companies,
        "by_priority": by_priority,
        "by_segment": by_segment,
        "by_batch": by_batch,
        "errors": errors,
    }
