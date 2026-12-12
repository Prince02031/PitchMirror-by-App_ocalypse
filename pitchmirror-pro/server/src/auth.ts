import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.js";
import { demoUser, userById, type UserRow } from "./db/index.js";

const COOKIE = "pm_token";
const GUEST_COOKIE = "pm_guest";
const GUEST_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthedRequest extends Request {
  user: UserRow;
}

/** A request that may carry a real session, but does not require one. */
export interface OptionalAuthRequest extends Request {
  user?: UserRow;
  rateKey: string;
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

/**
 * Allows guest access while still attaching a real user when a valid session exists.
 * Guests get a long-lived browser cookie so AI rate limits are not shared by everyone
 * behind the same proxy. Billing and report ownership continue to use withUser().
 */
export function withOptionalUser(req: Request, res: Response, next: NextFunction): void {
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

  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  const existingGuest = cookies?.[GUEST_COOKIE];
  if (!user && !existingGuest) {
    res.cookie(GUEST_COOKIE, randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      secure: config.nodeEnv === "production",
      maxAge: GUEST_TTL_MS,
      path: "/",
    });
  }

  const ip = req.ip ?? "unknown";
  (req as OptionalAuthRequest).user = user;
  (req as OptionalAuthRequest).rateKey = user
    ? `user:${user.id}`
    : existingGuest
      ? `guest:${existingGuest}:${ip}`
      : `guest:ip:${ip}`;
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
