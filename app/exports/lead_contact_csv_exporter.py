import csv
from io import StringIO

from app.models.lead_contact import LeadContact


CSV_EXPORT_COLUMNS = [
    "id",
    "company_id",
    "company_name",
    "company_domain",
    "full_name",
    "first_name",
    "last_name",
    "job_title",
    "role_category",
    "seniority",
    "department",
    "linkedin_url",
    "work_email",
    "email_status",
    "city",
    "country",
    "location",
    "source",
    "source_file",
    "contact_priority",
    "lead_score",
    "lead_priority",
    "lead_segment",
    "recommended_outreach_angle",
    "batch_number",
    "outreach_status",
    "notes",
    "imported_at",
]


def export_lead_contacts_to_csv(leads: list[LeadContact]) -> str:
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=CSV_EXPORT_COLUMNS)
    writer.writeheader()

    for lead in leads:
        writer.writerow({column: getattr(lead, column, None) for column in CSV_EXPORT_COLUMNS})

    return output.getvalue()
