import { config } from "../config.js";
import { z } from "zod";

export interface PlanStage {
  id: string;
  kind: "prep" | "response";
  title: string;
  prompt: string;
  detail?: string;
  durationSec: number;
  competency?: string;
  part?: string;
  notes?: boolean;
}

export class AiUnavailableError extends Error {
  attempts: { model: string; reason: string }[];

  constructor(attempts: { model: string; reason: string }[]) {
    super("No free AI model could produce a valid plan.");
    this.attempts = attempts;
  }
}

interface OpenRouterModel {
  id: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}

let discoveryCache: { at: number; models: string[] } | null = null;
const DISCOVERY_TTL_MS = 10 * 60 * 1000;

/**
 * Ask OpenRouter which free text models exist right now. The configured chain can
 * go stale (model retired, renamed, moved off free); discovery keeps a live list.
 */
export async function discoverFreeModels(): Promise<string[]> {
  if (discoveryCache && Date.now() - discoveryCache.at < DISCOVERY_TTL_MS) {
    return discoveryCache.models;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${config.openrouterBaseUrl}/models`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { data?: OpenRouterModel[] };
    const models = (body.data ?? [])
      .filter((model) => model.id.endsWith(":free"))
      .filter(
        (model) =>
          (model.pricing?.prompt ?? "0") === "0" &&
          (model.pricing?.completion ?? "0") === "0",
      )
      .filter(
        (model) =>
          !model.architecture?.output_modalities ||
          model.architecture.output_modalities.includes("text"),
      )
      .filter((model) => (model.context_length ?? 0) >= 4096)
      .sort((a, b) => (b.context_length ?? 0) - (a.context_length ?? 0))
      .map((model) => model.id);
    if (models.length > 0) discoveryCache = { at: Date.now(), models };
    console.log(`[ai] discovered ${models.length} free text models`);
    return models;
  } finally {
    clearTimeout(timer);
  }
}

function extractJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON object in model output.");
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function callModel<T>(
  model: string,
  system: string,
  user: string,
  schema: z.ZodType<T>,
  maxTokens: number,
  reasoning: { effort?: "low" | "medium" | "high"; enabled?: boolean } | undefined,
  apiKey: string,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${config.openrouterBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": config.openrouterSiteUrl,
        "X-Title": config.openrouterAppName,
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        max_tokens: maxTokens,
        ...(reasoning ? { reasoning } : {}),
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`HTTP ${response.status}: ${detail.slice(0, 160)}`);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    return schema.parse(extractJson(content));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Try the configured chain plus every live free model, twice, and return the first
 * response that matches the schema. All failures are logged with the model name.
 */
export async function generateStructured<T>(
  system: string,
  user: string,
  schema: z.ZodType<T>,
  maxTokens = 700,
  deadlineMs = 22000,
  modelLimit = 6,
  reasoning?: { effort?: "low" | "medium" | "high"; enabled?: boolean },
  apiKey = config.openrouterApiKey,
): Promise<{ data: T; model: string }> {
  if (!apiKey) throw new AiUnavailableError([{ model: "-", reason: "No API key" }]);
  const attempts: { model: string; reason: string }[] = [];
  const deadline = Date.now() + deadlineMs;
  const discovered = await discoverFreeModels().catch((error: unknown) => {
    console.error(
      `[ai] discovery failed: ${error instanceof Error ? error.message : "unknown"}`,
    );
    return [] as string[];
  });
  const models = [...new Set([...config.openrouterModels, ...discovered])].slice(0, modelLimit);
  console.log(`[ai] candidate list: ${models.length} models`);

  const record = (model: string, reason: string) => {
    attempts.push({ model, reason });
    console.error(`[ai] ${model} failed: ${reason}`);
  };

  for (const model of models) {
    if (Date.now() > deadline) {
      record(model, "Skipped: total deadline reached");
      throw new AiUnavailableError(attempts);
    }
    try {
      const data = await callModel(model, system, user, schema, maxTokens, reasoning, apiKey);
      console.log(`[ai] structured output via ${model}`);
      return { data, model };
    } catch (error) {
      record(model, error instanceof Error ? error.message.slice(0, 160) : "unknown");
    }
  }

  throw new AiUnavailableError(attempts);
}
