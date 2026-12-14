import { getDatabase } from "@netlify/database";
import { readSheet } from "read-excel-file/universal";
import { handleStudentPilot } from "../lib/student-api.mts";

const db = getDatabase();
const SESSION_COOKIE = "signal_session";
const SESSION_SECONDS = 60 * 60 * 12;
const FOLLOW_UP_DELAY_DAYS = 5;
const ALLOWED_STATUSES = new Set(["Not Contacted", "Contacted", "Follow-up Due", "Replied", "Closed"]);

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });

function parseCookies(request: Request) {
  return Object.fromEntries(
    (request.headers.get("cookie") || "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
      }),
  );
}

async function hmac(value: string) {
  const secret = process.env.SIGNAL_SESSION_SECRET;
  if (!secret) throw new Error("SIGNAL_SESSION_SECRET is not configured");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function createSession() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const value = String(expires);
  return `${value}.${await hmac(value)}`;
}

async function hasValidSession(request: Request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !signature || Number(expires) < Math.floor(Date.now() / 1000)) return false;
  const expected = await hmac(expires);
  if (expected.length !== signature.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  }
  return difference === 0;
}

function sessionCookie(value: string, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function csvCell(value: unknown) {
  if (value === null || value === undefined) return "";
  const text = value instanceof Date ? value.toISOString() : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csvResponse(rows: Record<string, unknown>[], filename: string) {
  const columns = [
    "id", "company_id", "company_name", "company_domain", "full_name", "first_name", "last_name",
    "job_title", "role_category", "seniority", "department", "linkedin_url", "work_email", "email_status",
    "city", "country", "location", "source", "source_file", "contact_priority", "lead_score", "lead_priority",
    "lead_segment", "recommended_outreach_angle", "batch_number", "outreach_status", "notes", "imported_at",
  ];
  const body = [columns.join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\n");
  return new Response(body, {
    headers: {
      "Cache-Control": "no-store, private",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename=${filename}`,
    },
  });
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replaceAll("_", " ").replaceAll("-", " ").replace(/\s+/g, " ");
}

function parseCsv(content: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (quoted) {
      if (character === '"' && content[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell.replace(/\r$/, ""));
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  row.push(cell.replace(/\r$/, ""));
  if (row.some((value) => value.trim())) rows.push(row);
  const headers = (rows.shift() || []).map(normalizeHeader);
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() || ""])));
}

function rowsFromSheet(values: unknown[][]) {
  const [headerRow = [], ...dataRows] = values;
  const headers = headerRow.map((value) => normalizeHeader(String(value ?? "")));
  return dataRows
    .filter((row) => row.some((value) => String(value ?? "").trim()))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, String(row[index] ?? "").trim()])));
}

async function parseLeadFile(file: File) {
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "csv") return parseCsv(await file.text());
  if (extension === "xlsx") {
    const sheet = await readSheet(await file.arrayBuffer());
    return rowsFromSheet(sheet as unknown[][]);
  }
  throw new Error("Please upload an Excel (.xlsx) or CSV file.");
}

const aliases: Record<string, string[]> = {
  company_name: ["company name", "company", "organization name", "account name"],
  company_domain: ["company domain", "domain", "website", "company website", "organization website"],
  full_name: ["full name", "name", "person name", "contact name"],
  first_name: ["first name", "first"],
  last_name: ["last name", "last"],
  job_title: ["job title", "title", "current title", "position"],
  seniority: ["seniority", "seniority level", "person seniority"],
  department: ["department", "departments", "person departments"],
  linkedin_url: ["linkedin url", "linkedin", "person linkedin url"],
  work_email: ["work email", "email", "email address", "business email", "professional email"],
  email_status: ["email status", "email confidence", "email verification status"],
  city: ["city", "person city"],
  country: ["country", "person country"],
  location: ["location", "person location"],
  notes: ["notes", "note"],
};

function valueFor(row: Record<string, string>, field: string) {
  return aliases[field].map(normalizeHeader).map((alias) => row[alias]).find(Boolean) || null;
}

function normalizedKey(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

function incrementCount(target: Record<string, number>, value: unknown) {
  const key = String(value ?? "Unknown");
  target[key] = (target[key] || 0) + 1;
}

function normalizeDomain(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    return url.hostname.replace(/^www\./, "").toLowerCase() || null;
  } catch {
    return value.toLowerCase().replace(/^www\./, "").split("/")[0] || null;
  }
}

function segmentFor(titleValue: string) {
  const title = titleValue.toLowerCase();
  const groups: [string, string[]][] = [
    ["Campus/Early Careers", ["university recruiter", "campus recruiter", "early careers", "graduate recruiter", "internship program", "graduate hiring"]],
    ["Recruiting/Talent", ["technical recruiter", "engineering recruiter", "security recruiter", "talent acquisition", "recruitment manager", "human resources", "hr business partner"]],
    ["Technical Manager", ["engineering manager", "software engineering manager", "security engineering manager", "information security manager", "cybersecurity manager", "cloud security manager", "application security manager", "devsecops", "technical lead", "team lead"]],
    ["Founder/Leadership", ["founder", "co-founder", "cto", "vp engineering", "head of engineering", "head of security", "head of talent", "director of engineering"]],
  ];
  return groups.find(([, terms]) => terms.some((term) => title.includes(term)))?.[0] || "General";
}

function contactPriority(titleValue: string) {
  const title = titleValue.toLowerCase();
  if (["university recruiter", "campus recruiter", "early careers", "internship", "graduate"].some((term) => title.includes(term))) return 1;
  if (["technical recruiter", "engineering recruiter", "security recruiter", "talent acquisition", "founder", "co-founder", "cto", "vp engineering", "head of engineering", "head of talent"].some((term) => title.includes(term))) return 2;
  if (["engineering manager", "security manager", "information security", "cybersecurity"].some((term) => title.includes(term))) return 3;
  return 4;
}

function strategyFor(lead: Record<string, string | number | null>) {
  const title = String(lead.job_title || "");
  const segment = segmentFor(title);
  let score = { "Campus/Early Careers": 35, "Recruiting/Talent": 28, "Technical Manager": 24, "Founder/Leadership": 22, General: 8 }[segment] || 8;
  const priority = Number(lead.contact_priority);
  score += priority === 1 ? 12 : priority === 2 ? 9 : priority === 3 ? 5 : 0;
  if (lead.work_email) score += 10;
  if (lead.linkedin_url) score += 8;
  if (String(lead.country || "").toLowerCase() === "india" || String(lead.location || "").toLowerCase().includes("india")) score += 4;
  if (["manager", "director", "head", "owner", "founder", "cxo", "vp"].includes(String(lead.seniority || "").toLowerCase())) score += 4;
  score = Math.min(score, 100);
  const leadPriority = score >= 80 ? "A - Contact First" : score >= 65 ? "B - Strong" : score >= 45 ? "C - Backup" : "D - Low";
  const batch = score >= 80 ? 1 : score >= 65 && ["Campus/Early Careers", "Recruiting/Talent"].includes(segment) ? 2 : score >= 65 ? 3 : score >= 45 ? 4 : 5;
  const angle = segment === "Campus/Early Careers" ? "Ask about internship, graduate, campus, or early-career hiring paths."
    : segment === "Recruiting/Talent" ? "Ask for the right internship or entry-level process and mention target technical fit."
    : segment === "Technical Manager" ? "Lead with software engineering project relevance and ask whether their team takes interns or referrals."
    : segment === "Founder/Leadership" ? "Use a concise founder-style note focused on useful work, speed, and direct internship/project contribution."
    : "Use a concise exploratory note asking for the best hiring or referral path.";
  return { lead_score: score, lead_priority: leadPriority, lead_segment: segment, batch_number: batch, recommended_outreach_angle: angle };
}

function draftCopyFor(lead: Record<string, unknown>) {
  const firstName = String(lead.first_name || lead.full_name || "there").trim().split(/\s+/)[0];
  const company = String(lead.company_name || "your company").trim();
  const title = String(lead.job_title || "your role").trim();
  const segment = String(lead.lead_segment || "General");

  const subject = segment === "Campus/Early Careers" || segment === "Recruiting/Talent"
    ? `Internship inquiry — ${company}`
    : segment === "Technical Manager"
      ? `Software engineering internship — ${company}`
      : `Exploring an internship at ${company}`;

  const body = [
    `Hi ${firstName},`,
    "",
    "My name is Rachit Soni, and I’m currently pursuing a B.Tech in Computer Science Engineering (Cyber Security) at Manipal University Jaipur. Recently, I completed an Information Security internship at LG Electronics. I’m passionate about solving complex data structure problems and building cybersecurity and networking projects.",
    "",
    `I came across your work as ${title} at ${company} and wanted to reach out. I have been building software projects with a focus on reliable systems and practical security, and I wanted to ask whether your team considers interns or project contributors.`,
    "",
    "If there is a suitable person or process I should contact, I would really appreciate your guidance. I would be happy to share a concise resume and a few relevant projects.",
    "",
    "Kind regards,",
    "Rachit Soni",
    "B.Tech CSE (Cyber Security)",
    "Manipal University Jaipur",
    "Email: rachitsoni.work@gmail.com",
    "Phone: +91-8130637002",
    "LinkedIn: https://www.linkedin.com/in/rachit-soni-062907164/",
  ].join("\n");

  return { subject, body };
}

function followUpCopyFor(lead: Record<string, unknown>) {
  const firstName = String(lead.first_name || lead.full_name || "there").trim().split(/\s+/)[0];
  const company = String(lead.company_name || "your company").trim();
  const originalSubject = String(lead.subject || `Internship inquiry — ${company}`).trim();
  const subject = /^re:/i.test(originalSubject) ? originalSubject : `Re: ${originalSubject}`;
  const body = [
    `Hi ${firstName},`,
    "",
    `Just following up on my earlier note about internship opportunities at ${company}. I remain very interested in learning whether there might be a suitable team or application route.`,
    "",
    "I know things get busy, so even a quick pointer to the right person or process would be genuinely helpful.",
    "",
    "Best,",
    "Rachit Soni",
  ].join("\n");

  return { subject, body };
}

async function listEmailDrafts() {
  const [drafts, summary] = await Promise.all([
    db.sql`SELECT
      d.id, d.lead_id, d.subject, d.body, d.status, d.opened_in_gmail_at, d.sent_at,
      d.created_at, d.updated_at, l.full_name, l.first_name, l.job_title, l.company_name,
      l.work_email, l.lead_score, l.lead_priority, l.lead_segment, l.batch_number,
      l.outreach_status
    FROM email_drafts d
    JOIN lead_contacts l ON l.id = d.lead_id
    ORDER BY
      CASE d.status WHEN 'Opened' THEN 1 WHEN 'Ready' THEN 2 WHEN 'Sent' THEN 3 ELSE 4 END,
      l.lead_score DESC, d.updated_at DESC
    LIMIT 100`,
    db.sql`SELECT
      COUNT(*) FILTER (WHERE status = 'Ready')::int AS ready,
      COUNT(*) FILTER (WHERE status = 'Opened')::int AS opened,
      COUNT(*) FILTER (WHERE status = 'Sent')::int AS sent,
      COUNT(*) FILTER (WHERE status = 'Skipped')::int AS skipped,
      COUNT(*) FILTER (WHERE sent_at >= DATE_TRUNC('day', NOW()))::int AS sent_today
    FROM email_drafts`,
  ]);
  return {
    drafts,
    summary: summary[0] || { ready: 0, opened: 0, sent: 0, skipped: 0, sent_today: 0 },
  };
}

async function listEmailFollowUps() {
  const [rows, summary] = await Promise.all([
    db.sql`SELECT
      d.id, d.lead_id, d.subject, d.follow_up_subject, d.follow_up_body,
      d.follow_up_opened_at, d.sent_at,
      l.full_name, l.first_name, l.job_title, l.company_name, l.work_email,
      l.lead_score, l.lead_priority, l.lead_segment, l.batch_number,
      FLOOR(EXTRACT(EPOCH FROM (NOW() - d.sent_at)) / 86400)::int AS days_since_sent
    FROM email_drafts d
    JOIN lead_contacts l ON l.id = d.lead_id
    WHERE d.status = 'Sent'
      AND d.sent_at <= NOW() - INTERVAL '5 days'
      AND d.follow_up_sent_at IS NULL
      AND d.follow_up_skipped_at IS NULL
      AND l.outreach_status NOT IN ('Replied', 'Closed')
    ORDER BY d.sent_at ASC, l.lead_score DESC
    LIMIT 100`,
    db.sql`SELECT
      COUNT(*) FILTER (
        WHERE d.status = 'Sent'
          AND d.sent_at <= NOW() - INTERVAL '5 days'
          AND d.follow_up_sent_at IS NULL
          AND d.follow_up_skipped_at IS NULL
          AND l.outreach_status NOT IN ('Replied', 'Closed')
      )::int AS due,
      COUNT(*) FILTER (
        WHERE d.status = 'Sent'
          AND d.sent_at > NOW() - INTERVAL '5 days'
          AND d.follow_up_sent_at IS NULL
          AND d.follow_up_skipped_at IS NULL
          AND l.outreach_status NOT IN ('Replied', 'Closed')
      )::int AS upcoming,
      COUNT(*) FILTER (WHERE d.follow_up_sent_at IS NOT NULL)::int AS sent,
      COUNT(*) FILTER (WHERE d.follow_up_skipped_at IS NOT NULL)::int AS skipped
    FROM email_drafts d
    JOIN lead_contacts l ON l.id = d.lead_id`,
  ]);

  const followUps = rows.map((row) => {
    const copy = followUpCopyFor(row);
    return {
      ...row,
      follow_up_subject: row.follow_up_subject || copy.subject,
      follow_up_body: row.follow_up_body || copy.body,
      follow_up_status: row.follow_up_opened_at ? "Opened" : "Due",
    };
  });

  return {
    follow_ups: followUps,
    delay_days: FOLLOW_UP_DELAY_DAYS,
    summary: summary[0] || { due: 0, upcoming: 0, sent: 0, skipped: 0 },
  };
}

async function generateEmailDrafts(request: Request) {
  const body = await request.json().catch(() => ({}));
  const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 20);
  const requestedBatch = body.batch_number === null || body.batch_number === undefined || body.batch_number === ""
    ? null
    : Number(body.batch_number);
  if (requestedBatch !== null && (!Number.isInteger(requestedBatch) || requestedBatch < 1 || requestedBatch > 5)) {
    return json({ detail: "Batch must be between 1 and 5." }, 400);
  }

  const candidates = requestedBatch === null
    ? await db.sql`SELECT l.* FROM lead_contacts l
      LEFT JOIN email_drafts d ON d.lead_id = l.id
      WHERE d.id IS NULL AND l.outreach_status = 'Not Contacted'
        AND l.work_email IS NOT NULL AND l.work_email <> ''
      ORDER BY l.batch_number ASC NULLS LAST, l.lead_score DESC,
        CASE WHEN LOWER(COALESCE(l.email_status, '')) = 'verified' THEN 0 ELSE 1 END,
        l.contact_priority ASC, l.company_name ASC
      LIMIT ${limit}`
    : await db.sql`SELECT l.* FROM lead_contacts l
      LEFT JOIN email_drafts d ON d.lead_id = l.id
      WHERE d.id IS NULL AND l.outreach_status = 'Not Contacted'
        AND l.work_email IS NOT NULL AND l.work_email <> ''
        AND l.batch_number = ${requestedBatch}
      ORDER BY l.lead_score DESC,
        CASE WHEN LOWER(COALESCE(l.email_status, '')) = 'verified' THEN 0 ELSE 1 END,
        l.contact_priority ASC, l.company_name ASC
      LIMIT ${limit}`;

  const drafts = candidates.map((lead) => ({
    lead_id: Number(lead.id),
    ...draftCopyFor(lead),
    status: "Ready",
  }));

  if (drafts.length) {
    const payload = JSON.stringify(drafts);
    await db.sql`INSERT INTO email_drafts (lead_id, subject, body, status)
      SELECT lead_id, subject, body, status
      FROM jsonb_to_recordset(${payload}::jsonb) AS imported(
        lead_id integer, subject text, body text, status text
      )
      ON CONFLICT (lead_id) DO NOTHING`;
  }

  return json({ created: drafts.length, batch_number: requestedBatch, limit });
}

async function updateEmailDraft(request: Request, draftId: number) {
  const body = await request.json().catch(() => ({}));
  const subject = String(body.subject || "").trim();
  const message = String(body.body || "").trim();
  if (!subject || !message) return json({ detail: "A subject and message are required." }, 400);
  if (subject.length > 500) return json({ detail: "The subject is too long." }, 400);
  const rows = await db.sql`UPDATE email_drafts
    SET subject = ${subject}, body = ${message}, updated_at = NOW()
    WHERE id = ${draftId}
    RETURNING *`;
  return rows[0] ? json(rows[0]) : json({ detail: "Draft not found." }, 404);
}

async function updateEmailDraftStatus(draftId: number, action: string) {
  const status = action === "opened" ? "Opened" : action === "sent" ? "Sent" : action === "skip" ? "Skipped" : null;
  if (!status) return json({ detail: "Unknown draft action." }, 400);
  const rows = action === "opened"
    ? await db.sql`UPDATE email_drafts SET status = 'Opened', opened_in_gmail_at = NOW(), updated_at = NOW()
      WHERE id = ${draftId} AND status <> 'Sent' RETURNING *`
    : action === "sent"
      ? await db.sql`UPDATE email_drafts SET status = 'Sent', sent_at = COALESCE(sent_at, NOW()), updated_at = NOW()
        WHERE id = ${draftId} RETURNING *`
      : await db.sql`UPDATE email_drafts SET status = 'Skipped', updated_at = NOW()
        WHERE id = ${draftId} AND status <> 'Sent' RETURNING *`;
  const draft = rows[0];
  if (!draft) return json({ detail: "Draft not found or already sent." }, 404);
  if (action === "sent") {
    await db.sql`UPDATE lead_contacts SET outreach_status = 'Contacted', updated_at = NOW()
      WHERE id = ${draft.lead_id} AND outreach_status NOT IN ('Replied', 'Closed')`;
  }
  return json(draft);
}

async function updateEmailFollowUp(request: Request, draftId: number) {
  const body = await request.json().catch(() => ({}));
  const subject = String(body.subject || "").trim();
  const message = String(body.body || "").trim();
  if (!subject || !message) return json({ detail: "A subject and follow-up message are required." }, 400);
  if (subject.length > 500) return json({ detail: "The follow-up subject is too long." }, 400);
  const rows = await db.sql`UPDATE email_drafts d
    SET follow_up_subject = ${subject}, follow_up_body = ${message}, updated_at = NOW()
    WHERE d.id = ${draftId}
      AND d.status = 'Sent'
      AND d.sent_at <= NOW() - INTERVAL '5 days'
      AND d.follow_up_sent_at IS NULL
      AND d.follow_up_skipped_at IS NULL
      AND EXISTS (
        SELECT 1 FROM lead_contacts l
        WHERE l.id = d.lead_id AND l.outreach_status NOT IN ('Replied', 'Closed')
      )
    RETURNING d.*`;
  return rows[0] ? json(rows[0]) : json({ detail: "Follow-up is not due or is already completed." }, 404);
}

async function updateEmailFollowUpStatus(draftId: number, action: string) {
  const rows = action === "opened"
    ? await db.sql`UPDATE email_drafts d
      SET follow_up_opened_at = NOW(), updated_at = NOW()
      WHERE d.id = ${draftId}
        AND d.status = 'Sent'
        AND d.sent_at <= NOW() - INTERVAL '5 days'
        AND d.follow_up_sent_at IS NULL
        AND d.follow_up_skipped_at IS NULL
        AND EXISTS (
          SELECT 1 FROM lead_contacts l
          WHERE l.id = d.lead_id AND l.outreach_status NOT IN ('Replied', 'Closed')
        )
      RETURNING d.*`
    : action === "sent"
      ? await db.sql`UPDATE email_drafts d
        SET follow_up_sent_at = NOW(), updated_at = NOW()
        WHERE d.id = ${draftId}
          AND d.status = 'Sent'
          AND d.sent_at <= NOW() - INTERVAL '5 days'
          AND d.follow_up_sent_at IS NULL
          AND d.follow_up_skipped_at IS NULL
          AND EXISTS (
            SELECT 1 FROM lead_contacts l
            WHERE l.id = d.lead_id AND l.outreach_status NOT IN ('Replied', 'Closed')
          )
        RETURNING d.*`
      : action === "skip"
        ? await db.sql`UPDATE email_drafts d
          SET follow_up_skipped_at = NOW(), updated_at = NOW()
          WHERE d.id = ${draftId}
            AND d.status = 'Sent'
            AND d.sent_at <= NOW() - INTERVAL '5 days'
            AND d.follow_up_sent_at IS NULL
            AND d.follow_up_skipped_at IS NULL
            AND EXISTS (
              SELECT 1 FROM lead_contacts l
              WHERE l.id = d.lead_id AND l.outreach_status NOT IN ('Replied', 'Closed')
            )
          RETURNING d.*`
        : [];
  const followUp = rows[0];
  if (!followUp) return json({ detail: "Follow-up not found, not due, or already completed." }, 404);
  if (action === "sent") {
    await db.sql`UPDATE lead_contacts SET outreach_status = 'Contacted', updated_at = NOW()
      WHERE id = ${followUp.lead_id} AND outreach_status NOT IN ('Replied', 'Closed')`;
  }
  return json(followUp);
}

async function listLeads() {
  return db.sql`SELECT * FROM lead_contacts ORDER BY batch_number ASC NULLS LAST, lead_score DESC, contact_priority ASC, company_name ASC`;
}

async function listLeadSummaries() {
  return db.sql`SELECT
    id, company_name, full_name, job_title, city, country, lead_score, lead_priority,
    lead_segment, batch_number, outreach_status
    FROM lead_contacts
    ORDER BY batch_number ASC NULLS LAST, lead_score DESC, contact_priority ASC, company_name ASC`;
}

async function listLeadPage(url: URL) {
  const page = Math.max(Number(url.searchParams.get("page")) || 1, 1);
  const pageSize = Math.min(Math.max(Number(url.searchParams.get("page_size")) || 20, 1), 50);
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();
  const searchPattern = `%${search}%`;
  const batchValue = url.searchParams.get("batch");
  const batch = batchValue && batchValue !== "all" ? Number(batchValue) : null;
  const statusValue = url.searchParams.get("status");
  const status = statusValue && statusValue !== "all" ? statusValue : null;
  const priorityValue = url.searchParams.get("priority");
  const priority = priorityValue && priorityValue !== "all" ? priorityValue : null;
  const offset = (page - 1) * pageSize;

  if (batch !== null && (!Number.isInteger(batch) || batch < 1 || batch > 5)) {
    return { items: [], total: 0, page, page_size: pageSize, pages: 0 };
  }

  const rows = await db.sql`WITH filtered AS (
    SELECT
      id, company_name, full_name, job_title, city, country, lead_score, lead_priority,
      lead_segment, batch_number, outreach_status, contact_priority
    FROM lead_contacts
    WHERE (${search}::text = '' OR LOWER(CONCAT_WS(' ', full_name, job_title, company_name)) LIKE ${searchPattern})
      AND (${batch}::int IS NULL OR batch_number = ${batch})
      AND (${status}::text IS NULL OR outreach_status = ${status})
      AND (${priority}::text IS NULL OR lead_priority = ${priority})
  ), paged AS (
    SELECT * FROM filtered
    ORDER BY batch_number ASC NULLS LAST, lead_score DESC, contact_priority ASC, company_name ASC
    LIMIT ${pageSize} OFFSET ${offset}
  )
  SELECT
    COALESCE(JSONB_AGG(TO_JSONB(paged) - 'contact_priority'), '[]'::jsonb) AS items,
    (SELECT COUNT(*)::int FROM filtered) AS total
  FROM paged`;

  const result = rows[0] || { items: [], total: 0 };
  const total = Number(result.total || 0);
  return {
    items: result.items || [],
    total,
    page,
    page_size: pageSize,
    pages: Math.ceil(total / pageSize),
  };
}

async function strategySummary() {
  const [totals, priorities, segments, batches] = await Promise.all([
    db.sql`SELECT COUNT(*)::int AS total_leads,
      COUNT(*) FILTER (WHERE company_id IS NOT NULL)::int AS matched_to_companies,
      COUNT(*) FILTER (WHERE work_email IS NOT NULL AND work_email <> '')::int AS with_email,
      COUNT(*) FILTER (WHERE linkedin_url IS NOT NULL AND linkedin_url <> '')::int AS with_linkedin,
      COUNT(*) FILTER (WHERE outreach_status = 'Not Contacted')::int AS not_contacted
      FROM lead_contacts`,
    db.sql`SELECT lead_priority, COUNT(*)::int AS count FROM lead_contacts GROUP BY lead_priority`,
    db.sql`SELECT lead_segment, COUNT(*)::int AS count FROM lead_contacts GROUP BY lead_segment`,
    db.sql`SELECT batch_number, COUNT(*)::int AS count FROM lead_contacts GROUP BY batch_number`,
  ]);
  return {
    ...(totals[0] || { total_leads: 0, matched_to_companies: 0, with_email: 0, with_linkedin: 0, not_contacted: 0 }),
    by_priority: Object.fromEntries(priorities.map((row) => [row.lead_priority, row.count])),
    by_segment: Object.fromEntries(segments.map((row) => [row.lead_segment, row.count])),
    by_batch: Object.fromEntries(batches.map((row) => [String(row.batch_number || "unbatched"), row.count])),
  };
}

async function importLeads(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) return json({ detail: "Please choose an Excel (.xlsx) or CSV file." }, 400);

  let rows: Record<string, string>[];
  try {
    rows = await parseLeadFile(file);
  } catch (error) {
    return json({ detail: error instanceof Error ? error.message : "The spreadsheet could not be read." }, 400);
  }
  if (!rows.length) return json({ detail: "No lead rows were found in this file." }, 400);

  const existingRows = await db.sql`SELECT linkedin_url, work_email, full_name, company_name, job_title FROM lead_contacts`;
  const linkedInKeys = new Set(existingRows.map((row) => normalizedKey(row.linkedin_url)).filter(Boolean));
  const emailNameKeys = new Set(existingRows
    .filter((row) => row.work_email)
    .map((row) => `${normalizedKey(row.work_email)}|${normalizedKey(row.full_name)}`));
  const identityKeys = new Set(existingRows.map((row) =>
    `${normalizedKey(row.company_name)}|${normalizedKey(row.full_name)}|${normalizedKey(row.job_title)}`,
  ));

  const leads: Record<string, string | number | null>[] = [];
  let skipped = 0;
  let duplicates = 0;
  const errors: string[] = [];
  const byPriority: Record<string, number> = {};
  const bySegment: Record<string, number> = {};
  const byBatch: Record<string, number> = {};

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const firstName = valueFor(row, "first_name");
    const lastName = valueFor(row, "last_name");
    const fullName = valueFor(row, "full_name") || [firstName, lastName].filter(Boolean).join(" ");
    const companyName = valueFor(row, "company_name");
    const jobTitle = valueFor(row, "job_title");
    if (!companyName || !fullName || !jobTitle) {
      skipped += 1;
      if (errors.length < 50) errors.push(`Row ${index + 2}: missing company, name, or title.`);
      continue;
    }
    const workEmail = valueFor(row, "work_email");
    const linkedIn = valueFor(row, "linkedin_url");
    const linkedInKey = normalizedKey(linkedIn);
    const emailNameKey = workEmail ? `${normalizedKey(workEmail)}|${normalizedKey(fullName)}` : "";
    const identityKey = `${normalizedKey(companyName)}|${normalizedKey(fullName)}|${normalizedKey(jobTitle)}`;
    if ((linkedInKey && linkedInKeys.has(linkedInKey)) ||
        (emailNameKey && emailNameKeys.has(emailNameKey)) || identityKeys.has(identityKey)) {
      skipped += 1;
      duplicates += 1;
      continue;
    }
    const lead: Record<string, string | number | null> = {
      company_name: companyName,
      company_domain: normalizeDomain(valueFor(row, "company_domain")),
      full_name: fullName,
      first_name: firstName || fullName.split(/\s+/)[0],
      last_name: lastName || fullName.split(/\s+/).slice(1).join(" ") || null,
      job_title: jobTitle,
      role_category: /recruiter|talent|hiring|human resources|\bhr\b|internship|graduate/i.test(jobTitle) ? "Recruitment" : /founder|co-founder|cto|vp engineering|head of/i.test(jobTitle) ? "Startup/Leadership" : "Technical",
      seniority: valueFor(row, "seniority"),
      department: valueFor(row, "department"),
      linkedin_url: linkedIn,
      work_email: workEmail,
      email_status: valueFor(row, "email_status"),
      city: valueFor(row, "city"),
      country: valueFor(row, "country"),
      location: valueFor(row, "location"),
      contact_priority: contactPriority(jobTitle),
      notes: valueFor(row, "notes"),
    };
    const strategy = strategyFor(lead);
    leads.push({
      ...lead,
      source: "Boomerang/Apollo",
      source_file: file.name,
      ...strategy,
      outreach_status: "Not Contacted",
    });
    if (linkedInKey) linkedInKeys.add(linkedInKey);
    if (emailNameKey) emailNameKeys.add(emailNameKey);
    identityKeys.add(identityKey);
    incrementCount(byPriority, strategy.lead_priority);
    incrementCount(bySegment, strategy.lead_segment);
    incrementCount(byBatch, strategy.batch_number);
  }

  if (!leads.length && !duplicates) {
    return json({
      detail: "No usable leads were found. The sheet needs Company Name, First/Last Name (or Full Name), and Title columns.",
      errors,
    }, 400);
  }

  const chunkSize = 200;
  for (let offset = 0; offset < leads.length; offset += chunkSize) {
    const payload = JSON.stringify(leads.slice(offset, offset + chunkSize));
    await db.sql`INSERT INTO lead_contacts (
      company_name, company_domain, full_name, first_name, last_name, job_title, role_category, seniority,
      department, linkedin_url, work_email, email_status, city, country, location, source, source_file,
      contact_priority, lead_score, lead_priority, lead_segment, recommended_outreach_angle, batch_number,
      outreach_status, notes
    ) SELECT
      company_name, company_domain, full_name, first_name, last_name, job_title, role_category, seniority,
      department, linkedin_url, work_email, email_status, city, country, location, source, source_file,
      contact_priority, lead_score, lead_priority, lead_segment, recommended_outreach_angle, batch_number,
      outreach_status, notes
    FROM jsonb_to_recordset(${payload}::jsonb) AS imported(
      company_name text, company_domain text, full_name text, first_name text, last_name text,
      job_title text, role_category text, seniority text, department text, linkedin_url text,
      work_email text, email_status text, city text, country text, location text, source text,
      source_file text, contact_priority integer, lead_score integer, lead_priority text,
      lead_segment text, recommended_outreach_angle text, batch_number integer,
      outreach_status text, notes text
    )`;
  }

  return json({
    created: leads.length,
    skipped,
    duplicates,
    matched_to_companies: 0,
    unmatched_companies: leads.length,
    by_priority: byPriority,
    by_segment: bySegment,
    by_batch: byBatch,
    errors,
  });
}

export default async (request: Request, context?: { ip?: string }) => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";

  if (path.startsWith("/student-pilot/")) {
    return handleStudentPilot(request, path.slice("/student-pilot".length), db,
      () => hasValidSession(request), context?.ip || "unknown", process.env.SIGNAL_SESSION_SECRET);
  }

  if (path === "/auth/login" && request.method === "POST") {
    const { password } = await request.json().catch(() => ({ password: "" }));
    if (!process.env.SIGNAL_ACCESS_PASSWORD || password !== process.env.SIGNAL_ACCESS_PASSWORD) {
      return json({ detail: "Incorrect password." }, 401);
    }
    return json({ authenticated: true }, 200, { "Set-Cookie": sessionCookie(await createSession()) });
  }
  if (path === "/auth/logout" && request.method === "POST") {
    return json({ authenticated: false }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  if (path === "/auth/session") {
    return json({ authenticated: await hasValidSession(request) }, (await hasValidSession(request)) ? 200 : 401);
  }
  if (!(await hasValidSession(request))) return json({ detail: "Authentication required." }, 401);

  if (path === "/health") return json({ status: "ok" });
  if (path === "/leads/strategy/summary" && request.method === "GET") return json(await strategySummary());
  if (path === "/leads/strategy/recalculate" && request.method === "POST") {
    const count = await db.sql`SELECT COUNT(*)::int AS updated FROM lead_contacts`;
    return json(count[0] || { updated: 0 });
  }
  if (path === "/email/drafts" && request.method === "GET") return json(await listEmailDrafts());
  if (path === "/email/drafts/generate" && request.method === "POST") return generateEmailDrafts(request);
  if (path === "/email/follow-ups" && request.method === "GET") return json(await listEmailFollowUps());
  const followUpMatch = path.match(/^\/email\/follow-ups\/(\d+)$/);
  if (followUpMatch && request.method === "PUT") return updateEmailFollowUp(request, Number(followUpMatch[1]));
  const followUpActionMatch = path.match(/^\/email\/follow-ups\/(\d+)\/(opened|sent|skip)$/);
  if (followUpActionMatch && request.method === "POST") {
    return updateEmailFollowUpStatus(Number(followUpActionMatch[1]), followUpActionMatch[2]);
  }
  const draftMatch = path.match(/^\/email\/drafts\/(\d+)$/);
  if (draftMatch && request.method === "PUT") return updateEmailDraft(request, Number(draftMatch[1]));
  const draftActionMatch = path.match(/^\/email\/drafts\/(\d+)\/(opened|sent|skip)$/);
  if (draftActionMatch && request.method === "POST") {
    return updateEmailDraftStatus(Number(draftActionMatch[1]), draftActionMatch[2]);
  }
  if (path === "/leads/import/csv" && request.method === "POST") return importLeads(request);
  if (path === "/leads/export/csv" && request.method === "GET") return csvResponse(await listLeads(), "lead_contacts.csv");
  const batchExport = path.match(/^\/leads\/export\/batch\/(\d+)\/csv$/);
  if (batchExport && request.method === "GET") {
    const batchNumber = Number(batchExport[1]);
    const leads = await db.sql`SELECT * FROM lead_contacts WHERE batch_number = ${batchNumber} ORDER BY lead_score DESC, contact_priority ASC, company_name ASC`;
    return csvResponse(leads, `lead_batch_${batchNumber}.csv`);
  }
  if (path === "/leads/page" && request.method === "GET") return json(await listLeadPage(url));
  if ((path === "/leads" || path === "/leads/") && request.method === "GET") return json(await listLeadSummaries());
  const leadMatch = path.match(/^\/leads\/(\d+)$/);
  if (leadMatch && request.method === "GET") {
    const rows = await db.sql`SELECT * FROM lead_contacts WHERE id = ${Number(leadMatch[1])} LIMIT 1`;
    return rows[0] ? json(rows[0]) : json({ detail: "Lead contact not found." }, 404);
  }
  if (leadMatch && request.method === "PUT") {
    const id = Number(leadMatch[1]);
    const body = await request.json();
    if (!ALLOWED_STATUSES.has(body.outreach_status)) return json({ detail: "Invalid outreach status." }, 400);
    const rows = await db.sql`UPDATE lead_contacts SET outreach_status = ${body.outreach_status}, updated_at = NOW() WHERE id = ${id} RETURNING *`;
    return rows[0] ? json(rows[0]) : json({ detail: "Lead contact not found." }, 404);
  }
  return json({ detail: "Not found." }, 404);
};

export const config = {
  path: "/api/*",
};
