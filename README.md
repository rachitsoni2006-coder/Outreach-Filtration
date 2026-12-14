# Internship Outreach API

FastAPI app for collecting companies, scoring internship outreach targets, importing/exporting CSV data, and planning which contact roles to search for.

## Outreach Dashboard

The project includes a responsive lead-management dashboard called **Signal**. With the API running, open:

```txt
http://127.0.0.1:8000/
```

The dashboard provides:

- A daily Batch 1 queue sorted by lead score.
- Search and filtering by batch, priority, and outreach status.
- Lead details with the recommended outreach angle.
- Human-reviewed Gmail drafts and sender-account selection.
- A five-day follow-up queue for messages already marked as sent.
- Email and LinkedIn actions.
- Outreach status tracking.
- Batch distribution and audience summaries.
- CSV import and batch export controls.

The static dashboard is in `frontend/` and is ready for Netlify. Before deploying it separately from the API, set `apiBaseUrl` in `frontend/config.js` to the hosted FastAPI URL and add the Netlify domain to `FRONTEND_ORIGINS` in the API environment.

### Student shortlist pilot

The Netlify site serves the student form at `/student/` and the operator queue at
`/student/admin.html`. The queue uses the existing Signal workspace password.
Students return in the same browser to see their own request and any published
matches. Discovery checks a curated list of official Delhi NCR cybersecurity
sources, and students review drafts before contacting employers themselves.

To run the separate local SQLite pilot, use `python3 scripts/student_pilot.py`
from the project folder. This keeps local requests separate from Netlify.

### Follow-up workflow

Signal never sends email automatically. After an initial draft is opened in Gmail, send it manually and click **Mark sent** in Signal. Five days later, that lead appears in **Follow-up queue** with an editable reminder. Review it, open it in Gmail, send it, and click **Mark follow-up sent**. A lead marked `Replied` or `Closed` is never changed back to `Contacted` by the follow-up action.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

## Run PostgreSQL

```bash
docker compose up -d db
```

## Run Migrations

```bash
python -m alembic upgrade head
```

## Seed Sample Companies

```bash
python -m app.imports.seed_sample_data
```

## Import Apollo/AmpleLeads Contacts

After exporting your Apollo/AmpleLeads lead file as CSV, use the Swagger docs endpoint:

```txt
POST /leads/import/csv
```

The importer accepts common headers such as `Name`, `Title`, `Company`, `Website`, `LinkedIn URL`, `Email`, `Seniority`, `Department`, `City`, `Country`, and `Location`. It stores professional lead records, links them to known companies when possible, and skips duplicates.

After import, the app automatically calculates:

- `lead_score`: 0-100 fit score.
- `lead_priority`: `A - Contact First`, `B - Strong`, `C - Backup`, or `D - Low`.
- `lead_segment`: recruiter, technical manager, founder/leadership, or general segment.
- `recommended_outreach_angle`: the angle to use when writing manually.
- `batch_number`: which outreach batch to work first.

Useful lead strategy endpoints:

```txt
GET /leads/strategy/summary
POST /leads/strategy/recalculate
GET /leads/?batch_number=1
GET /leads/export/batch/1/csv
```

## 3,000 Lead Import Workflow

When the Boomerang/Apollo sheet arrives:

1. Open Docker Desktop.
2. Start the project database and API:

```bash
source .venv/bin/activate
docker compose up -d db
python -m alembic upgrade head
uvicorn app.main:app --reload
```

3. Open Swagger:

```txt
http://127.0.0.1:8000/docs
```

4. Upload the CSV through:

```txt
POST /leads/import/csv
```

5. Check the import strategy report:

```txt
GET /leads/strategy/summary
```

6. Start with the highest-value leads:

```txt
GET /leads/?batch_number=1
GET /leads/export/batch/1/csv
```

Work batches in this order:

- Batch 1: highest-fit leads to contact first.
- Batch 2: strong recruiter and talent leads.
- Batch 3: strong manager/founder/technical leads.
- Batch 4: backup leads.
- Batch 5: low-priority leads.

## Run API Locally

```bash
uvicorn app.main:app --reload
```

API docs:

```txt
http://127.0.0.1:8000/docs
```

Dashboard:

```txt
http://127.0.0.1:8000/
```

## Docker API

```bash
docker compose up --build
```

## Important Files

- `app/database/config.py`: application settings and database URL loading.
- `app/database/session.py`: SQLAlchemy engine and database session dependency.
- `app/models/`: SQLAlchemy database models.
- `app/schemas/`: Pydantic request and response schemas.
- `app/scoring/company_score.py`: 0-100 company score and priority logic.
- `app/services/contact_role_recommender.py`: recommended contact roles by company size.
- `app/repositories/company_repository.py`: database CRUD, filtering, duplicate detection, and score recalculation.
- `app/imports/company_csv_importer.py`: CSV import logic.
- `app/imports/lead_contact_csv_importer.py`: Apollo/AmpleLeads lead CSV import logic.
- `app/exports/company_csv_exporter.py`: CSV export logic.
- `app/exports/lead_contact_csv_exporter.py`: lead CSV export logic.
- `app/api/companies.py`: FastAPI company endpoints.
- `app/api/leads.py`: FastAPI lead contact endpoints.
- `alembic/versions/20260711_0001_create_companies_and_target_contact_roles.py`: initial database migration.
- `alembic/versions/20260712_0002_create_lead_contacts.py`: lead contacts migration.
- `data/company_template.csv`: blank CSV template.
- `data/lead_contacts_template.csv`: blank Apollo/AmpleLeads-style lead import template.
- `data/sample_companies.csv`: 100-company starter seed dataset across the target company categories.
