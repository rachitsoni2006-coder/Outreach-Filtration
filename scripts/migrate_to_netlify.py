from __future__ import annotations

import csv
from getpass import getpass
from pathlib import Path

import psycopg


SOURCE = Path("/tmp/codex_3k_leads_inspection/all_leads.csv")
INTEGER_COLUMNS = {"id", "company_id", "contact_priority", "lead_score", "batch_number"}


def cleaned_value(column: str, value: str):
    if value == "":
        return None
    if column in INTEGER_COLUMNS:
        return int(value)
    return value


def main() -> None:
    database_url = getpass("Production database URL: ")
    with SOURCE.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = reader.fieldnames or []
        rows = [tuple(cleaned_value(column, row[column]) for column in columns) for row in reader]

    placeholders = ", ".join(["%s"] * len(columns))
    column_list = ", ".join(columns)
    insert_sql = f"INSERT INTO lead_contacts ({column_list}) VALUES ({placeholders})"

    with psycopg.connect(database_url) as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) FROM lead_contacts")
            existing = cursor.fetchone()[0]
            if existing:
                raise RuntimeError(f"Production lead_contacts already contains {existing} rows; migration stopped.")

            cursor.executemany(insert_sql, rows)
            cursor.execute(
                "SELECT setval(pg_get_serial_sequence('lead_contacts', 'id'), "
                "COALESCE((SELECT MAX(id) FROM lead_contacts), 1), true)"
            )
            cursor.execute("SELECT COUNT(*) FROM lead_contacts")
            imported = cursor.fetchone()[0]

    print(f"Imported {imported} leads into Netlify Database.")


if __name__ == "__main__":
    main()
