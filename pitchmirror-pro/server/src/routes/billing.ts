import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { config } from "../config.js";
import { applink, hasSubscriptionStatus } from "../applink/client.js";
import { settleChargingNotification } from "../charge.js";
import {
  db,
  logSms,
  logWebhook,
  randomId,
  subscriptionActive,
  type ReportRow,
  type TxRow,
} from "../db/index.js";

export const billingRouter = Router();

const PRICE_POISHA = 500;
const SUB_PRICE_POISHA = 1500;
const OTP_TTL_MS = 5 * 60 * 1000;

function generateCorrelator(): string {
  let out = "880144";
  while (out.length < 31) out += String(Math.floor(Math.random() * 10));
  return out;
}

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface OtpRow {
  key: string;
  code: string;
  expires_at: number;
  attempts: number;
}

function saveOtp(key: string, code: string): void {
  db.prepare(
    `INSERT INTO otps (key, code, expires_at, attempts) VALUES (?, ?, ?, 0)
     ON CONFLICT(key) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0`,
  ).run(key, code, Date.now() + OTP_TTL_MS);
}

billingRouter.get("/sub/status", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  res.json({
    statusCode: "S1000",
    subscriptionStatus: subscriptionActive(user) ? "REGISTERED" : "UNREGISTERED",
    renewsAt: user.sub_expires_at,
    confirmedAt: user.sub_confirmed_at,
  });
});

billingRouter.post("/sub/start", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const wording = String(
    req.body?.consentWording ??
      "BDT 15.00 per week, auto-renewing. Unlimited practice reports. STOP anytime.",
  );

  if (config.mode === "live") {
    try {
      const response = await applink.register(user.msisdn);
      if (response.statusCode !== "S1000") {
        res.json({ statusCode: response.statusCode, statusDetail: response.statusDetail });
        return;
      }
      const subState = String(response.subscriptionStatus ?? "REGISTERED").replace(/\.$/, "");
      if (!hasSubscriptionStatus(subState, "REGISTERED") && !hasSubscriptionStatus(subState, "TRIAL")) {
        db.prepare(
          "UPDATE users SET sub_status = ?, sub_confirmed_at = datetime('now') WHERE id = ?",
        ).run(subState, user.id);
        res.json({
          statusCode: "S1000",
          subscriptionStatus: subState,
          statusDetail: "Activation pending carrier confirmation.",
        });
        return;
      }
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      res.json({ statusCode: code, statusDetail: "Subscription request failed." });
      return;
    }
  }

  const renewsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `UPDATE users SET sub_status = 'REGISTERED', sub_expires_at = ?, sub_confirmed_at = datetime('now')
     WHERE id = ?`,
  ).run(renewsAt, user.id);
  db.prepare(
    "INSERT INTO consent_log (user_id, kind, wording, amount_bdt, channel) VALUES (?, 'SUBSCRIBE', ?, ?, 'web')",
  ).run(user.id, wording, SUB_PRICE_POISHA);
  logWebhook("subscription", "out", { subscriberId: user.msisdn, action: "1" }, "S1000");
  logSms(
    user.id,
    "in",
    "21213",
    `[PitchMirror] Weekly Prep Pass active at BDT 15.00/week. Unlimited mocks. Text STOP PM to 21213 to cancel.`,
  );
  res.json({ statusCode: "S1000", subscriptionStatus: "REGISTERED", renewsAt });
});

billingRouter.post("/sub/stop", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  if (config.mode === "live") {
    try {
      await applink.unregister(user.msisdn);
    } catch {
      /* fall through to local mirror; user intent wins */
    }
  }
  db.prepare(
    "UPDATE users SET sub_status = 'UNREGISTERED', sub_expires_at = NULL, sub_confirmed_at = datetime('now') WHERE id = ?",
  ).run(user.id);
  db.prepare(
    "INSERT INTO consent_log (user_id, kind, wording, amount_bdt, channel) VALUES (?, 'SUBSCRIBE_STOP', 'User requested STOP', NULL, 'web')",
  ).run(user.id);
  logWebhook("subscription", "out", { subscriberId: user.msisdn, action: "0" }, "S1000");
  logSms(user.id, "in", "21213", "[PitchMirror] Prep Pass cancelled. No further charges.");
  res.json({ statusCode: "S1000", subscriptionStatus: "UNREGISTERED" });
});

