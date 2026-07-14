import csv
from io import StringIO

from app.models.company import Company


CSV_EXPORT_COLUMNS = [
    "id",
    "company_name",
    "website",
    "company_domain",
    "linkedin_url",
    "careers_url",
    "industry",
    "company_category",
    "company_size",
    "employee_count",
    "headquarters",
    "city",
    "country",
    "remote_friendly",
    "hires_in_india",
    "internship_available",
    "internship_url",
    "funding_stage",
    "source",
    "score",
    "priority",
    "response_probability",
    "target_role_category",
    "notes",
    "last_checked",
]


def export_companies_to_csv(companies: list[Company]) -> str:
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=CSV_EXPORT_COLUMNS)
    writer.writeheader()

    for company in companies:
        writer.writerow({column: getattr(company, column, None) for column in CSV_EXPORT_COLUMNS})

    return output.getvalue()
