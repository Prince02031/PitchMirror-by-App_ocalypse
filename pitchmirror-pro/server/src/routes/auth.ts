import { Router } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { applink } from "../applink/client.js";
import { issueSession, withSession, type AuthedRequest } from "../auth.js";
import { db, ensureFirebaseUser, ensureUser, logWebhook } from "../db/index.js";

export const authRouter = Router();

interface OtpRow {
  key: string;
  code: string;
  expires_at: number;
  attempts: number;
}

const TEL = /^tel:8801[3-9]\d{8}$/;

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
let certCache: { fetchedAt: number; certs: Record<string, string> } | null = null;

async function firebaseCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() - certCache.fetchedAt < 60 * 60 * 1000) {
    return certCache.certs;
  }
  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) throw new Error("Could not load Firebase signing certificates.");
  const certs = (await response.json()) as Record<string, string>;
  certCache = { fetchedAt: Date.now(), certs };
  return certs;
}

authRouter.post("/firebase", async (req, res) => {
  if (!config.firebaseProjectId) {
    res.status(503).json({
      statusCode: "E1309",
      statusDetail: "Firebase institution login is not configured.",
    });
    return;
  }
  const idToken = String(req.body?.idToken ?? "");
  if (!idToken) {
    res.json({ statusCode: "E1312", statusDetail: "Firebase ID token is required." });
    return;
  }
  try {
    const decoded = jwt.decode(idToken, { complete: true }) as {
      header?: { kid?: string };
    } | null;
    const kid = decoded?.header?.kid;
    if (!kid) throw new Error("Missing token key id.");
    const certs = await firebaseCerts();
    const cert = certs[kid];
    if (!cert) throw new Error("Unknown token key.");
    const payload = jwt.verify(idToken, cert, {
      algorithms: ["RS256"],
      audience: config.firebaseProjectId,
      issuer: `https://securetoken.google.com/${config.firebaseProjectId}`,
    }) as jwt.JwtPayload;

    const uid = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email : null;
    const provider = (payload.firebase as { sign_in_provider?: string } | undefined)
      ?.sign_in_provider;
    if (
      !uid ||
      !email ||
      payload.email_verified !== true ||
      !["google.com", "emailLink", "password"].includes(provider ?? "")
    ) {
      res.json({
        statusCode: "E1314",
        statusDetail: "Use a verified Google or email-link account.",
      });
      return;
    }

    const user = ensureFirebaseUser(uid, email);
    issueSession(res, user);
    logWebhook("auth", "in", { provider }, "S1000");
    res.json({
      statusCode: "S1000",
      statusDetail: "Success",
      subscriptionStatus: user.sub_status,
    });
  } catch {
    res.json({ statusCode: "E1314", statusDetail: "Invalid or expired Firebase token." });
  }
});

