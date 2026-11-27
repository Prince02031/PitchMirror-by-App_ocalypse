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
      const requestId = typeof response.requestId === "string" ? response.requestId : null;
      logSms(user.id, "out", destinations[0], message, "sent", requestId);
      logWebhook("sms", "out", { destinations, requestId, statusCode: response.statusCode }, String(response.statusCode ?? "S1000"));
      res.json(response);
      return;
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      logWebhook("sms", "out", { destinations, error: code }, code);
      res.json({ statusCode: code, statusDetail: "SMS send failed." });
      return;
    }
  }

  const localReqId = `local-${Date.now()}`;
  logSms(user.id, "out", destinations[0], message, "sent", localReqId);
  logWebhook("sms", "out", { destinations, requestId: localReqId, message: "***" }, "S1000");
  res.json({
    statusCode: "S1000",
    statusDetail: "Success",
    requestId: localReqId,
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
  const message = `[PitchMirror SMS] ${fixes.slice(0, 2).join(" ") || "Hold steady lens gaze and pace 135-155 WPM."}`.slice(0, 300);

  if (config.mode === "live") {
    try {
      const response = await applink.sendSms([user.msisdn], message);
      const requestId = typeof response.requestId === "string" ? response.requestId : null;
      logSms(user.id, "out", user.msisdn, message, "sent", requestId);
      logWebhook("sms", "out", { kind: "cheat-sheet", reportId, requestId, subscriberId: user.msisdn }, String(response.statusCode ?? "S1000"));
      res.json({ statusCode: "S1000", statusDetail: "Success", requestId, message });
      return;
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      logWebhook("sms", "out", { kind: "cheat-sheet", reportId, subscriberId: user.msisdn, error: code }, code);
      res.json({ statusCode: code, statusDetail: "Cheat-sheet SMS send failed." });
      return;
    }
  }

  const localReqId = `local-cs-${Date.now()}`;
  logSms(user.id, "out", user.msisdn, message, "sent", localReqId);
  logWebhook("sms", "out", { kind: "cheat-sheet", reportId, requestId: localReqId, subscriberId: user.msisdn }, "S1000");
  res.json({ statusCode: "S1000", statusDetail: "Success", requestId: localReqId, message });
});
