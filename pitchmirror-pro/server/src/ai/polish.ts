import { z } from "zod";
import { config } from "../config.js";
import { generateStructured } from "./openrouter.js";

const PolishSchema = z.object({
  polished: z.string().max(2000).default(""),
});

const SYSTEM_PROMPT = `You rewrite a spoken interview answer into clear, natural spoken English.
Rules:
- Preserve every fact, name, number, example and outcome from the transcript.
- Invent nothing. Do not add results or details that were not spoken.
- Keep the same meaning and roughly the same length.
- Use first person and natural spoken English.
- Remove filler words, repetition, false starts and Bangla code-switching.
- Keep the answer in a logical order. For behavioural answers use STAR order when present.
- Return "" only when the transcript has no intelligible words or is under 8 words.
- If the transcript is off-topic or incomplete, clean what was actually said. Do not invent an answer.
- Return JSON only, no markdown: {"polished":"..."}`;

function stripPii(text: string): string {
  return text
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]");
}

export async function polishTranscript(input: {
  transcript: string;
  mode: string;
  prompt: string;
}): Promise<{ polished: string; model: string }> {
  if (!config.openrouterEvalApiKey) {
    throw new Error("OPENROUTER_EVAL_API_KEY is not configured.");
  }
  const transcript = stripPii(input.transcript).slice(0, 6000);
  const prompt = stripPii(input.prompt).slice(0, 500);
  const { data, model } = await generateStructured(
    SYSTEM_PROMPT,
    `Mode: ${input.mode}\nQuestion: ${prompt}\nTranscript:\n${transcript}`,
    PolishSchema,
    1600,
    18000,
    4,
    { enabled: false },
    config.openrouterEvalApiKey,
  );
  const polished = data.polished.trim().slice(0, 2000);
  if (polished.length < 20) return { polished: "", model };
  const numbers = (value: string) =>
    new Set((value.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? []).map((item) => item.replace(/%$/, "")));
  const sourceNumbers = numbers(transcript);
  const inventedNumber = [...numbers(polished)].some((item) => !sourceNumbers.has(item));
  if (inventedNumber) return { polished: "", model };
  return { polished, model };
}
