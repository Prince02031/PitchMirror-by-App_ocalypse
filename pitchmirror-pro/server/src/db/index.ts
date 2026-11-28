import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const dbPath = process.env.DB_PATH ?? resolve(process.cwd(), "data", "pitchmirror.db");
mkdirSync(dirname(dbPath), { recursive: true });

const rawDb = new DatabaseSync(dbPath);
rawDb.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

interface PreparedStmt {
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
}

function bindParams(params: unknown[]): SQLInputValue[] {
  return params.map((p) => (p === undefined ? null : p)) as SQLInputValue[];
}

export const db = {
  exec(sql: string) {
    return rawDb.exec(sql);
  },
  prepare(sql: string): PreparedStmt {
    const stmt = rawDb.prepare(sql);
    return {
      get: (...params: unknown[]) => stmt.get(...bindParams(params)),
      all: (...params: unknown[]) => stmt.all(...bindParams(params)),
      run: (...params: unknown[]) => stmt.run(...bindParams(params)),
    };
  },
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  msisdn TEXT NOT NULL UNIQUE,
  otp_verified INTEGER NOT NULL DEFAULT 0,
  sub_status TEXT NOT NULL DEFAULT 'UNREGISTERED',
  sub_expires_at TEXT,
  sub_confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otps (
  key TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  vision_summary_json TEXT,
  scheduled_interview_at TEXT,
  sms_reminder_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  unlocked INTEGER NOT NULL DEFAULT 0,
  readiness_score INTEGER,
  ielts_band_json TEXT,
  report_json TEXT NOT NULL,
  share_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  external_trx_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  report_id TEXT REFERENCES reports(id),
  amount_bdt INTEGER NOT NULL,
  correlator TEXT,
  internal_trx_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','OTP_SENT','VERIFIED','SETTLED','PARTIAL','FAILED','UNKNOWN')),
  simulated INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER,
  balance_due INTEGER,
  last_notification_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions(status, updated_at);

CREATE TABLE IF NOT EXISTS cohorts (
  id TEXT PRIMARY KEY,
  creator_name TEXT NOT NULL,
  org_name TEXT NOT NULL,
  question_text TEXT NOT NULL,
  track TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  invited INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS candidates (
  id TEXT PRIMARY KEY,
  msisdn TEXT NOT NULL,
  track TEXT NOT NULL,
  readiness INTEGER NOT NULL,
  wpm INTEGER NOT NULL,
  fillers INTEGER NOT NULL,
  ielts REAL NOT NULL,
  gaze INTEGER NOT NULL,
  carrier_verified INTEGER NOT NULL DEFAULT 1,
  cohort_id TEXT REFERENCES cohorts(id)
);

CREATE TABLE IF NOT EXISTS mentor_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id TEXT NOT NULL REFERENCES reports(id),
  sender_msisdn TEXT NOT NULL,
  tip_text TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL,
  direction TEXT NOT NULL,
  masked_payload_json TEXT NOT NULL,
  status_code TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS consent_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  wording TEXT NOT NULL,
  amount_bdt INTEGER,
  channel TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sms_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  direction TEXT NOT NULL,
  peer TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL,
  request_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ussd_sessions (
  session_id TEXT PRIMARY KEY,
  msisdn TEXT NOT NULL,
  node TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_dedupe (
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

try {
  db.exec("ALTER TABLE sms_log ADD COLUMN request_id TEXT");
} catch {
  // Column already exists on fresh or migrated DBs
}

export interface UserRow {
  id: number;
  msisdn: string;
  otp_verified: number;
  sub_status: string;
  sub_expires_at: string | null;
  sub_confirmed_at: string | null;
  created_at: string;
}

export interface ReportRow {
  id: string;
  session_id: string;
  user_id: number;
  unlocked: number;
  readiness_score: number | null;
  ielts_band_json: string | null;
  report_json: string;
  share_code: string;
  created_at: string;
}

export interface TxRow {
  external_trx_id: string;
  user_id: number;
  report_id: string | null;
  amount_bdt: number;
  correlator: string | null;
  internal_trx_id: string | null;
  status: string;
  simulated: number;
  paid_amount: number | null;
  balance_due: number | null;
  last_notification_at: string | null;
  updated_at: string;
}

export function ensureUser(msisdn: string): UserRow {
  const existing = db.prepare("SELECT * FROM users WHERE msisdn = ?").get(msisdn) as
    | UserRow
    | undefined;
  if (existing) return existing;
  db.prepare("INSERT INTO users (msisdn) VALUES (?)").run(msisdn);
  return db.prepare("SELECT * FROM users WHERE msisdn = ?").get(msisdn) as UserRow;
}

export function userById(id: number): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

const DEMO_MSISDN = "tel:8801988000120";
export const demoUser = ensureUser(DEMO_MSISDN);

export function subscriptionActive(user: UserRow): boolean {
  if (user.sub_status !== "REGISTERED" && user.sub_status !== "TRIAL") return false;
  if (!user.sub_expires_at) return true;
  return new Date(user.sub_expires_at).getTime() > Date.now();
}

export function maskPayload(payload: unknown): string {
  const sensitive = new Set(["password", "otp", "referenceNo", "requestCorrelator", "msisdn", "subscriberId", "sourceAddress"]);
  const mask = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(mask);
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
        if (sensitive.has(key) && typeof inner === "string") {
          if (key === "password") out[key] = "***redacted***";
          else if (inner.startsWith("tel:")) {
            out[key] = inner.length > 10 ? `${inner.slice(0, 7)}****${inner.slice(-3)}` : "tel:***";
          } else if (inner.length > 12) out[key] = `${inner.slice(0, 4)}***${inner.slice(-2)}`;
          else out[key] = "***";
        } else {
          out[key] = mask(inner);
        }
      }
      return out;
    }
    return value;
  };
  return JSON.stringify(mask(payload));
}

export function logWebhook(
  channel: string,
  direction: "in" | "out",
  payload: unknown,
  statusCode?: string,
): void {
  db.prepare(
    "INSERT INTO webhook_logs (channel, direction, masked_payload_json, status_code) VALUES (?, ?, ?, ?)",
  ).run(channel, direction, maskPayload(payload), statusCode ?? null);
}

export function logSms(
  userId: number | null,
  direction: "in" | "out",
  peer: string,
  text: string,
  status = "delivered",
  requestId: string | null = null,
): void {
  db.prepare(
    "INSERT INTO sms_log (user_id, direction, peer, text, status, request_id) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(userId, direction, peer, text, status, requestId);
}

export function updateSmsStatusByRequestId(requestId: string, dlrStatus: string): boolean {
  const mapped =
    dlrStatus === "DELIVERED"
      ? "delivered"
      : dlrStatus === "ACCEPTED"
        ? "sent"
        : "failed";
  const result = db
    .prepare("UPDATE sms_log SET status = ? WHERE request_id = ?")
    .run(mapped, requestId);
  return Number(result.changes) > 0;
}

export function getReportByShareCode(code: string): ReportRow | undefined {
  return db.prepare("SELECT * FROM reports WHERE share_code = ?").get(code) as
    | ReportRow
    | undefined;
}

export function isDuplicateWebhook(key: string): boolean {
  const result = db
    .prepare("INSERT OR IGNORE INTO webhook_dedupe (key) VALUES (?)")
    .run(key);
  return Number(result.changes) === 0;
}

export function randomId(prefix = ""): string {
  return `${prefix}${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

// --- seed demo cohort + candidates (idempotent) ---
db.prepare(
  `INSERT OR IGNORE INTO cohorts (id, creator_name, org_name, question_text, track, invite_code, invited, completed)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
).run(
  "cohort-demo",
  "BRAC University",
  "BRAC University — Dept of CSE",
  "Describe a project you owned end to end. Cover the situation, your actions, and the measurable result.",
  "job",
  "brac-cse499-defense-2025",
  42,
  31,
);

const seedCandidates: Array<[string, string, string, number, number, number, number, number]> = [
  ["c1", "tel:8801911000402", "job", 84, 152, 1, 7.5, 88],
  ["c2", "tel:8801988000120", "job", 68, 178, 6, 6.5, 82],
  ["c3", "tel:8801401000891", "job", 79, 145, 2, 7.0, 91],
  ["c4", "tel:8801934000552", "ielts", 62, 132, 8, 6.0, 74],
  ["c5", "tel:8801422000776", "pitch", 88, 160, 0, 8.0, 95],
];
const insertCandidate = db.prepare(
  `INSERT OR IGNORE INTO candidates (id, msisdn, track, readiness, wpm, fillers, ielts, gaze, carrier_verified, cohort_id)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'cohort-demo')`,
);
for (const candidate of seedCandidates) insertCandidate.run(...candidate);

// Retire the removed Thesis track from existing demo rows without deleting history.
db.prepare("UPDATE cohorts SET track = 'job' WHERE track = 'thesis'").run();
db.prepare("UPDATE candidates SET track = 'job' WHERE track = 'thesis'").run();

export const dbFile = dbPath;
