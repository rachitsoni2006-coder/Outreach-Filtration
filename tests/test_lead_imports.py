from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.database.base import Base
from app.imports.lead_contact_csv_importer import import_lead_contacts_from_csv, normalize_lead_row
from app.models import Company, LeadContact


def test_normalize_lead_row_accepts_apollo_style_headers() -> None:
    row = {
        "Name": "Ada Lovelace",
        "Title": "University Recruiter",
        "Company": "Google",
        "Website": "https://www.google.com/about",
        "LinkedIn URL": "https://www.linkedin.com/in/example",
        "Email": "ada@example.com",
    }

    normalized = normalize_lead_row(row, source_file="apollo_export.csv")

    assert normalized["full_name"] == "Ada Lovelace"
    assert normalized["first_name"] == "Ada"
    assert normalized["last_name"] == "Lovelace"
    assert normalized["job_title"] == "University Recruiter"
    assert normalized["company_domain"] == "google.com"
    assert normalized["role_category"] == "Recruitment"
    assert normalized["contact_priority"] == 1
    assert normalized["source_file"] == "apollo_export.csv"


def test_import_lead_contacts_links_company_and_skips_duplicates() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        company = Company(
            company_name="Google",
            company_domain="google.com",
            score=0,
            priority="Low",
            response_probability="Low",
        )
        db.add(company)
        db.commit()
        db.refresh(company)

        csv_content = (
            "Name,Title,Company,Website,LinkedIn URL,Email\n"
            "Ada Lovelace,University Recruiter,Google,https://google.com,https://linkedin.com/in/ada,ada@example.com\n"
            "Ada Lovelace,University Recruiter,Google,https://google.com,https://linkedin.com/in/ada,ada@example.com\n"
        ).encode()

        result = import_lead_contacts_from_csv(db, csv_content, source_file="apollo_export.csv")
        lead = db.scalar(select(LeadContact))

        assert result["created"] == 1
        assert result["duplicates"] == 1
        assert result["skipped"] == 1
        assert lead is not None
        assert lead.company_id == company.id
        assert lead.company_domain == "google.com"
        assert lead.lead_priority == "B - Strong"
        assert lead.lead_segment == "Campus/Early Careers"
        assert lead.batch_number == 2
        assert lead.outreach_status == "Not Contacted"
    finally:
        db.close()


def test_import_keeps_distinct_people_who_share_an_exported_email() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        csv_content = (
            "Name,Title,Company,LinkedIn URL,Email\n"
            "Anushree Dixit,Senior Engineering Manager,Adobe,https://linkedin.com/in/anushree,adixit@adobe.com\n"
            "Abhishek Dixit,Engineering Leader,Adobe,https://linkedin.com/in/abhishek,adixit@adobe.com\n"
        ).encode()

        result = import_lead_contacts_from_csv(db, csv_content, source_file="boomerang.csv")
        leads = list(db.scalars(select(LeadContact)).all())

        assert result["created"] == 2
        assert result["duplicates"] == 0
        assert {lead.full_name for lead in leads} == {"Anushree Dixit", "Abhishek Dixit"}
    finally:
        db.close()


def test_openapi_includes_lead_routes() -> None:
    from app.main import app

    paths = app.openapi()["paths"]

    assert "/leads/" in paths
    assert "/leads/import/csv" in paths
    assert "/leads/export/csv" in paths
    assert "/leads/strategy/summary" in paths
    assert "/leads/export/batch/{batch_number}/csv" in paths


def test_dashboard_is_served_at_root() -> None:
    from fastapi.testclient import TestClient

    from app.main import app

    response = TestClient(app).get("/")

    assert response.status_code == 200
    assert "Signal — Internship Outreach" in response.text
