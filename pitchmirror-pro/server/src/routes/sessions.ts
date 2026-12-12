import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { buildAnalysis } from "../analysis.js";
import type { Mode, ReportAnalysis, TimelinePin, VisionMetrics } from "../analysisHelpers.js";
import { db, randomId, subscriptionActive, type ReportRow } from "../db/index.js";
import { deleteVideoForReport } from "./video.js";
import { canViewReport, hasOrgLearnerAccess } from "../orgAccess.js";
export const sessionsRouter = Router();

const MODES: Mode[] = ["job", "ielts", "pitch", "custom"];

function redactLockedAnalysis(analysis: Record<string, unknown>): Record<string, unknown> {
  const pins = Array.isArray(analysis.timelinePins) ? analysis.timelinePins : [];
  return {
    readinessScore: analysis.readinessScore,
    headlineStat: analysis.headlineStat,
    wpm: analysis.wpm,
    starScore: analysis.starScore,
    ...(analysis.ieltsBand ? { ieltsBand: analysis.ieltsBand } : {}),
    engine: analysis.engine ?? "on-device",
    ...(analysis.arena ? { arena: analysis.arena } : {}),
    ...(analysis.transcriptSource ? { transcriptSource: analysis.transcriptSource } : {}),
    ...(analysis.confidence ? { confidence: analysis.confidence } : {}),
    transcript: "",
    sayThisInstead: "",
    timelinePins: pins.slice(0, 5),
    topFixes: [],
    followUpQuestions: [],
  };
}

function serialiseReport(row: ReportRow, unlocked: boolean): Record<string, unknown> {
  const parsed = JSON.parse(row.report_json) as Record<string, unknown>;
  const analysis =
    parsed.analysis && typeof parsed.analysis === "object"
      ? unlocked
        ? (parsed.analysis as Record<string, unknown>)
        : redactLockedAnalysis(parsed.analysis as Record<string, unknown>)
      : parsed.analysis;
  const video = db
    .prepare("SELECT 1 FROM video_assets WHERE report_id = ? AND deleted_at IS NULL")
    .get(row.id);
  const share = db
    .prepare(
      "SELECT cohort_id FROM report_shares WHERE report_id = ? AND revoked_at IS NULL",
    )
    .get(row.id) as { cohort_id: string | null } | undefined;
  const owner = db.prepare("SELECT msisdn FROM users WHERE id = ?").get(row.user_id) as
    | { msisdn: string }
    | undefined;
  return {
    ...parsed,
    id: row.id,
    sessionId: row.session_id,
    shareCode: row.share_code,
    unlocked,
    analysis,
    createdAt: new Date(row.created_at.replace(" ", "T") + "Z").getTime(),
    videoKey: undefined,
    smsAvailable: Boolean(owner && /^tel:8801[3-9]\d{8}$/.test(owner.msisdn)),
    ...(video ? { videoUrl: `/api/reports/${row.id}/video` } : {}),
    ...(share ? { sharedCohortId: share.cohort_id } : {}),
  };
}

