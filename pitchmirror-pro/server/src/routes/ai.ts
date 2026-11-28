import { Router, type Response } from "express";
import { z } from "zod";
import { withUser, type AuthedRequest } from "../auth.js";
import { config } from "../config.js";
import { AiUnavailableError, discoverFreeModels } from "../ai/openrouter.js";
import { generateInterviewPlan } from "../ai/interview.js";
import { generateIeltsPlan } from "../ai/ielts.js";

export const aiRouter = Router();

const InterviewRequest = z.object({
  context: z.string().trim().min(10).max(2000),
  difficulty: z.enum(["standard", "strict", "supportive"]).optional(),
});

const IeltsRequest = z.object({
  context: z.string().trim().min(10).max(2000),
  band: z
    .enum(["5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5", "9"])
    .optional(),
});

// In-memory rate limit; no chat or plan history is stored.
const buckets = new Map<number, number[]>();
const LIMIT_PER_HOUR = 10;

function allow(userId: number): boolean {
  const now = Date.now();
  const recent = (buckets.get(userId) ?? []).filter((stamp) => now - stamp < 60 * 60 * 1000);
  if (recent.length >= LIMIT_PER_HOUR) {
    buckets.set(userId, recent);
    return false;
  }
  recent.push(now);
  buckets.set(userId, recent);
  return true;
}

function stripPii(text: string): string {
  return text
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]");
}

function unavailable(res: Response, error: AiUnavailableError): void {
  const summary = summarize(error.attempts);
  const allRateLimited =
    error.attempts.length > 0 && error.attempts.every((item) => /HTTP 429/.test(item.reason));
  res.json({
    statusCode: "E1601",
    statusDetail: allRateLimited
      ? `OpenRouter free daily limit reached (${summary}). Wait for the reset or use the predefined set.`
      : `Free models failed (${summary}). Try again in a minute or use the predefined set.`,
    attempts: error.attempts,
    fallback: true,
  });
}

aiRouter.get("/status", async (_req, res) => {
  const discovered = config.openrouterApiKey
    ? await discoverFreeModels().catch(() => [] as string[])
    : [];
  res.json({
    statusCode: "S1000",
    enabled: Boolean(config.openrouterApiKey),
    models: config.openrouterApiKey ? config.openrouterModels : [],
    discovered,
    poolSize: new Set([...config.openrouterModels, ...discovered]).size,
    scope: "interview+ielts",
  });
});

aiRouter.post("/interview/plan", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  if (!config.openrouterApiKey) {
    res.json({
      statusCode: "E1309",
      statusDetail: "AI question generation is not configured (OPENROUTER_API_KEY unset).",
      fallback: true,
    });
    return;
  }
  const parsed = InterviewRequest.safeParse(req.body);
  if (!parsed.success) {
    res.json({
      statusCode: "E1312",
      statusDetail: "Context must be 10–2000 characters.",
      fallback: true,
    });
    return;
  }
  if (!allow(user.id)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI plan limit reached (${LIMIT_PER_HOUR} per hour). Use the predefined set.`,
      fallback: true,
    });
    return;
  }

  const context = stripPii(parsed.data.context);

  try {
    const plan = await generateInterviewPlan(
      context,
      parsed.data.difficulty ?? "standard",
    );
    res.json({
      statusCode: "S1000",
      plan: {
        mode: "interview",
        context,
        difficulty: plan.difficulty,
        model: plan.model,
        stages: plan.stages,
      },
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      unavailable(res, error);
      return;
    }
    res.json({
      statusCode: "E1601",
      statusDetail: "AI plan generation failed. Use the predefined set.",
      fallback: true,
    });
  }
});

aiRouter.post("/ielts/plan", withUser, async (req, res) => {
  const user = (req as AuthedRequest).user;
  if (!config.openrouterApiKey) {
    res.json({
      statusCode: "E1309",
      statusDetail: "AI question generation is not configured (OPENROUTER_API_KEY unset).",
      fallback: true,
    });
    return;
  }
  const parsed = IeltsRequest.safeParse(req.body);
  if (!parsed.success) {
    res.json({
      statusCode: "E1312",
      statusDetail: "Context must be 10–2000 characters and band must be between 5 and 9 in 0.5 steps.",
      fallback: true,
    });
    return;
  }
  if (!allow(user.id)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI plan limit reached (${LIMIT_PER_HOUR} per hour). Use the predefined set.`,
      fallback: true,
    });
    return;
  }

  const context = stripPii(parsed.data.context);

  try {
    const plan = await generateIeltsPlan(context, parsed.data.band ?? "7");
    res.json({
      statusCode: "S1000",
      plan: {
        mode: "ielts",
        context,
        band: plan.band,
        model: plan.model,
        stages: plan.stages,
      },
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      unavailable(res, error);
      return;
    }
    res.json({
      statusCode: "E1601",
      statusDetail: "AI plan generation failed. Use the predefined set.",
      fallback: true,
    });
  }
});

function summarize(attempts: { model: string; reason: string }[]): string {
  const counts = new Map<string, number>();
  for (const attempt of attempts) {
    const reason = attempt.reason;
    let tag = "error";
    if (/HTTP 429/.test(reason)) tag = "429 rate limit";
    else if (/HTTP 402/.test(reason)) tag = "402 credits";
    else if (/HTTP 40[13]/.test(reason)) tag = "auth refused";
    else if (/HTTP 404|not a valid model|No endpoints found|model.*not found/i.test(reason)) tag = "model missing";
    else if (/HTTP 400/.test(reason)) tag = "bad request";
    else if (/abort|timeout|timed out/i.test(reason)) tag = "timeout";
    else if (/JSON|Zod|Unexpected token|invalid/i.test(reason)) tag = "invalid JSON";
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()].map(([tag, n]) => `${tag} ×${n}`).join(", ") || "no attempts";
}
