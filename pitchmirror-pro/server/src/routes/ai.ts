import { Router, type Response } from "express";
import { z } from "zod";
import { withOptionalUser, type OptionalAuthRequest } from "../auth.js";
import { config } from "../config.js";
import { AiUnavailableError, discoverFreeModels } from "../ai/openrouter.js";
import { generateInterviewPlan } from "../ai/interview.js";
import { generateIeltsPlan } from "../ai/ielts.js";
import { evaluateInterviewAnswers } from "../ai/evaluate.js";
import { fallbackPolish, polishTranscript } from "../ai/polish.js";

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

const EvaluateAnswerRequest = z.object({
  questionId: z.string().trim().min(1).max(80),
  question: z.string().trim().min(3).max(500),
  transcript: z.string().trim().min(8).max(6000),
  durationSec: z.number().min(1).max(600).optional(),
});

const EvaluateRequest = z.object({
  answers: z.array(EvaluateAnswerRequest).min(1).max(5),
});

const PolishRequest = z.object({
  transcript: z.string().trim().min(20).max(6000),
  mode: z.string().trim().min(2).max(30),
  prompt: z.string().trim().max(500).default(""),
});

// In-memory rate limit; no chat or plan history is stored.
const buckets = new Map<string, number[]>();
const PLAN_LIMIT_PER_HOUR = 10;
const EVALUATE_LIMIT_PER_HOUR = 30;

function allow(kind: "plan" | "evaluate", rateKey: string, limit: number): boolean {
  const key = `${kind}:${rateKey}`;
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((stamp) => now - stamp < 60 * 60 * 1000);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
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
  const authRefused = error.attempts.some((item) => /HTTP 40[13]/.test(item.reason));
  res.json({
    statusCode: "E1601",
    statusDetail: authRefused
      ? `OpenRouter rejected the API key (${summary}). Replace OPENROUTER_API_KEY or OPENROUTER_EVAL_API_KEY on the server, or use the predefined set.`
      : allRateLimited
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
    evaluationEnabled: Boolean(config.openrouterEvalApiKey),
    models: config.openrouterApiKey ? config.openrouterModels : [],
    discovered,
    poolSize: new Set([...config.openrouterModels, ...discovered]).size,
    scope: "interview+ielts",
  });
});

aiRouter.post("/interview/plan", withOptionalUser, async (req, res) => {
  const rateKey = (req as OptionalAuthRequest).rateKey;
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
  if (!allow("plan", rateKey, PLAN_LIMIT_PER_HOUR)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI plan limit reached (${PLAN_LIMIT_PER_HOUR} per hour). Use the predefined set.`,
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

aiRouter.post("/interview/evaluate", withOptionalUser, async (req, res) => {
  const rateKey = (req as OptionalAuthRequest).rateKey;
  if (!config.openrouterEvalApiKey) {
    res.json({
      statusCode: "E1309",
      statusDetail: "AI STAR evaluation is not configured (OPENROUTER_EVAL_API_KEY unset).",
      fallback: true,
    });
    return;
  }
  const parsed = EvaluateRequest.safeParse(req.body);
  if (!parsed.success) {
    res.json({
      statusCode: "E1312",
      statusDetail: "Send 1–5 answers with questionId, question and transcript.",
      fallback: true,
    });
    return;
  }
  if (!allow("evaluate", rateKey, EVALUATE_LIMIT_PER_HOUR)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI evaluation limit reached (${EVALUATE_LIMIT_PER_HOUR} per hour). Rule-based STAR is still available.`,
      fallback: true,
    });
    return;
  }

  try {
    const evaluation = await evaluateInterviewAnswers(parsed.data.answers);
    res.json({
      statusCode: "S1000",
      model: evaluation.model,
      evaluation: { answers: evaluation.answers },
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      unavailable(res, error);
      return;
    }
    res.json({
      statusCode: "E1601",
      statusDetail: "AI STAR evaluation failed. Rule-based STAR is still shown.",
      fallback: true,
    });
  }
});

aiRouter.post("/polish", withOptionalUser, async (req, res) => {
  const rateKey = (req as OptionalAuthRequest).rateKey;
  const parsed = PolishRequest.safeParse(req.body);
  if (!parsed.success) {
    res.json({
      statusCode: "E1312",
      statusDetail: "Send a transcript of 20–6000 characters, a mode, and an optional prompt.",
      fallback: true,
    });
    return;
  }
  if (!allow("evaluate", rateKey, EVALUATE_LIMIT_PER_HOUR)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI evaluation limit reached (${EVALUATE_LIMIT_PER_HOUR} per hour).`,
      fallback: true,
    });
    return;
  }
  if (!config.openrouterEvalApiKey) {
    const fallback = fallbackPolish(parsed.data.transcript);
    res.json({
      statusCode: "S1000",
      model: "",
      polished: fallback,
      fallback: true,
      statusDetail: fallback
        ? "AI rewrite is not configured. Using the cleaned transcript."
        : "AI rewrite is not configured.",
    });
    return;
  }

  try {
    const result = await polishTranscript(parsed.data);
    res.json({
      statusCode: "S1000",
      model: result.model,
      polished: result.polished,
      assessment: result.assessment,
      fallback: !result.model,
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      const fallback = fallbackPolish(parsed.data.transcript);
      if (fallback) {
        res.json({
          statusCode: "S1000",
          model: "",
          polished: fallback,
          fallback: true,
          statusDetail: "AI rewrite failed. Using the cleaned transcript.",
        });
        return;
      }
      unavailable(res, error);
      return;
    }
    res.json({
      statusCode: "E1601",
      statusDetail: "AI rewrite failed. The rule-based report is still available.",
      fallback: true,
    });
  }
});

aiRouter.post("/ielts/plan", withOptionalUser, async (req, res) => {
  const rateKey = (req as OptionalAuthRequest).rateKey;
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
  if (!allow("plan", rateKey, PLAN_LIMIT_PER_HOUR)) {
    res.status(429).json({
      statusCode: "E1318",
      statusDetail: `Free AI plan limit reached (${PLAN_LIMIT_PER_HOUR} per hour). Use the predefined set.`,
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