sessionsRouter.post("/analyze", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const body = req.body ?? {};
  const requestedMode = String(body.mode ?? "");
  if (requestedMode === "thesis") {
    res.status(400).json({ statusCode: "E1312", statusDetail: "This arena is no longer available." });
    return;
  }
  const mode = MODES.includes(body.mode) ? (body.mode as Mode) : "custom";
  const prompt = String(body.prompt ?? "").slice(0, 2000);
  const metrics = (body.metrics ?? {}) as VisionMetrics;
  const pins = Array.isArray(body.pins) ? (body.pins as TimelinePin[]) : [];

  if (!prompt || typeof metrics.wpm !== "number") {
    res.status(400).json({ statusCode: "E1312", statusDetail: "prompt and metrics are required." });
    return;
  }

  const analysis =
    body.analysis && typeof body.analysis === "object" && typeof body.analysis.readinessScore === "number"
      ? (body.analysis as ReportAnalysis)
      : buildAnalysis(mode, prompt, metrics, pins);
  const requestedId =
    typeof body.reportId === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(body.reportId)
      ? body.reportId
      : null;
  const existing = requestedId
    ? db.prepare("SELECT id FROM reports WHERE id = ?").get(requestedId)
    : undefined;
  const createdAt = Date.now();
  const sessionId = randomId("s-");
  const reportId = requestedId && !existing ? requestedId : randomId("r-");
  const shareCode = randomId("").slice(0, 12).toUpperCase();
  const isUnlocked = subscriptionActive(user) || hasOrgLearnerAccess(user.id);

  const report = {
    id: reportId,
    sessionId,
    shareCode,
    mode,
    prompt,
    createdAt,
    unlocked: isUnlocked,
    metrics,
    analysis,
  };

  db.prepare(
    `INSERT INTO sessions (id, user_id, mode, prompt_text, duration_sec, vision_summary_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(sessionId, user.id, mode, prompt, Math.round(metrics.durationSec ?? 0), JSON.stringify(metrics));

  db.prepare(
    `INSERT INTO reports (id, session_id, user_id, unlocked, readiness_score, ielts_band_json, report_json, share_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    reportId,
    sessionId,
    user.id,
    isUnlocked ? 1 : 0,
    analysis.readinessScore,
    analysis.ieltsBand ? JSON.stringify(analysis.ieltsBand) : null,
    JSON.stringify({ ...report, videoKey: undefined }),
    shareCode,
  );
  res.json({
    statusCode: "S1000",
    report: {
      ...report,
      unlocked: isUnlocked,
      analysis: isUnlocked
        ? analysis
        : redactLockedAnalysis(analysis as unknown as Record<string, unknown>),
    },
  });
});

sessionsRouter.get("/reports", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const rows = db
    .prepare("SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .all(user.id) as ReportRow[];
  const rowsInCurrentArenas = rows.filter((row) => {
    try {
      return (JSON.parse(row.report_json) as { mode?: string }).mode !== "thesis";
    } catch {
      return true;
    }
  });
  const active = subscriptionActive(user) || hasOrgLearnerAccess(user.id);
  res.json({
    statusCode: "S1000",
    reports: rowsInCurrentArenas.map((row) => serialiseReport(row, Boolean(row.unlocked) || active)),
  });
});

sessionsRouter.get("/reports/:id", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const row = db.prepare("SELECT * FROM reports WHERE id = ?").get(req.params.id) as
    | ReportRow
    | undefined;
  const owner = Boolean(row && row.user_id === user.id);
  const mentor = Boolean(row && !owner && canViewReport(user.id, row.id));
  if (!row || (!owner && !mentor)) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  let removedArena = false;
  try {
    removedArena = (JSON.parse(row.report_json) as { mode?: string }).mode === "thesis";
  } catch {
    removedArena = false;
  }
  if (removedArena) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  const unlocked = mentor
    ? true
    : Boolean(row.unlocked) || subscriptionActive(user) || hasOrgLearnerAccess(user.id);
  res.json({ statusCode: "S1000", report: serialiseReport(row, unlocked) });
});

sessionsRouter.delete("/reports/:id", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const row = db.prepare("SELECT * FROM reports WHERE id = ?").get(req.params.id) as
    | ReportRow
    | undefined;
  if (!row || row.user_id !== user.id) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  // Keep the ledger immutable: unlink transactions and drop dependent feedback first.
  db.prepare("UPDATE transactions SET report_id = NULL WHERE report_id = ?").run(row.id);
  db.prepare("DELETE FROM mentor_feedback WHERE report_id = ?").run(row.id);
  db.prepare("DELETE FROM mentor_views WHERE report_id = ?").run(row.id);
  db.prepare("DELETE FROM report_shares WHERE report_id = ?").run(row.id);
  deleteVideoForReport(row.id);
  db.prepare("DELETE FROM reports WHERE id = ? AND user_id = ?").run(row.id, user.id);
  db.prepare(
    "DELETE FROM sessions WHERE id = ? AND NOT EXISTS (SELECT 1 FROM reports WHERE session_id = ?)",
  ).run(row.session_id, row.session_id);
  res.json({ statusCode: "S1000", statusDetail: "Deleted." });
});

