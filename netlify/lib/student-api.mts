import { createHash, createHmac, randomBytes } from "node:crypto";
import { getDatabase } from "@netlify/database";
import { discoverOpportunities, pilotDate } from "./student-discovery.mts";

const REQUEST_FIELDS = { role: 100, location: 100, availability: 80, skills: 400 };
const MATCH_FIELDS = {
  company: 100, reason: 600, apply_url: 1000, draft: 2500,
  source_url: 1000, checked_on: 10, recruiting_email: 254,
};

type Db = ReturnType<typeof getDatabase>;
type Row = Record<string, unknown>;
type Search = typeof discoverOpportunities;

class PilotError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function fields<T extends Record<string, number>>(
  request: Request, limits: T, optional: Array<keyof T>,
): Promise<Record<keyof T, string>> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new PilotError(415, "Send JSON for this request.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new PilotError(400, "Expected a JSON object.");
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 24_000) {
      await reader.cancel();
      throw new PilotError(413, "Request is too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  const input = JSON.parse(text);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new PilotError(400, "Expected a JSON object.");
  }
  const cleaned = {} as Record<keyof T, string>;
  for (const name in limits) {
    const value = typeof input[name] === "string" ? input[name].trim() : "";
    if (value.length > limits[name] || (!value && !optional.includes(name))) {
      throw new PilotError(400, `Check the ${name.replaceAll("_", " ")} field.`);
    }
    cleaned[name] = value;
  }
  return cleaned;
}

function validURL(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !/[\s\\]/.test(value);
  } catch { return false; }
}

function record(row: Row, admin = false) {
  return {
    id: row.id, role: row.role, location: row.location, availability: row.availability, skills: row.skills,
    created_at: row.created_at, published_at: row.published_at,
    status: row.published_at ? "Ready" : "Submitted",
    matches: admin || row.published_at ? row.matches : [],
  };
}

export async function handleStudentPilot(
  request: Request, path: string, db: Db, authorizeAdmin: () => Promise<boolean>,
  ip: string, secret: string | undefined, discover: Search = discoverOpportunities,
) {
  try {
    if (request.method === "POST") {
      const origin = request.headers.get("origin");
      if (origin && origin !== new URL(request.url).origin) throw new PilotError(403, "Open the form on the Signal website.");
    }
    if (request.method === "GET" && path === "/mode") return reply({ admin: "session" });
    if (request.method === "POST" && path === "/requests") {
      if (!secret) throw new PilotError(503, "Student requests are unavailable.");
      const input = await fields(request, REQUEST_FIELDS, ["skills"]);
      const token = randomBytes(32).toString("base64url");
      const identity = createHmac("sha256", secret).update(`student-pilot:${ip}`).digest("hex");
      const rows = await db.sql`
        WITH quota AS (
          INSERT INTO signal_student_request_limits (identity_hash, window_start, submissions)
          VALUES (${identity}, date_trunc('hour', now()), 1)
          ON CONFLICT (identity_hash, window_start) DO UPDATE SET submissions = signal_student_request_limits.submissions + 1
            WHERE signal_student_request_limits.submissions < 8
          RETURNING 1
        )
        INSERT INTO signal_student_requests (token_hash, role, location, availability, skills)
        SELECT ${hash(token)}, ${input.role}, ${input.location}, ${input.availability}, ${input.skills} FROM quota
        RETURNING *`;
      if (!rows[0]) throw new PilotError(429, "The hourly request limit has been reached. Try again later.");
      return reply({ token, request: record(rows[0]) }, 201);
    }
    if (request.method === "GET" && path === "/request") {
      const token = /^Bearer ([\w-]{43})$/.exec(request.headers.get("authorization") || "")?.[1];
      const rows = token ? await db.sql`SELECT * FROM signal_student_requests WHERE token_hash = ${hash(token)}` : [];
      if (!rows[0]) throw new PilotError(404, "No request found for this browser’s access key.");
      return reply(record(rows[0]));
    }
    if (path.startsWith("/admin/")) {
      if (!(await authorizeAdmin())) throw new PilotError(401, "Sign in with the Signal workspace password.");
      if (request.method === "GET" && path === "/admin/requests") {
        const rows = await db.sql`SELECT * FROM signal_student_requests ORDER BY id DESC LIMIT 100`;
        return reply(rows.map(row => record(row, true)));
      }
      const action = /^\/admin\/requests\/(\d{1,10})\/(opportunities|matches|publish)$/.exec(path);
      if (!action) throw new PilotError(404, "This endpoint does not exist.");
      const id = Number(action[1]);
      if (id > 2147483647) throw new PilotError(404, "Request not found.");
      const [row] = await db.sql`SELECT * FROM signal_student_requests WHERE id = ${id}`;
      if (!row) throw new PilotError(404, "Request not found.");
      if (request.method === "GET" && action[2] === "opportunities") {
        return reply(await discover({ role: String(row.role), location: String(row.location),
          availability: String(row.availability), skills: String(row.skills) }));
      }
      if (request.method === "POST" && action[2] === "matches") {
        const match = await fields(request, MATCH_FIELDS, ["draft", "recruiting_email"]);
        if (!validURL(match.source_url) || !validURL(match.apply_url)) throw new PilotError(400, "Enter valid web links.");
        const checked = Date.parse(match.checked_on);
        if (!Number.isFinite(checked) || new Date(checked).toISOString().slice(0, 10) !== match.checked_on || match.checked_on > pilotDate()) {
          throw new PilotError(400, "Enter a valid checked date, today or earlier.");
        }
        if (match.recruiting_email && !/^[a-z0-9][a-z0-9._+%-]*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(match.recruiting_email)) {
          throw new PilotError(400, "Enter a valid recruiting email address.");
        }
        const [updated] = await db.sql`UPDATE signal_student_requests
          SET matches = matches || ${JSON.stringify([match])}::jsonb
          WHERE id = ${id} AND published_at IS NULL AND jsonb_array_length(matches) < 30 RETURNING *`;
        if (!updated) throw new PilotError(409, "The shortlist is published or has reached 30 matches.");
        return reply(record(updated, true), 201);
      }
      if (request.method === "POST" && action[2] === "publish") {
        const [updated] = await db.sql`UPDATE signal_student_requests
          SET published_at = COALESCE(published_at, now())
          WHERE id = ${id} AND jsonb_array_length(matches) > 0 RETURNING *`;
        if (!updated) throw new PilotError(409, "Add at least one match before publishing.");
        return reply(record(updated, true));
      }
    }
    throw new PilotError(404, "This endpoint does not exist.");
  } catch (error) {
    if (error instanceof PilotError) return reply({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return reply({ error: "Invalid JSON." }, 400);
    console.error("Signal student API failed", (error as Error).name);
    return reply({ error: "The student service is temporarily unavailable." }, 503);
  }
}