authRouter.post("/otp/request", async (req, res) => {
  const msisdn = String(req.body?.msisdn ?? "");
  if (!TEL.test(msisdn)) {
    res.json({ statusCode: "E1325", statusDetail: "Invalid tel: address format." });
    return;
  }

  if (config.mode === "live") {
    try {
      const response = await applink.requestOtp(msisdn);
      const referenceNo = String(response.referenceNo ?? "");
      db.prepare(
        `INSERT INTO otps (key, code, expires_at, attempts) VALUES (?, ?, ?, 0)
         ON CONFLICT(key) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0`,
      ).run(msisdn, referenceNo, Date.now() + 5 * 60 * 1000);
      logWebhook("otp", "out", { msisdn, referenceNo: "***" }, "S1000");
      res.json({ statusCode: "S1000", statusDetail: "Success", referenceNo });
    } catch (error) {
      // If the subscriber is already registered on Banglalink, /otp/request returns E1351.
      // Confirm via getSubscriberChargingInfo and send a sign-in code via /sms/send instead.
      try {
        const info = await applink.chargingInfo([msisdn]);
        const list = Array.isArray(info.subscriberInfo) ? info.subscriberInfo : [];
        const status = String((list[0] as { subscriptionStatus?: string } | undefined)?.subscriptionStatus ?? "").toUpperCase();
        if (status.startsWith("REGISTERED") || status.startsWith("TRIAL")) {
          const code = String(Math.floor(100000 + Math.random() * 900000));
          await applink.sendSms(
            [msisdn],
            `[PitchMirror] Already subscribed. Your sign-in code is ${code}. Valid for 5 minutes.`,
          );
          db.prepare(
            `INSERT INTO otps (key, code, expires_at, attempts) VALUES (?, ?, ?, 0)
             ON CONFLICT(key) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0`,
          ).run(msisdn, `sms:${code}`, Date.now() + 5 * 60 * 1000);
          logWebhook("otp", "out", { msisdn, channel: "sms-signin", status }, "S1000");
          res.json({
            statusCode: "S1000",
            statusDetail: "Already registered on Banglalink. Sign-in code sent via SMS.",
            alreadyRegistered: true,
          });
          return;
        }
      } catch {
        /* fall through to original OTP error */
      }
      const code = error instanceof Error && "statusCode" in error ? String(error.statusCode) : "E1601";
      res.json({ statusCode: code, statusDetail: "OTP request failed at the platform." });
    }
    return;
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.prepare(
    `INSERT INTO otps (key, code, expires_at, attempts) VALUES (?, ?, ?, 0)
     ON CONFLICT(key) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0`,
  ).run(msisdn, code, Date.now() + 5 * 60 * 1000);
  logWebhook("otp", "out", { msisdn, status: "simulated" }, "S1000");
  res.json({ statusCode: "S1000", statusDetail: "Success", referenceNo: `sim-${Date.now()}`, demoOtp: code });
});

authRouter.post("/otp/verify", async (req, res) => {
  const msisdn = String(req.body?.msisdn ?? "");
  const otp = String(req.body?.otp ?? "");
  if (!TEL.test(msisdn)) {
    res.json({ statusCode: "E1325", statusDetail: "Invalid tel: address format." });
    return;
  }
  const row = db.prepare("SELECT * FROM otps WHERE key = ?").get(msisdn) as OtpRow | undefined;
  if (!row) {
    res.json({ statusCode: "E1851", statusDetail: "OTP request has expired." });
    return;
  }
  if (Date.now() > row.expires_at) {
    db.prepare("DELETE FROM otps WHERE key = ?").run(msisdn);
    res.json({ statusCode: "E1851", statusDetail: "OTP request has expired." });
    return;
  }
  if (row.attempts >= 5) {
    res.json({ statusCode: "E1850", statusDetail: "Too many attempts. Request a fresh OTP." });
    return;
  }

  const isLocalSms = row.code.startsWith("sms:");
  let ok = false;
  if (isLocalSms) {
    ok = otp.trim() === row.code.slice(4);
  } else if (config.mode === "live") {
    try {
      const response = await applink.verifyOtp(row.code, otp.trim());
      ok = response.statusCode === "S1000";
    } catch {
      ok = false;
    }
  } else {
    ok = otp.trim() === row.code;
  }

  if (!ok) {
    db.prepare("UPDATE otps SET attempts = attempts + 1 WHERE key = ?").run(msisdn);
    res.json({ statusCode: "E1850", statusDetail: "Invalid OTP." });
    return;
  }

  db.prepare("DELETE FROM otps WHERE key = ?").run(msisdn);
  const user = ensureUser(msisdn);
  if (isLocalSms) {
    db.prepare(
      "UPDATE users SET otp_verified = 1, sub_status = 'REGISTERED', sub_confirmed_at = datetime('now') WHERE id = ?",
    ).run(user.id);
    user.sub_status = "REGISTERED";
  } else {
    db.prepare("UPDATE users SET otp_verified = 1 WHERE id = ?").run(user.id);
  }
  issueSession(res, user);
  logWebhook("otp", "in", { msisdn, status: "verified" }, "S1000");
  res.json({ statusCode: "S1000", statusDetail: "Success", subscriptionStatus: user.sub_status });
});

authRouter.get("/me", withSession, (req, res) => {
  const user = (req as AuthedRequest).user;
  res.json({
    statusCode: "S1000",
    user: {
      id: user.id,
      msisdn: user.msisdn,
      email: user.email ?? null,
      firebase: Boolean(user.firebase_uid),
    },
  });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie("pm_token", { path: "/" });
  res.json({ statusCode: "S1000", statusDetail: "Success" });
});