sessionsRouter.post("/sessions/:id/schedule", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const scheduled = String(req.body?.scheduledInterviewAt ?? "");
  if (!scheduled) {
    res.status(400).json({ statusCode: "E1312", statusDetail: "scheduledInterviewAt is required." });
    return;
  }
  db.prepare("UPDATE sessions SET scheduled_interview_at = ? WHERE id = ? AND user_id = ?").run(
    scheduled,
    req.params.id,
    user.id,
  );
  res.json({ statusCode: "S1000", statusDetail: "Success" });
});

sessionsRouter.get("/mentor-feedback", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId =
    typeof req.query.reportId === "string" ? req.query.reportId.trim() : "";
  if (reportId) {
    if (!canViewReport(user.id, reportId)) {
      res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
      return;
    }
    const rows = db
      .prepare(
        "SELECT * FROM mentor_feedback WHERE report_id = ? ORDER BY received_at DESC LIMIT 20",
      )
      .all(reportId);
    res.json({ statusCode: "S1000", feedback: rows });
    return;
  }
  const shareCode =
    typeof req.query.code === "string" ? req.query.code.trim().toUpperCase() : "";
  if (shareCode) {
    const report = db
      .prepare("SELECT id FROM reports WHERE share_code = ?")
      .get(shareCode) as { id: string } | undefined;
    if (!report) {
      res.json({ statusCode: "S1000", feedback: [] });
      return;
    }
    const rows = db
      .prepare(
        "SELECT * FROM mentor_feedback WHERE report_id = ? ORDER BY received_at DESC LIMIT 20",
      )
      .all(report.id);
    res.json({ statusCode: "S1000", feedback: rows });
    return;
  }
  const rows = db
    .prepare(
      `SELECT m.* FROM mentor_feedback m JOIN reports r ON r.id = m.report_id
       WHERE r.user_id = ? ORDER BY m.received_at DESC LIMIT 20`,
    )
    .all(user.id);
  res.json({ statusCode: "S1000", feedback: rows });
});

sessionsRouter.get("/webhooks/logs", (_req, res) => {
  const rows = db
    .prepare("SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 40")
    .all() as Array<{
      id: number;
      channel: string;
      direction: string;
      masked_payload_json: string;
      status_code: string | null;
      created_at: string;
    }>;
  res.json({
    statusCode: "S1000",
    logs: rows.map((r) => ({
      id: `srv-wh-${r.id}`,
      channel: r.channel,
      direction: r.direction,
      status: `200 OK · ${r.status_code ?? "S1000"}`,
      at: new Date(r.created_at.replace(" ", "T") + "Z").getTime(),
      payload: JSON.parse(r.masked_payload_json),
    })),
  });
});

sessionsRouter.get("/sms/logs", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const rows = db
    .prepare("SELECT * FROM sms_log WHERE user_id = ? OR user_id IS NULL ORDER BY id DESC LIMIT 30")
    .all(user.id) as Array<{
      id: number;
      direction: "in" | "out";
      peer: string;
      text: string;
      status: "delivered" | "sent" | "failed";
      created_at: string;
    }>;
  res.json({
    statusCode: "S1000",
    sms: rows.map((r) => ({
      id: `srv-sms-${r.id}`,
      direction: r.direction,
      peer: r.peer,
      text: r.text,
      status: r.status,
      at: new Date(r.created_at.replace(" ", "T") + "Z").getTime(),
    })),
  });
});
