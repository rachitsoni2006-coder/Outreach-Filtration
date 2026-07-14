from app.models.company import Company
from app.scoring.company_score import score_company
from app.services.contact_role_recommender import recommend_contact_roles


def test_score_company_marks_dream_company() -> None:
    company = Company(
        company_name="Google",
        industry="Technology",
        company_category="Big Tech",
        company_size="1000+",
        employee_count=100000,
        remote_friendly=True,
        hires_in_india=True,
        internship_available=True,
        careers_url="https://careers.google.com",
    )

    result = score_company(company)

    assert result["priority"] == "Dream"
    assert result["score"] > 0


def test_recommend_contact_roles_for_startup_size() -> None:
    company = Company(company_name="Example Startup", employee_count=25)

    roles = recommend_contact_roles(company)

    assert roles[0]["role_title"] == "Founder"
    assert roles[0]["suitable_for_company_size"] == "1-50"