billingRouter.post("/caas/initiate", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId = String(req.body?.reportId ?? "");
  const report = db
    .prepare("SELECT * FROM reports WHERE id = ? AND user_id = ?")
    .get(reportId, user.id) as ReportRow | undefined;
  if (!report) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  if (report.unlocked || subscriptionActive(user)) {
    res.json({ statusCode: "S1000", statusDetail: "Already unlocked.", alreadyUnlocked: true });
    return;
  }

  const existing = db
    .prepare(
      "SELECT * FROM transactions WHERE report_id = ? AND user_id = ? AND status IN ('PENDING','OTP_SENT','VERIFIED') ORDER BY updated_at DESC LIMIT 1",
    )
    .get(reportId, user.id) as TxRow | undefined;
  if (existing) {
    const otp = db.prepare("SELECT * FROM otps WHERE key = ?").get(existing.external_trx_id) as
      | OtpRow
      | undefined;
    res.json({
      statusCode: "P1003",
      statusDetail: "Existing charge pending. Verify against the same correlator.",
      externalTrxId: existing.external_trx_id,
      requestCorrelator: existing.correlator,
      amount: "5.00",
      ...(otp ? { demoOtp: otp.code } : {}),
    });
    return;
  }

  const externalTrxId = randomId("trx-");
  const simulated = config.mode !== "live";

  db.prepare(
    `INSERT INTO transactions (external_trx_id, user_id, report_id, amount_bdt, status, simulated)
     VALUES (?, ?, ?, ?, 'PENDING', ?)`,
  ).run(externalTrxId, user.id, reportId, PRICE_POISHA, simulated ? 1 : 0);

  if (config.mode === "live") {
    try {
      const response = await applink.startCharge({
        externalTrxId,
        amount: "5.00",
        subscriberId: user.msisdn,
      });
      const correlator = String(response.requestCorrelator ?? "");
      db.prepare(
        `UPDATE transactions SET status = 'OTP_SENT', correlator = ?, internal_trx_id = ?,
           updated_at = datetime('now') WHERE external_trx_id = ?`,
      ).run(correlator, String(response.internalTrxId ?? ""), externalTrxId);
      logWebhook("caas", "out", { externalTrxId, statusCode: "P1003" }, "P1003");
      res.json({
        statusCode: "P1003",
        statusDetail: "OTP dispatched. Nothing has been charged yet.",
        externalTrxId,
        requestCorrelator: correlator,
        amount: "5.00",
      });
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      db.prepare("UPDATE transactions SET status = 'FAILED', updated_at = datetime('now') WHERE external_trx_id = ?").run(
        externalTrxId,
      );
      res.json({ statusCode: code, statusDetail: "Charge could not be started." });
    }
    return;
  }

  const correlator = generateCorrelator();
  const otp = generateOtp();
  saveOtp(externalTrxId, otp);
  db.prepare(
    `UPDATE transactions SET status = 'OTP_SENT', correlator = ?, internal_trx_id = ?,
       updated_at = datetime('now') WHERE external_trx_id = ?`,
  ).run(correlator, `911${Date.now().toString().slice(-10)}`, externalTrxId);
  logWebhook("caas", "out", { externalTrxId, statusCode: "P1003", correlator: "***" }, "P1003");
  logSms(
    user.id,
    "in",
    "21213",
    `[PitchMirror] Your charge OTP is ${otp} for BDT 5.00. Valid for 5 minutes. Never share it.`,
  );
  res.json({
    statusCode: "P1003",
    statusDetail: "Request successfully proceed. OTP will send to user.",
    externalTrxId,
    requestCorrelator: correlator,
    demoOtp: otp,
    amount: "5.00",
  });
});

billingRouter.post("/caas/verify", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const externalTrxId = String(req.body?.externalTrxId ?? "");
  const otp = String(req.body?.otp ?? "");
  const tx = db
    .prepare("SELECT * FROM transactions WHERE external_trx_id = ? AND user_id = ?")
    .get(externalTrxId, user.id) as TxRow | undefined;
  if (!tx) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Transaction not found." });
    return;
  }
  if (tx.status === "SETTLED") {
    res.json({ statusCode: "S1000", statusDetail: "Already settled.", settled: true });
    return;
  }
  if (tx.status !== "OTP_SENT" && tx.status !== "VERIFIED") {
    res.json({ statusCode: "E1851", statusDetail: "Transaction is no longer verifiable." });
    return;
  }

  if (config.mode === "live") {
    try {
      await applink.confirmCharge(tx.correlator ?? "", otp, user.msisdn);
      db.prepare("UPDATE transactions SET status = 'VERIFIED', updated_at = datetime('now') WHERE external_trx_id = ?").run(
        externalTrxId,
      );
      logWebhook("caas", "out", { externalTrxId, statusCode: "S1000" }, "S1000");
      res.json({
        statusCode: "S1000",
        statusDetail: "Verified. Settlement arrives on the charging notification.",
        settled: false,
      });
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      res.json({ statusCode: code, statusDetail: "OTP verification failed." });
    }
    return;
  }

  const row = db.prepare("SELECT * FROM otps WHERE key = ?").get(externalTrxId) as OtpRow | undefined;
  if (!row || Date.now() > row.expires_at) {
    res.json({ statusCode: "E1851", statusDetail: "OTP expired. Start a new charge." });
    return;
  }
  if (row.attempts >= 5) {
    res.json({ statusCode: "E1850", statusDetail: "Too many attempts." });
    return;
  }
  if (otp !== row.code) {
    db.prepare("UPDATE otps SET attempts = attempts + 1 WHERE key = ?").run(externalTrxId);
    res.json({ statusCode: "E1850", statusDetail: "Invalid OTP." });
    return;
  }

  db.prepare("DELETE FROM otps WHERE key = ?").run(externalTrxId);
  db.prepare("UPDATE transactions SET status = 'VERIFIED', updated_at = datetime('now') WHERE external_trx_id = ?").run(
    externalTrxId,
  );

  const notification = {
    timeStamp: new Date().toISOString(),
    TotalAmount: (tx.amount_bdt / 100).toFixed(2),
    externalTrxId,
    balanceDue: "0",
    statusDetail: "Request was Successfully processed, Due amount fully paid.",
    currency: "BDT",
    version: "1.0",
    internalTrxId: tx.internal_trx_id ?? `911${Date.now()}`,
    paidAmount: (tx.amount_bdt / 100).toFixed(2),
    referenceId: tx.correlator ?? "",
    statusCode: "S1000",
  };
  logWebhook("caas", "in", notification, "S1000");
  const settled = settleChargingNotification(notification);

  res.json({
    statusCode: "S1000",
    statusDetail: "Charge settled by the sandbox charging notification.",
    settled: true,
    transaction: settled,
  });
});
