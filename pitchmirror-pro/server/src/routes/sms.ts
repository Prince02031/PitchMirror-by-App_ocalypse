import { Router } from "express";
import { withUser, type AuthedRequest } from "../auth.js";
import { config } from "../config.js";
import { applink } from "../applink/client.js";
import { db, logSms, logWebhook, subscriptionActive, type ReportRow } from "../db/index.js";
import { buildCheatSheetMessage, type CheatSheetReport } from "../cheatSheet.js";
import { polishTranscript } from "../ai/polish.js";
import { isFaithful } from "../ai/fidelity.js";
import { hasOrgLearnerAccess } from "../orgAccess.js";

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
  const report = {
    ...(JSON.parse(row.report_json) as CheatSheetReport),
    unlocked: row.unlocked === 1 || subscriptionActive(user) || hasOrgLearnerAccess(user.id),
  } as CheatSheetReport;

  const transcript = String(report.analysis?.transcript ?? "").trim();
  const transcriptWords = transcript.split(/\s+/).filter(Boolean).length;
  const existingSay = report.analysis?.sayThisInstead?.trim() ?? "";
  const existingSayWords = existingSay.split(/\s+/).filter(Boolean).length;
  if (
    existingSay &&
    transcriptWords > 0 &&
    (!isFaithful(transcript, existingSay) || existingSayWords > transcriptWords * 2 + 10)
  ) {
    report.analysis = { ...report.analysis, sayThisInstead: "" };
  }

  if (
    report.unlocked !== false &&
    !report.analysis?.sayThisInstead?.trim() &&
    config.openrouterEvalApiKey
  ) {
    if (transcriptWords >= 8) {
      try {
        const polished = await polishTranscript({
          transcript,
          mode: report.mode ?? "job",
          prompt: report.prompt ?? "",
        });
        if (polished.polished) {
          report.analysis = {
            ...report.analysis,
            sayThisInstead: polished.polished,
          };
          const stored = JSON.parse(row.report_json) as CheatSheetReport;
          stored.analysis = report.analysis;
          db.prepare("UPDATE reports SET report_json = ? WHERE id = ?").run(
            JSON.stringify(stored),
            reportId,
          );
        }
      } catch {
        /* fall back to delivery metrics */
      }
    }
  }

  const message = buildCheatSheetMessage(report);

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
