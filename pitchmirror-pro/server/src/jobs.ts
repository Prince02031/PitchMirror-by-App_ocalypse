import { config } from "./config.js";
import { applink } from "./applink/client.js";
import { db, logSms, logWebhook } from "./db/index.js";

interface PendingTx {
  external_trx_id: string;
  updated_at: string;
  status: string;
}

interface ReminderRow {
  id: string;
  user_id: number;
  prompt_text: string;
  msisdn: string;
}

export function startJobs(): void {
  // Charge reconciliation — never re-debits; resolves stuck rows only.
  const reconcile = setInterval(() => {
    const stale = db
      .prepare(
        `SELECT external_trx_id, updated_at, status FROM transactions
         WHERE status IN ('PENDING','OTP_SENT','UNKNOWN')
           AND updated_at < datetime('now','-5 minutes')`,
      )
      .all() as PendingTx[];
    for (const tx of stale) {
      const ageMinutes = db
        .prepare("SELECT CAST((julianday('now') - julianday(?)) * 1440 AS INTEGER) AS age")
        .get(tx.updated_at.replace(" ", "T") + "Z") as { age: number };
      if (ageMinutes.age >= 30 && tx.status !== "UNKNOWN") {
        db.prepare(
          "UPDATE transactions SET status = 'UNKNOWN', updated_at = datetime('now') WHERE external_trx_id = ?",
        ).run(tx.external_trx_id);
        logWebhook("caas", "in", { externalTrxId: tx.external_trx_id, event: "reconcile-unknown" }, "UNKNOWN");
      }
    }
  }, 5 * 60 * 1000);
  reconcile.unref();

  // 1-hour pre-interview SMS worker.
  const reminders = setInterval(() => {
    const rows = db
      .prepare(
        `SELECT s.id, s.user_id, s.prompt_text, u.msisdn FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.scheduled_interview_at IS NOT NULL
           AND s.sms_reminder_sent = 0
           AND datetime(s.scheduled_interview_at, '-60 minutes') <= datetime('now')
           AND datetime(s.scheduled_interview_at) > datetime('now')`,
      )
      .all() as ReminderRow[];
    for (const row of rows) {
      const text =
        "[PitchMirror SMS] 1 hour to your interview. Slow the first 30 seconds, one idea per sentence. You are ready.";
      if (config.mode === "live") {
        void applink
          .sendSms([row.msisdn], text)
          .then((resp) => {
            const reqId = typeof resp.requestId === "string" ? resp.requestId : null;
            logSms(row.user_id, "out", row.msisdn, text, "sent", reqId);
            db.prepare("UPDATE sessions SET sms_reminder_sent = 1 WHERE id = ?").run(row.id);
            logWebhook("sms", "out", { sessionId: row.id, kind: "pre-interview-reminder", requestId: reqId }, String(resp.statusCode ?? "S1000"));
          })
          .catch((err: unknown) => {
            const code = err instanceof Error && "statusCode" in err ? String(err.statusCode) : "E1601";
            logWebhook("sms", "out", { sessionId: row.id, kind: "pre-interview-reminder", error: code }, code);
          });
      } else {
        logSms(row.user_id, "out", row.msisdn, text, "sent");
        db.prepare("UPDATE sessions SET sms_reminder_sent = 1 WHERE id = ?").run(row.id);
        logWebhook("sms", "out", { sessionId: row.id, kind: "pre-interview-reminder" }, "S1000");
      }
    }
  }, 60 * 1000);
  reminders.unref();

  // Subscription expiry mirror + USSD 2-min TTL eviction + dedupe window cleanup.
  const expire = setInterval(() => {
    db.prepare(
      `UPDATE users SET sub_status = 'UNREGISTERED'
       WHERE sub_status = 'REGISTERED' AND sub_expires_at IS NOT NULL
         AND datetime(sub_expires_at) < datetime('now')`,
    ).run();
    db.prepare(
      "DELETE FROM ussd_sessions WHERE updated_at < datetime('now', '-2 minutes')",
    ).run();
    db.prepare(
      "DELETE FROM webhook_dedupe WHERE created_at < datetime('now', '-6 hours')",
    ).run();
  }, 60 * 1000);
  expire.unref();
}
