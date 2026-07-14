from typing import Any


HIGH_VALUE_RECRUITER_TERMS = {
    "university recruiter",
    "campus recruiter",
    "early careers",
    "graduate recruiter",
    "internship program",
    "graduate hiring",
}

RECRUITER_TERMS = {
    "technical recruiter",
    "engineering recruiter",
    "security recruiter",
    "talent acquisition",
    "recruitment manager",
    "human resources",
    "hr business partner",
}

TECHNICAL_MANAGER_TERMS = {
    "engineering manager",
    "software engineering manager",
    "security engineering manager",
    "information security manager",
    "cybersecurity manager",
    "cloud security manager",
    "application security manager",
    "devsecops",
    "technical lead",
    "team lead",
}

LEADERSHIP_TERMS = {
    "founder",
    "co-founder",
    "cto",
    "vp engineering",
    "head of engineering",
    "head of security",
    "head of talent",
    "director of engineering",
}


def _text(value: Any) -> str:
    return str(value or "").strip().lower()


def get_lead_segment(job_title: str) -> str:
    title = _text(job_title)

    if any(term in title for term in HIGH_VALUE_RECRUITER_TERMS):
        return "Campus/Early Careers"

    if any(term in title for term in RECRUITER_TERMS):
        return "Recruiting/Talent"

    if any(term in title for term in TECHNICAL_MANAGER_TERMS):
        return "Technical Manager"

    if any(term in title for term in LEADERSHIP_TERMS):
        return "Founder/Leadership"

    return "General"


def get_recommended_outreach_angle(segment: str, job_title: str) -> str:
    title = _text(job_title)

    if segment == "Campus/Early Careers":
        return "Ask about internship, graduate, campus, or early-career hiring paths."

    if segment == "Recruiting/Talent":
        return "Ask for the right internship or entry-level process and mention target technical fit."

    if segment == "Technical Manager":
        if "security" in title or "cyber" in title or "devsecops" in title:
            return "Lead with cybersecurity, cloud security, SOC, or automation project relevance."
        return "Lead with software engineering project relevance and ask whether their team takes interns or referrals."

    if segment == "Founder/Leadership":
        return "Use a concise founder-style note focused on useful work, speed, and direct internship/project contribution."

    return "Use a concise exploratory note asking for the best hiring or referral path."


def get_lead_priority(score: int) -> str:
    if score >= 80:
        return "A - Contact First"
    if score >= 65:
        return "B - Strong"
    if score >= 45:
        return "C - Backup"
    return "D - Low"


def get_batch_number(score: int, segment: str) -> int:
    if score >= 80:
        return 1

    if score >= 65 and segment in {"Campus/Early Careers", "Recruiting/Talent"}:
        return 2

    if score >= 65:
        return 3

    if score >= 45:
        return 4

    return 5


def calculate_lead_score(lead: Any, company: Any | None = None) -> int:
    score = 0
    segment = get_lead_segment(getattr(lead, "job_title", ""))

    if segment == "Campus/Early Careers":
        score += 35
    elif segment == "Recruiting/Talent":
        score += 28
    elif segment == "Technical Manager":
        score += 24
    elif segment == "Founder/Leadership":
        score += 22
    else:
        score += 8

    contact_priority = getattr(lead, "contact_priority", None)
    if contact_priority == 1:
        score += 12
    elif contact_priority == 2:
        score += 9
    elif contact_priority == 3:
        score += 5

    if getattr(lead, "work_email", None):
        score += 10

    if getattr(lead, "linkedin_url", None):
        score += 8

    if company:
        score += 10

        company_score = int(getattr(company, "score", 0) or 0)
        if company_score >= 75:
            score += 10
        elif company_score >= 50:
            score += 6
        elif company_score > 0:
            score += 3

        if getattr(company, "hires_in_india", False):
            score += 6

        if getattr(company, "internship_available", False):
            score += 6

        if getattr(company, "remote_friendly", False):
            score += 4

        if getattr(company, "priority", "") == "Dream":
            score += 5

    country = _text(getattr(lead, "country", ""))
    location = _text(getattr(lead, "location", ""))
    if country == "india" or "india" in location:
        score += 4

    seniority = _text(getattr(lead, "seniority", ""))
    if seniority in {"manager", "director", "head", "owner", "founder", "cxo", "vp"}:
        score += 4

    return min(score, 100)


def score_lead_contact(lead: Any, company: Any | None = None) -> dict[str, int | str]:
    segment = get_lead_segment(getattr(lead, "job_title", ""))
    score = calculate_lead_score(lead, company=company)

    return {
        "lead_score": score,
        "lead_priority": get_lead_priority(score),
        "lead_segment": segment,
        "recommended_outreach_angle": get_recommended_outreach_angle(segment, getattr(lead, "job_title", "")),
        "batch_number": get_batch_number(score, segment),
    }
