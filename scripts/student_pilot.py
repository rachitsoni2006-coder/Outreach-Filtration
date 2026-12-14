"""Run the local student pilot independently of the outreach API."""

import argparse
import hashlib
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from datetime import date
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from pilot_discovery import EMAIL, discover


ROOT = Path(__file__).resolve().parents[1]
SCHEMA = """
CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL,
    location TEXT NOT NULL,
    availability TEXT NOT NULL,
    skills TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at TEXT
);
CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY,
    request_id INTEGER NOT NULL REFERENCES requests(id),
    company TEXT NOT NULL,
    reason TEXT NOT NULL,
    apply_url TEXT NOT NULL,
    draft TEXT NOT NULL,
    source_url TEXT,
    checked_on TEXT,
    recruiting_email TEXT
);
"""
REQUEST_FIELDS = {"role": 100, "location": 100, "availability": 80, "skills": 400}
MATCH_FIELDS = {
    "company": 100, "reason": 600, "apply_url": 1000, "draft": 2500,
    "source_url": 1000, "checked_on": 10, "recruiting_email": 254,
}


class ApiError(Exception):
    def __init__(self, status, message):
        self.status = status
        self.message = message


def clean_fields(body, limits, optional=()):
    if not isinstance(body, dict):
        raise ApiError(400, "Expected a JSON object.")
    values = {}
    for field, limit in limits.items():
        value = body.get(field, "")
        if not isinstance(value, str):
            raise ApiError(400, f"{field} must be text.")
        value = value.strip()
        if len(value) > limit or (not value and field not in optional):
            raise ApiError(400, f"Check the {field.replace('_', ' ')} field (up to {limit} characters).")
        values[field] = value
    return values


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def connect(database):
    connection = sqlite3.connect(database)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database(database):
    with closing(connect(database)) as db, db:
        db.executescript(SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        columns = {row["name"] for row in db.execute("PRAGMA table_info(matches)")}
        if "source_url" not in columns:
            db.execute("ALTER TABLE matches ADD COLUMN source_url TEXT")
        if "checked_on" not in columns:
            db.execute("ALTER TABLE matches ADD COLUMN checked_on TEXT")
        if "recruiting_email" not in columns:
            db.execute("ALTER TABLE matches ADD COLUMN recruiting_email TEXT")


def validate_web_url(value, label):
    try:
        url = urlsplit(value)
        valid = (
            url.scheme in {"http", "https"} and url.hostname
            and not url.username and not url.password
            and not any(character.isspace() or character == "\\" for character in value)
        )
    except ValueError:
        valid = False
    if not valid:
        raise ApiError(400, f"Enter a valid HTTP or HTTPS {label}.")


def request_record(connection, request, *, admin=False):
    result = {key: request[key] for key in (
        "id", "role", "location", "availability", "skills", "created_at", "published_at"
    )}
    result["status"] = "Ready" if request["published_at"] else "Submitted"
    result["matches"] = []
    if admin or request["published_at"]:
        rows = connection.execute(
            "SELECT company, reason, apply_url, draft, source_url, checked_on, recruiting_email "
            "FROM matches WHERE request_id = ? ORDER BY id",
            (request["id"],),
        )
        result["matches"] = [dict(row) for row in rows]
    return result


class PilotHandler(SimpleHTTPRequestHandler):
    def valid_host(self):
        port = self.server.server_port
        return self.headers.get("Host") in {f"127.0.0.1:{port}", f"localhost:{port}"}

    def do_GET(self):
        if not self.valid_host():
            self.send_error(403)
        elif urlsplit(self.path).path.startswith("/pilot-api/"):
            self.serve_api()
        else:
            super().do_GET()

    def do_HEAD(self):
        if not self.valid_host() or urlsplit(self.path).path.startswith("/pilot-api/"):
            self.send_error(403)
        else:
            super().do_HEAD()

    def do_POST(self):
        self.serve_api()

    def body_json(self):
        if self.headers.get_content_type() != "application/json":
            raise ApiError(415, "Send JSON for this request.")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 24_000:
                raise ApiError(400, "Invalid request size.")
            return json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            raise ApiError(400, "Invalid JSON.") from None

    def serve_api(self):
        try:
            if not self.valid_host():
                raise ApiError(403, "Use the local pilot address.")
            origin = self.headers.get("Origin")
            if self.command == "POST" and origin not in {None, f"http://{self.headers.get('Host')}"}:
                raise ApiError(403, "Open the form on the local pilot address.")
            with closing(connect(self.server.database)) as db, db:
                status, result = self.dispatch(db, urlsplit(self.path).path)
        except ApiError as error:
            status, result = error.status, {"error": error.message}
        data = json.dumps(result).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def dispatch(self, db, path):
        method = self.command
        credential = self.headers.get("Authorization", "").removeprefix("Bearer ")
        if method == "POST" and path == "/pilot-api/requests":
            fields = clean_fields(self.body_json(), REQUEST_FIELDS, optional=("skills",))
            token = secrets.token_urlsafe(32)
            row = db.execute(
                "INSERT INTO requests (token_hash, role, location, availability, skills) "
                "VALUES (?, ?, ?, ?, ?) RETURNING *",
                (token_hash(token), *fields.values()),
            ).fetchone()
            return 201, {"token": token, "request": request_record(db, row)}
        if method == "GET" and path == "/pilot-api/request":
            row = db.execute(
                "SELECT * FROM requests WHERE token_hash = ?", (token_hash(credential),)
            ).fetchone()
            if row is None:
                raise ApiError(404, "No request found for this browser’s access key.")
            return 200, request_record(db, row)
        if path.startswith("/pilot-api/admin/"):
            if not secrets.compare_digest(credential.encode(), self.server.admin_key.encode()):
                raise ApiError(401, "Enter the local admin key.")
            if method == "GET" and path == "/pilot-api/admin/requests":
                rows = db.execute("SELECT * FROM requests ORDER BY id DESC").fetchall()
                return 200, [request_record(db, row, admin=True) for row in rows]
            action = re.fullmatch(r"/pilot-api/admin/requests/(\d{1,18})/(matches|publish)", path)
            if method == "POST" and action:
                return self.update_shortlist(db, int(action[1]), action[2])
            search = re.fullmatch(r"/pilot-api/admin/requests/(\d{1,18})/opportunities", path)
            if method == "GET" and search:
                row = db.execute("SELECT * FROM requests WHERE id = ?", (int(search[1]),)).fetchone()
                if row is None:
                    raise ApiError(404, "Request not found.")
                return 200, discover(row)
        raise ApiError(404, "This endpoint does not exist.")

    def update_shortlist(self, db, request_id, action):
        fields = None
        if action == "matches":
            fields = clean_fields(self.body_json(), MATCH_FIELDS, optional=("draft", "recruiting_email"))
            validate_web_url(fields["apply_url"], "application link")
            validate_web_url(fields["source_url"], "source link")
            if fields["recruiting_email"] and not re.fullmatch(EMAIL, fields["recruiting_email"], re.I):
                raise ApiError(400, "Enter a valid recruiting email address.")
            try:
                checked = date.fromisoformat(fields["checked_on"])
            except ValueError:
                raise ApiError(400, "Enter a valid checked date.") from None
            if checked.isoformat() != fields["checked_on"] or checked > date.today():
                raise ApiError(400, "The checked date must be today or earlier.")
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
        if row is None:
            raise ApiError(404, "Request not found.")
        if row["published_at"]:
            if action == "publish":
                return 200, request_record(db, row, admin=True)
            raise ApiError(409, "This shortlist is already published.")
        if fields is not None:
            db.execute(
                "INSERT INTO matches (request_id, company, reason, apply_url, draft, source_url, checked_on, recruiting_email) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (request_id, *fields.values()),
            )
            return 201, request_record(db, row, admin=True)
        if not db.execute("SELECT 1 FROM matches WHERE request_id = ?", (request_id,)).fetchone():
            raise ApiError(409, "Add at least one match before publishing.")
        row = db.execute(
            "UPDATE requests SET published_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING *",
            (request_id,),
        ).fetchone()
        return 200, request_record(db, row, admin=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", type=Path, default=ROOT / ".signal-pilot")
    args = parser.parse_args()
    args.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    key_file = args.data_dir / "admin-key.txt"
    if not key_file.exists():
        with open(key_file, "x", opener=lambda path, flags: os.open(path, flags, 0o600)) as file:
            file.write(secrets.token_urlsafe(24) + "\n")
    database = args.data_dir / "requests.sqlite3"
    initialize_database(database)
    handler = partial(PilotHandler, directory=str(ROOT / "frontend"))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        server.database = database
        server.admin_key = key_file.read_text().strip()
        if not server.admin_key:
            raise SystemExit("The local admin key file is empty.")
        print(f"Student: http://127.0.0.1:{server.server_port}/student/", flush=True)
        print(f"Admin: http://127.0.0.1:{server.server_port}/student/admin.html", flush=True)
        print(f"Admin key file: {key_file}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
