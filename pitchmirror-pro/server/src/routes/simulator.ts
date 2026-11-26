import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { settleChargingNotification } from "../charge.js";
import { db, logSms, logWebhook, randomId } from "../db/index.js";

export const simulatorRouter = Router();

simulatorRouter.post("/charge", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const amountPoisha = Math.max(100, Math.min(10000, Math.round(Number(req.body?.amountBdt ?? 5) * 100)));
  const externalTrxId = randomId("BL-TXN-");
  const correlator = `880144${Date.now()}${"0".repeat(12)}`.slice(0, 31);

  db.prepare(
    `INSERT INTO transactions (external_trx_id, user_id, report_id, amount_bdt, correlator, internal_trx_id, status, simulated)
     VALUES (?, ?, NULL, ?, ?, ?, 'VERIFIED', 1)`,
  ).run(externalTrxId, user.id, amountPoisha, correlator, `911${Date.now()}`);

  const payload = {
    timeStamp: new Date().toISOString(),
    TotalAmount: (amountPoisha / 100).toFixed(2),
    externalTrxId,
    balanceDue: "0",
    statusDetail: "Sandbox charging notification.",
    currency: "BDT",
    version: "1.0",
    internalTrxId: `911${Date.now()}`,
    paidAmount: (amountPoisha / 100).toFixed(2),
    referenceId: correlator,
    statusCode: "S1000",
  };
  logWebhook("caas", "in", payload, "S1000");
  const tx = settleChargingNotification(payload);
  logSms(
    user.id,
    "in",
    "21213",
    `[Banglalink CaaS] Charged BDT ${(amountPoisha / 100).toFixed(2)} for PitchMirror sandbox evaluation.`,
  );

  res.json({ statusCode: "S1000", statusDetail: "Sandbox charge settled.", transaction: tx, payload });
});
