import express from "express";
import cookieParser from "cookie-parser";
import { config, describeConfig } from "./config.js";
import { dbFile, db } from "./db/index.js";
import { startJobs } from "./jobs.js";
import { authRouter } from "./routes/auth.js";
import { sessionsRouter } from "./routes/sessions.js";
import { billingRouter } from "./routes/billing.js";
import { smsRouter } from "./routes/sms.js";
import { cohortsRouter } from "./routes/cohorts.js";
import { simulatorRouter } from "./routes/simulator.js";
import { videoRouter, startVideoRetention } from "./routes/video.js";
import { orgRouter } from "./routes/orgs.js";
import { aiRouter } from "./routes/ai.js";
import { webhooksRouter } from "./webhooks/applink.js";

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Malformed JSON on Applink webhooks must still return 200 S1000 (4xx/5xx triggers redelivery)
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
    if (req.path.startsWith("/api/applink")) {
      res.status(200).json({ statusCode: "S1000", statusDetail: "Success" });
      return;
    }
    res.status(400).json({ statusCode: "E1312", statusDetail: "Malformed JSON body." });
    return;
  }
  next(err);
});

app.get("/api/health", (_req, res) => {
  const reports = db.prepare("SELECT COUNT(*) AS n FROM reports").get() as { n: number };
  res.json({
    ok: true,
    service: "pitchmirror-api",
    mode: config.mode,
    simulatorEnabled: config.simulatorEnabled,
    db: dbFile,
    reports: reports.n,
    config: describeConfig(),
    capabilities: [
      "auth.otp+jwt",
      "sessions.analyze+persist",
      "reports",
      "billing.caas.two-step",
      "billing.subscription",
      "sms.send+cheat-sheet",
      "cohorts",
      "webhooks.all-four",
      "jobs.reconcile+reminders",
      ...(config.simulatorEnabled ? ["simulator"] : []),
    ],
  });
});

app.use("/api/auth", authRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api", sessionsRouter);
app.use("/api", videoRouter);
app.use("/api", orgRouter);
app.use("/api/billing", billingRouter);
app.use("/api/sms", smsRouter);
app.use("/api/cohorts", cohortsRouter);
app.use("/api/simulator", (req, res, next) => {
  if (!config.simulatorEnabled) {
    res.status(404).json({
      statusCode: "E1309",
      statusDetail: "Simulator is disabled in this environment.",
    });
    return;
  }
  next();
});
app.use("/api/simulator", simulatorRouter);
app.use("/api/ai", aiRouter);
app.use("/api/applink", webhooksRouter);

app.use((_req, res) => {
  res.status(404).json({ statusCode: "E1315", statusDetail: "Route not found." });
});

startJobs();
startVideoRetention();

app.listen(config.port, () => {
  console.log(`PitchMirror API on :${config.port} (mode: ${config.mode})`);
  console.log(`SQLite: ${dbFile}`);
});
