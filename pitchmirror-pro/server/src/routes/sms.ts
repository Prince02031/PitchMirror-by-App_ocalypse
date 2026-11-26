import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { config } from "../config.js";
import { applink } from "../applink/client.js";
import { db, logSms, logWebhook, type ReportRow } from "../db/index.js";

export const smsRouter = Router();

interface SendBody {
  to?: string | string[];
  message?: string;
}

smsRouter.post("/send", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const body = req.body as SendBody;
  const destinations = Array.isArray(body.to) ? body.to : body.to ? [body.to] : [];
  const message = String(body.message ?? "");
  if (destinations.length === 0 || !message) {
    res.json({ statusCode: "E1312", statusDetail: "to and message are required." });
    return;
  }
  if (destinations.includes("tel:all")) {
    res.json({ statusCode: "E1312", statusDetail: "Broadcast requires the dedicated guarded path." });
    return;
  }

  if (config.mode === "live") {
    try {
      const response = await applink.sendSms(destinations, message);
      res.json(response);
      return;
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      res.json({ statusCode: code, statusDetail: "SMS send failed." });
      return;
    }
  }

  logSms(user.id, "out", destinations[0], message, "sent");
  logWebhook("sms", "out", { destinations, message: "***" }, "S1000");
  res.json({
    statusCode: "S1000",
    statusDetail: "Success",
    requestId: `local-${Date.now()}`,
    destinationResponses: destinations.map((address) => ({
      address,
      statusCode: "S1000",
      statusDetail: "Success",
      messageId: `msg-${Date.now()}`,
    })),
  });
});

smsRouter.post("/cheat-sheet", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  const reportId = String(req.body?.reportId ?? "");
  const row = db
    .prepare("SELECT * FROM reports WHERE id = ? AND user_id = ?")
    .get(reportId, user.id) as ReportRow | undefined;
  if (!row) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  const report = JSON.parse(row.report_json) as { analysis?: { topFixes?: string[] } };
  const fixes = report.analysis?.topFixes ?? [];
  const message = `[PitchMirror SMS] ${fixes.slice(0, 2).join(" ")}`.slice(0, 300);
  logSms(user.id, "out", user.msisdn, message, "sent");
  res.json({ statusCode: "S1000", statusDetail: "Success", message });
});
