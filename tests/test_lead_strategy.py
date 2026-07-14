from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.database.base import Base
from app.imports.lead_contact_csv_importer import import_lead_contacts_from_csv
from app.models import Company, LeadContact
from app.repositories.lead_contact_repository import get_lead_strategy_summary, recalculate_lead_strategies
from app.scoring.lead_score import get_lead_segment, score_lead_contact


def test_get_lead_segment_groups_titles() -> None:
    assert get_lead_segment("Campus Recruiter") == "Campus/Early Careers"
    assert get_lead_segment("Technical Recruiter") == "Recruiting/Talent"
    assert get_lead_segment("Security Engineering Manager") == "Technical Manager"
    assert get_lead_segment("Founder") == "Founder/Leadership"


def test_score_lead_contact_prioritizes_recruiter_at_good_company() -> None:
    company = Company(
        company_name="Google",
        company_domain="google.com",
        score=82,
        priority="Dream",
        response_probability="Medium",
        hires_in_india=True,
        internship_available=True,
        remote_friendly=True,
    )
    lead = LeadContact(
        company_name="Google",
        company_domain="google.com",
        full_name="Ada Lovelace",
        job_title="University Recruiter",
        work_email="ada@example.com",
        linkedin_url="https://linkedin.com/in/ada",
        contact_priority=1,
    )

    result = score_lead_contact(lead, company=company)

    assert result["lead_score"] >= 80
    assert result["lead_priority"] == "A - Contact First"
    assert result["lead_segment"] == "Campus/Early Careers"
    assert result["batch_number"] == 1


def test_import_report_includes_strategy_breakdowns() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        company = Company(
            company_name="Google",
            company_domain="google.com",
            score=82,
            priority="Dream",
            response_probability="Medium",
            hires_in_india=True,
            internship_available=True,
            remote_friendly=True,
        )
        db.add(company)
        db.commit()

        csv_content = (
            "Name,Title,Company,Website,LinkedIn URL,Email\n"
            "Ada Lovelace,University Recruiter,Google,https://google.com,https://linkedin.com/in/ada,ada@example.com\n"
            "Grace Hopper,Engineering Manager,UnknownCo,https://unknown.example,https://linkedin.com/in/grace,grace@example.com\n"
        ).encode()

        result = import_lead_contacts_from_csv(db, csv_content, source_file="boomerang.csv")
        leads = list(db.scalars(select(LeadContact)).all())
        summary = get_lead_strategy_summary(db)

        assert result["created"] == 2
        assert result["matched_to_companies"] == 1
        assert result["unmatched_companies"] == 1
        assert result["by_segment"]["Campus/Early Careers"] == 1
        assert len(leads) == 2
        assert summary["total_leads"] == 2
        assert summary["matched_to_companies"] == 1
    finally:
        db.close()


def test_recalculate_lead_strategies_updates_existing_rows() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        lead = LeadContact(
            company_name="Startup",
            full_name="Alex Founder",
            job_title="Founder",
            contact_priority=2,
            lead_score=0,
            lead_priority="D - Low",
            lead_segment="General",
        )
        db.add(lead)
        db.commit()

        result = recalculate_lead_strategies(db)
        db.refresh(lead)

        assert result == {"updated": 1}
        assert lead.lead_score > 0
        assert lead.lead_segment == "Founder/Leadership"
    finally:
        db.close()
