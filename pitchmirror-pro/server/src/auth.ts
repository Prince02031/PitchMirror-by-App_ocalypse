import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.js";
import { demoUser, userById, type UserRow } from "./db/index.js";

const COOKIE = "pm_token";

export interface AuthedRequest extends Request {
  user: UserRow;
}

export function issueSession(res: Response, user: UserRow): void {
  const token = jwt.sign({ uid: user.id, msisdn: user.msisdn }, config.jwtSecret, {
    expiresIn: "7d",
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function readToken(req: Request): string | null {
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  const fromCookie = cookies?.[COOKIE];
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return null;
}

export function withUser(req: Request, res: Response, next: NextFunction): void {
  let user: UserRow | undefined;
  const token = readToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret) as { uid?: number };
      if (payload.uid) user = userById(payload.uid);
    } catch {
      /* expired or invalid */
    }
  }
  if (!user && config.mode === "live") {
    res.status(401).json({
      statusCode: "E1313",
      statusDetail: "Authentication required. Verify your Banglalink number first.",
    });
    return;
  }
  // Re-read the demo row so subscription/profile changes are never served stale.
  const fallback = userById(demoUser.id) ?? demoUser;
  (req as AuthedRequest).user = user ?? fallback;
  next();
}

/** Requires a real session in every mode; no demo fallback. */
export function withSession(req: Request, res: Response, next: NextFunction): void {
  const token = readToken(req);
  let user: UserRow | undefined;
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret) as { uid?: number };
      if (payload.uid) user = userById(payload.uid);
    } catch {
      /* expired or invalid */
    }
  }
  if (!user) {
    res.status(401).json({
      statusCode: "E1313",
      statusDetail: "Authentication required.",
    });
    return;
  }
  (req as AuthedRequest).user = user;
  next();
}
