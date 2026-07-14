from typing import Any


RELEVANT_KEYWORDS = {
    "software",
    "engineering",
    "cybersecurity",
    "security",
    "cloud",
    "ai",
    "automation",
    "saas",
    "fintech",
    "it services",
    "developer tools",
}

RECENT_FUNDING_STAGES = {
    "pre-seed",
    "seed",
    "series a",
    "series b",
    "series c",
}

DREAM_COMPANIES = {
    "google",
    "microsoft",
    "amazon",
    "apple",
    "meta",
    "nvidia",
    "adobe",
    "openai",
}


def _text(value: Any) -> str:
    return str(value or "").strip().lower()


def _has_relevant_focus(company: Any) -> bool:
    combined_text = " ".join(
        [
            _text(getattr(company, "industry", "")),
            _text(getattr(company, "company_category", "")),
            _text(getattr(company, "target_role_category", "")),
            _text(getattr(company, "notes", "")),
        ]
    )
    return any(keyword in combined_text for keyword in RELEVANT_KEYWORDS)


def _has_early_career_signal(company: Any) -> bool:
    combined_text = " ".join(
        [
            _text(getattr(company, "careers_url", "")),
            _text(getattr(company, "internship_url", "")),
            _text(getattr(company, "notes", "")),
        ]
    )
    return any(term in combined_text for term in ["intern", "campus", "graduate", "early career", "student"])


def _company_size_score(company: Any) -> int:
    employee_count = getattr(company, "employee_count", None)

    if employee_count is None:
        size_text = _text(getattr(company, "company_size", ""))
        if "1-50" in size_text or "1 to 50" in size_text:
            return 8
        if "51-200" in size_text or "51 to 200" in size_text:
            return 10
        if "201-1000" in size_text or "201 to 1000" in size_text:
            return 9
        if "1000" in size_text:
            return 7
        return 4

    if employee_count <= 50:
        return 8
    if employee_count <= 200:
        return 10
    if employee_count <= 1000:
        return 9
    return 7


def _startup_responsiveness_score(company: Any) -> int:
    employee_count = getattr(company, "employee_count", None)
    category = _text(getattr(company, "company_category", ""))

    if "startup" in category:
        return 10
    if employee_count is not None and employee_count <= 200:
        return 8
    return 3


def calculate_company_score(company: Any) -> int:
    score = 0

    if getattr(company, "internship_available", False):
        score += 15

    if getattr(company, "hires_in_india", False):
        score += 12

    if getattr(company, "remote_friendly", False):
        score += 8

    if _has_relevant_focus(company):
        score += 15

    score += _company_size_score(company)
    score += _startup_responsiveness_score(company)

    if _has_early_career_signal(company):
        score += 8

    if getattr(company, "careers_url", None):
        score += 8

    if _text(getattr(company, "funding_stage", "")) in RECENT_FUNDING_STAGES:
        score += 7

    if getattr(company, "target_role_category", None):
        score += 5

    response_probability = _text(getattr(company, "response_probability", ""))
    if response_probability == "very high":
        score += 12
    elif response_probability == "high":
        score += 9
    elif response_probability == "medium":
        score += 5
    elif response_probability == "low":
        score += 2

    return min(score, 100)


def get_priority_label(company: Any, score: int) -> str:
    company_name = _text(getattr(company, "company_name", ""))

    if company_name in DREAM_COMPANIES:
        return "Dream"

    if score >= 75:
        return "High"

    if score >= 50:
        return "Medium"

    return "Low"


def get_response_probability(company: Any, score: int) -> str:
    employee_count = getattr(company, "employee_count", None)
    category = _text(getattr(company, "company_category", ""))

    if employee_count is not None and employee_count <= 50:
        return "Very High"

    if "startup" in category and score >= 65:
        return "High"

    if score >= 75:
        return "Medium"

    if score >= 50:
        return "Low"

    return "Very Low"


def score_company(company: Any) -> dict[str, int | str]:
    score = calculate_company_score(company)

    return {
        "score": score,
        "priority": get_priority_label(company, score),
        "response_probability": get_response_probability(company, score),
    }
