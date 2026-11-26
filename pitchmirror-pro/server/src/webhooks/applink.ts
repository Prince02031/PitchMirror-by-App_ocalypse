import { Router } from "express";
import { config } from "../config.js";
import { applink } from "../applink/client.js";
import { settleChargingNotification } from "../charge.js";
import { db, ensureUser, getReportByShareCode, isDuplicateWebhook, logSms, logWebhook } from "../db/index.js";

export const webhooksRouter = Router();

const ACK = { statusCode: "S1000", statusDetail: "Success" };

const DELIVERY_STATUS_MAP: Record<string, string> = {
  DELIVRD: "DELIVERED",
  UNDELIV: "UNDELIVERABLE",
  ACCEPTD: "ACCEPTED",
  REJECTD: "REJECTED",
};

function normaliseDeliveryStatus(raw: string): string {
  const up = raw.trim().toUpperCase();
  return DELIVERY_STATUS_MAP[up] ?? up;
}

function isOurApp(body: Record<string, unknown>): boolean {
  const appId = body.applicationId;
  if (typeof appId !== "string" || !appId.trim()) return true;
  return appId === config.applicationId || appId === "APP_000029" || appId === "APP_XXXXXX";
}

function redactPassword(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const copy = { ...(body as Record<string, unknown>) };
  if ("password" in copy) copy.password = "***redacted***";
  return copy;
}

/**
 * All five callbacks return HTTP 200 + S1000 immediately, even on malformed,
 * wrong-application or duplicate payloads (non-200 triggers carrier redelivery).
 * Work is queued via queueMicrotask so the response leaves first.
 */

webhooksRouter.post("/sms/receive", (req, res) => {
  res.json(ACK);
  queueMicrotask(() => {
    const body = redactPassword(req.body);
    logWebhook("mo", "in", body, "S1000");
    if (!isOurApp(body)) return;
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const sourceAddress = typeof body.sourceAddress === "string" ? body.sourceAddress.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!requestId || !sourceAddress || !message) return;
    if (isDuplicateWebhook(`mo:${requestId}`)) return;

    const upper = message.toUpperCase().replace(/\s+/g, " ");

    // Standard opt-out words honoured immediately
    if (/^(STOP|UNSUB|OFF)(\s|$)/.test(upper)) {
      db.prepare(
        "UPDATE users SET sub_status = 'UNREGISTERED', sub_expires_at = NULL, sub_confirmed_at = datetime('now') WHERE msisdn = ?",
      ).run(sourceAddress);
      const user = ensureUser(sourceAddress);
      logSms(user.id, "in", "21213", "[PitchMirror] Opt-out processed via SMS STOP. No further charges.");
      if (config.mode === "live") {
        void applink.unregister(sourceAddress).catch(() => undefined);
      }
      return;
    }

    // PM TIPS — send top 3 fixes from user's latest report
    if (upper.startsWith("PM TIPS")) {
      const user = ensureUser(sourceAddress);
      const latest = db
        .prepare("SELECT report_json FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 1")
        .get(user.id) as { report_json?: string } | undefined;
      let fixesText = "Slow your opening 30s, hold lens gaze, pause 1s instead of filler words.";
      if (latest?.report_json) {
        try {
          const parsed = JSON.parse(latest.report_json) as { analysis?: { topFixes?: string[] } };
          if (parsed.analysis?.topFixes?.length) {
            fixesText = parsed.analysis.topFixes.slice(0, 3).join(" | ");
          }
        } catch {
          /* keep default */
        }
      }
      logSms(user.id, "out", sourceAddress, `[PitchMirror Tips] ${fixesText}`.slice(0, 300), "sent");
      return;
    }

    // PM FEEDBACK <code> <tip>
    if (upper.startsWith("PM FEEDBACK")) {
      const parts = message.split(/\s+/);
      const code = parts[2] ?? "";
      const tip = parts.slice(3).join(" ").trim();
      const report = getReportByShareCode(code.toUpperCase());
      if (report && tip) {
        db.prepare(
          "INSERT INTO mentor_feedback (report_id, sender_msisdn, tip_text) VALUES (?, ?, ?)",
        ).run(report.id, sourceAddress, tip.slice(0, 500));
      }
    }
  });
});

webhooksRouter.post("/sms/report", (req, res) => {
  res.json(ACK);
  queueMicrotask(() => {
    const body = redactPassword(req.body);
    logWebhook("sms", "in", body, "S1000");
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const rawStatus = typeof body.deliveryStatus === "string" ? body.deliveryStatus : "";
    if (!requestId || !rawStatus) return;
    const status = normaliseDeliveryStatus(rawStatus);
    if (isDuplicateWebhook(`dlr:${requestId}:${status}`)) return;
  });
});

webhooksRouter.post("/ussd/receive", (req, res) => {
  res.json(ACK);
  queueMicrotask(() => {
    const body = redactPassword(req.body);
    logWebhook("ussd", "in", body, "S1000");
    if (!isOurApp(body)) return;
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    const sourceAddress = typeof body.sourceAddress === "string" ? body.sourceAddress.trim() : "";
    const op = typeof body.ussdOperation === "string" ? body.ussdOperation : "mo-init";
    if (!sessionId || !sourceAddress) return;
    if (requestId && isDuplicateWebhook(`ussd:${requestId}`)) return;

    const nextNode = op === "mo-init" ? "root" : "cont";
    db.prepare(
      `INSERT INTO ussd_sessions (session_id, msisdn, node, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(session_id) DO UPDATE SET node = excluded.node, updated_at = datetime('now')`,
    ).run(sessionId, sourceAddress, nextNode);
  });
});

webhooksRouter.post("/subscription/notify", (req, res) => {
  res.json(ACK);
  queueMicrotask(() => {
    const body = redactPassword(req.body);
    logWebhook("subscription", "in", body, "S1000");
    if (!isOurApp(body)) return;
    const subscriberId = typeof body.subscriberId === "string" ? body.subscriberId.trim() : "";
    const status = typeof body.status === "string" ? body.status.trim().replace(/\.$/, "") : "";
    const timeStamp = typeof body.timeStamp === "string" ? body.timeStamp.trim() : "";
    if (!subscriberId || !status) return;
    if (isDuplicateWebhook(`sub:${subscriberId}:${status}:${timeStamp}`)) return;

    ensureUser(subscriberId);
    db.prepare(
      "UPDATE users SET sub_status = ?, sub_confirmed_at = datetime('now') WHERE msisdn = ?",
    ).run(status, subscriberId);
  });
});

webhooksRouter.post("/caas/charging-notification", (req, res) => {
  res.json(ACK);
  queueMicrotask(() => {
    const body = redactPassword(req.body);
    logWebhook("caas", "in", body, "S1000");
    const externalTrxId = typeof body.externalTrxId === "string" ? body.externalTrxId.trim() : "";
    const statusCode = typeof body.statusCode === "string" ? body.statusCode.trim() : "";
    if (!externalTrxId || !statusCode) return;
    if (isDuplicateWebhook(`charge:${externalTrxId}:${statusCode}`)) return;

    settleChargingNotification(body as Record<string, string>);
  });
});
