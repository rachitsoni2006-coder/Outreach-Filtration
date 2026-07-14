from typing import Any


CONTACT_ROLE_PLAN: dict[str, list[str]] = {
    "1-50": [
        "Founder",
        "Co-Founder",
        "CTO",
        "Head of Engineering",
        "Engineering Manager",
        "Head of Talent",
    ],
    "51-200": [
        "Technical Recruiter",
        "Talent Acquisition Specialist",
        "Engineering Manager",
        "Information Security Manager",
        "CTO",
        "VP Engineering",
    ],
    "201-1000": [
        "Technical Recruiter",
        "Talent Acquisition Partner",
        "Campus Recruiter",
        "Engineering Manager",
        "Security Engineering Manager",
        "HR Business Partner",
    ],
    "1000+": [
        "University Recruiter",
        "Campus Recruiter",
        "Early Careers Recruiter",
        "Technical Recruiter",
        "Internship Program Manager",
        "Recruitment Manager",
        "Engineering Manager",
        "Security Engineering Manager",
    ],
    "unknown": [
        "Technical Recruiter",
        "Talent Acquisition Specialist",
        "Engineering Manager",
        "Founder",
    ],
}


def get_company_size_bucket(company: Any) -> str:
    employee_count = getattr(company, "employee_count", None)

    if employee_count is not None:
        if employee_count <= 50:
            return "1-50"
        if employee_count <= 200:
            return "51-200"
        if employee_count <= 1000:
            return "201-1000"
        return "1000+"

    size_text = str(getattr(company, "company_size", "") or "").lower()

    if "1-50" in size_text or "1 to 50" in size_text:
        return "1-50"
    if "51-200" in size_text or "51 to 200" in size_text:
        return "51-200"
    if "201-1000" in size_text or "201 to 1000" in size_text:
        return "201-1000"
    if "1000" in size_text:
        return "1000+"

    return "unknown"


def get_role_category(role_title: str) -> str:
    role = role_title.lower()

    if any(term in role for term in ["recruiter", "talent", "hiring", "human resources", "hr", "internship", "graduate"]):
        return "Recruitment"

    if any(term in role for term in ["founder", "co-founder", "cto", "vp engineering", "head of"]):
        return "Startup/Leadership"

    return "Technical"


def get_reason_to_contact(role_title: str) -> str:
    category = get_role_category(role_title)

    if category == "Recruitment":
        return "Likely responsible for internships, campus hiring, early-career roles, or candidate routing."

    if category == "Startup/Leadership":
        return "May respond directly at smaller companies and can route internship or project opportunities."

    return "Can evaluate technical fit and may refer candidates to relevant teams."


def get_search_keywords(company_name: str, role_title: str) -> str:
    return f'{company_name} "{role_title}" LinkedIn'


def recommend_contact_roles(company: Any) -> list[dict[str, str | int]]:
    company_name = getattr(company, "company_name", "Company")
    size_bucket = get_company_size_bucket(company)
    role_titles = CONTACT_ROLE_PLAN[size_bucket]

    return [
        {
            "role_title": role_title,
            "role_category": get_role_category(role_title),
            "contact_priority": index + 1,
            "reason_to_contact": get_reason_to_contact(role_title),
            "suitable_for_company_size": size_bucket,
            "search_keywords": get_search_keywords(company_name, role_title),
        }
        for index, role_title in enumerate(role_titles)
    ]
