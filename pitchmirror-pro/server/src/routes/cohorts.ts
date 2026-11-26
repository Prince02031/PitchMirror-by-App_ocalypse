import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { db, logSms, logWebhook, randomId } from "../db/index.js";

export const cohortsRouter = Router();

const TRACKS = ["thesis", "job", "ielts", "pitch", "custom"];

interface CohortRow {
  id: string;
  creator_name: string;
  org_name: string;
  question_text: string;
  track: string;
  invite_code: string;
  invited: number;
  completed: number;
  created_at: string;
}

interface CandidateRow {
  id: string;
  msisdn: string;
  track: string;
  readiness: number;
  wpm: number;
  fillers: number;
  ielts: number;
  gaze: number;
  carrier_verified: number;
  cohort_id: string | null;
}

function serialise(row: CohortRow) {
  return {
    id: row.id,
    org: row.org_name,
    track: row.track,
    prompt: row.question_text,
    inviteCode: row.invite_code,
    invited: row.invited,
    completed: row.completed,
    createdAt: new Date(row.created_at.replace(" ", "T") + "Z").getTime(),
  };
}

cohortsRouter.get("/", (_req, res) => {
  const rows = db.prepare("SELECT * FROM cohorts ORDER BY created_at DESC").all() as CohortRow[];
  res.json({ statusCode: "S1000", cohorts: rows.map(serialise) });
});

cohortsRouter.post("/", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const org = String(req.body?.org ?? "").trim();
  const prompt = String(req.body?.prompt ?? "").trim();
  const track = TRACKS.includes(req.body?.track) ? String(req.body.track) : "thesis";
  if (!org || !prompt) {
    res.json({ statusCode: "E1312", statusDetail: "org and prompt are required." });
    return;
  }
  const slug = org.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
  const id = randomId("cohort-");
  const inviteCode = `${slug}-${randomId("").slice(0, 4)}`;
  db.prepare(
    `INSERT INTO cohorts (id, creator_name, org_name, question_text, track, invite_code)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, user.msisdn, org, prompt, track, inviteCode);
  const row = db.prepare("SELECT * FROM cohorts WHERE id = ?").get(id) as CohortRow;
  res.json({ statusCode: "S1000", cohort: serialise(row) });
});

cohortsRouter.post("/:id/invite", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const consent = Boolean(req.body?.consent);
  const count = Math.max(1, Math.min(50, Number(req.body?.count ?? 10)));
  if (!consent) {
    res.json({ statusCode: "E1312", statusDetail: "Consent confirmation is required for bulk SMS." });
    return;
  }
  const row = db.prepare("SELECT * FROM cohorts WHERE id = ?").get(req.params.id) as
    | CohortRow
    | undefined;
  if (!row) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Cohort not found." });
    return;
  }
  db.prepare("UPDATE cohorts SET invited = invited + ? WHERE id = ?").run(count, row.id);
  logSms(
    user.id,
    "out",
    "21213",
    `[PitchMirror] ${count} consented cohort invites queued for ${row.org_name}.`,
    "sent",
  );
  logWebhook("sms", "out", { cohort: row.id, count, channel: "invite" }, "S1000");
  const updated = db.prepare("SELECT * FROM cohorts WHERE id = ?").get(row.id) as CohortRow;
  res.json({ statusCode: "S1000", cohort: serialise(updated) });
});

cohortsRouter.get("/:id/leaderboard", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM candidates WHERE cohort_id = ? ORDER BY readiness DESC")
    .all(req.params.id) as CandidateRow[];
  res.json({
    statusCode: "S1000",
    candidates: rows.map((row) => ({
      id: row.id,
      msisdn: row.msisdn,
      track: row.track,
      readiness: row.readiness,
      wpm: row.wpm,
      fillers: row.fillers,
      ielts: row.ielts,
      gaze: row.gaze,
      carrierVerified: Boolean(row.carrier_verified),
      cohortId: row.cohort_id,
    })),
  });
});
