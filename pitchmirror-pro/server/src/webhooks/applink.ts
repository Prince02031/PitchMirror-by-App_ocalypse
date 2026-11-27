import { Router } from "express";
import { config } from "../config.js";
import { applink } from "../applink/client.js";
import { settleChargingNotification } from "../charge.js";
import {
  db,
  ensureUser,
  getReportByShareCode,
  isDuplicateWebhook,
  logSms,
  logWebhook,
  subscriptionActive,
  updateSmsStatusByRequestId,
} from "../db/index.js";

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
      const replyText = `[PitchMirror Tips] ${fixesText}`.slice(0, 300);
      if (config.mode === "live") {
        void applink
          .sendSms([sourceAddress], replyText)
          .then((resp) => {
            const reqId = typeof resp.requestId === "string" ? resp.requestId : null;
            logSms(user.id, "out", sourceAddress, replyText, "sent", reqId);
            logWebhook("sms", "out", { kind: "pm-tips-reply", requestId: reqId, subscriberId: sourceAddress }, String(resp.statusCode ?? "S1000"));
          })
          .catch((err: unknown) => {
            const code = err instanceof Error && "statusCode" in err ? String(err.statusCode) : "E1601";
            logSms(user.id, "out", sourceAddress, replyText, "failed");
            logWebhook("sms", "out", { kind: "pm-tips-reply", subscriberId: sourceAddress, error: code }, code);
          });
      } else {
        logSms(user.id, "out", sourceAddress, replyText, "sent");
      }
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
    updateSmsStatusByRequestId(requestId, status);
  });
});

const USSD_ROOT_MENU =
  "PitchMirror Pro\n1. My Top 3 Fixes\n2. Quick Prompt\n3. Prep Pass (BDT 15/wk)\n0. Exit";

const USSD_PROMPTS = [
  "Thesis: State your core contribution and 1 limitation in 60s.",
  "Interview (STAR): Describe a tough bug or conflict you led to resolution.",
  "IELTS Part 2: Describe a skill you learned outside school and why it matters.",
];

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
    const input = typeof body.message === "string" ? body.message.trim() : "";
    if (!sessionId || !sourceAddress) return;
    if (requestId && isDuplicateWebhook(`ussd:${requestId}`)) return;

    const existing = db
      .prepare("SELECT node FROM ussd_sessions WHERE session_id = ?")
      .get(sessionId) as { node: string } | undefined;
    const currentNode = op === "mo-init" || !existing ? "init" : existing.node;
    const user = ensureUser(sourceAddress);

    let replyText = USSD_ROOT_MENU;
    let replyOp: "mt-cont" | "mt-fin" = "mt-cont";
    let nextNode: string | null = "root";

    if (currentNode === "init") {
      replyText = USSD_ROOT_MENU;
      replyOp = "mt-cont";
      nextNode = "root";
    } else if (currentNode === "root") {
      if (input === "1") {
        const latest = db
          .prepare("SELECT report_json FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 1")
          .get(user.id) as { report_json?: string } | undefined;
        let fixes = "1) Hold lens gaze 2) Slow to 140 WPM 3) Cut filler words.";
        if (latest?.report_json) {
          try {
            const parsed = JSON.parse(latest.report_json) as { analysis?: { topFixes?: string[] } };
            if (parsed.analysis?.topFixes?.length) {
              fixes = parsed.analysis.topFixes
                .slice(0, 3)
                .map((f, idx) => `${idx + 1}) ${f}`)
                .join("\n");
            }
          } catch {
            /* keep default */
          }
        }
        replyText = `Top Fixes:\n${fixes}`.slice(0, 160);
        replyOp = "mt-fin";
        nextNode = null;
      } else if (input === "2") {
        const prompt = USSD_PROMPTS[Math.floor(Date.now() / 1000) % USSD_PROMPTS.length];
        replyText = `Rehearse now:\n${prompt}`.slice(0, 160);
        replyOp = "mt-fin";
        nextNode = null;
      } else if (input === "3") {
        const active = subscriptionActive(user);
        replyText = active
          ? "Prep Pass: ACTIVE (BDT 15/wk).\n1. Unsubscribe (STOP)\n0. Back"
          : "Prep Pass: BDT 15/wk auto-renewing.\n1. Subscribe\n0. Back";
        replyOp = "mt-cont";
        nextNode = "pass";
      } else if (input === "0") {
        replyText = "Good luck with your interview! - PitchMirror Pro";
        replyOp = "mt-fin";
        nextNode = null;
      } else {
        replyText = `Invalid choice.\n${USSD_ROOT_MENU}`.slice(0, 160);
        replyOp = "mt-cont";
        nextNode = "root";
      }
    } else if (currentNode === "pass") {
      if (input === "1") {
        const active = subscriptionActive(user);
        if (active) {
          db.prepare(
            "UPDATE users SET sub_status = 'UNREGISTERED', sub_expires_at = NULL, sub_confirmed_at = datetime('now') WHERE id = ?",
          ).run(user.id);
          if (config.mode === "live") {
            void applink.unregister(sourceAddress).catch(() => undefined);
          }
          replyText = "Prep Pass cancelled. No further charges.";
        } else {
          const renewsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          db.prepare(
            "UPDATE users SET sub_status = 'REGISTERED', sub_expires_at = ?, sub_confirmed_at = datetime('now') WHERE id = ?",
          ).run(renewsAt, user.id);
          db.prepare(
            "INSERT INTO consent_log (user_id, kind, wording, amount_bdt, channel) VALUES (?, 'SUBSCRIBE', 'USSD BDT 15/wk auto-renewing', 1500, 'ussd')",
          ).run(user.id);
          if (config.mode === "live") {
            void applink.register(sourceAddress).catch(() => undefined);
          }
          replyText = "Prep Pass activated (BDT 15/wk). Reply STOP anytime.";
        }
        replyOp = "mt-fin";
        nextNode = null;
      } else {
        replyText = USSD_ROOT_MENU;
        replyOp = "mt-cont";
        nextNode = "root";
      }
    }

    if (nextNode) {
      db.prepare(
        `INSERT INTO ussd_sessions (session_id, msisdn, node, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(session_id) DO UPDATE SET node = excluded.node, updated_at = datetime('now')`,
      ).run(sessionId, sourceAddress, nextNode);
    } else {
      db.prepare("DELETE FROM ussd_sessions WHERE session_id = ?").run(sessionId);
    }

    if (config.mode === "live") {
      void applink
        .sendUssd({
          sessionId,
          destinationAddress: sourceAddress,
          message: replyText,
          ussdOperation: replyOp,
        })
        .then((resp) => {
          logWebhook("ussd", "out", { sessionId, ussdOperation: replyOp, subscriberId: sourceAddress }, String(resp.statusCode ?? "S1000"));
        })
        .catch((err: unknown) => {
          const code = err instanceof Error && "statusCode" in err ? String(err.statusCode) : "E1601";
          logWebhook("ussd", "out", { sessionId, ussdOperation: replyOp, error: code }, code);
        });
    } else {
      logWebhook("ussd", "out", { sessionId, ussdOperation: replyOp, message: replyText }, "S1000");
    }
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
