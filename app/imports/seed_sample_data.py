from pathlib import Path

from app.database.session import SessionLocal
from app.imports.company_csv_importer import import_companies_from_csv


PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CSV_PATH = PROJECT_ROOT / "data" / "sample_companies.csv"


def seed_sample_companies() -> None:
    if not SAMPLE_CSV_PATH.exists():
        raise FileNotFoundError(f"Sample CSV not found: {SAMPLE_CSV_PATH}")

    db = SessionLocal()

    try:
        result = import_companies_from_csv(db, SAMPLE_CSV_PATH.read_bytes())
        print(f"Created: {result['created']}")
        print(f"Skipped: {result['skipped']}")

        errors = result.get("errors", [])
        if errors:
            print("Errors:")
            for error in errors:
                print(f"- {error}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_sample_companies()
