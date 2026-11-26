import { db, type TxRow } from "./db/index.js";

interface NotificationPayload {
  externalTrxId?: string;
  paidAmount?: string;
  balanceDue?: string;
  statusCode?: string;
  internalTrxId?: string;
  referenceId?: string;
  TotalAmount?: string;
  currency?: string;
  timeStamp?: string;
}

function poisha(value: string | undefined): number {
  const amount = Number.parseFloat(value ?? "0");
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

export function settleChargingNotification(payload: NotificationPayload): TxRow | null {
  const externalTrxId = String(payload.externalTrxId ?? "");
  const tx = db.prepare("SELECT * FROM transactions WHERE external_trx_id = ?").get(externalTrxId) as
    | TxRow
    | undefined;
  if (!tx) return null;
  if (tx.status === "SETTLED") return tx;

  const paid = poisha(payload.paidAmount ?? payload.TotalAmount);
  const due = poisha(payload.balanceDue);
  let status: TxRow["status"] = "FAILED";
  const code = String(payload.statusCode ?? "");
  if (code === "S1000" && paid >= tx.amount_bdt && due === 0) status = "SETTLED";
  else if (paid > 0 && (due > 0 || code.startsWith("P"))) status = "PARTIAL";

  db.prepare(
    `UPDATE transactions SET status = ?, paid_amount = ?, balance_due = ?,
       internal_trx_id = COALESCE(?, internal_trx_id),
       last_notification_at = datetime('now'), updated_at = datetime('now')
     WHERE external_trx_id = ?`,
  ).run(status, paid, due, payload.internalTrxId ?? null, externalTrxId);

  if (status === "SETTLED" && tx.report_id) {
    db.prepare("UPDATE reports SET unlocked = 1 WHERE id = ?").run(tx.report_id);
  }

  return db.prepare("SELECT * FROM transactions WHERE external_trx_id = ?").get(externalTrxId) as TxRow;
}
