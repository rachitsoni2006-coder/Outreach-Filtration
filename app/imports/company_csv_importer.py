import csv
from io import StringIO
from typing import Any

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.repositories.company_repository import create_company, find_duplicate_company
from app.schemas.company import CompanyCreate
from app.utils.domain import normalize_domain


BOOLEAN_FIELDS = {"remote_friendly", "hires_in_india", "internship_available"}
INTEGER_FIELDS = {"employee_count"}


def _clean_row(row: dict[str, Any]) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}

    for key, value in row.items():
        if key is None:
            continue

        field = key.strip()
        if not field:
            continue

        if isinstance(value, str):
            value = value.strip()

        if value == "":
            value = None

        cleaned[field] = value

    return cleaned


def _parse_bool(value: Any) -> bool:
    if value is None:
        return False

    if isinstance(value, bool):
        return value

    return str(value).strip().lower() in {"true", "yes", "y", "1"}


def _parse_int(value: Any) -> int | None:
    if value is None:
        return None

    try:
        return int(value)
    except ValueError:
        return None


def _coerce_types(row: dict[str, Any]) -> dict[str, Any]:
    for field in BOOLEAN_FIELDS:
        if field in row:
            row[field] = _parse_bool(row[field])

    for field in INTEGER_FIELDS:
        if field in row:
            row[field] = _parse_int(row[field])

    return row


def import_companies_from_csv(db: Session, csv_content: bytes) -> dict[str, int | list[str]]:
    decoded_content = csv_content.decode("utf-8-sig")
    reader = csv.DictReader(StringIO(decoded_content))

    created = 0
    skipped = 0
    errors: list[str] = []

    for row_number, row in enumerate(reader, start=2):
        cleaned_row = _coerce_types(_clean_row(row))

        if not cleaned_row.get("company_name"):
            skipped += 1
            errors.append(f"Row {row_number}: company_name is required.")
            continue

        try:
            company_data = CompanyCreate(**cleaned_row)
        except ValidationError as exc:
            skipped += 1
            errors.append(f"Row {row_number}: {exc.errors()}")
            continue

        normalized_domain = normalize_domain(company_data.company_domain or company_data.website)
        duplicate = find_duplicate_company(db, company_data.company_name, normalized_domain)

        if duplicate:
            skipped += 1
            continue

        create_company(db, company_data)
        created += 1

    return {
        "created": created,
        "skipped": skipped,
        "errors": errors,
    }
