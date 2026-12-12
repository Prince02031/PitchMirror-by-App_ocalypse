import { z } from "zod";
import { config } from "../config.js";
import { isFaithful } from "./fidelity.js";
import { generateStructured } from "./openrouter.js";
import { cleanPolishedText } from "./textClean.js";

const AssessmentSchema = z.object({
  onTopic: z.boolean(),
  relevance: z.number().min(0).max(9),
  coherence: z.number().min(0).max(9),
  lexical: z.number().min(0).max(9),
  grammar: z.number().min(0).max(9),
  reason: z.string().max(300).default(""),
});

const PolishSchema = z.object({
  polished: z.string().max(2000).default(""),
  assessment: AssessmentSchema.optional(),
});

const SYSTEM_PROMPT = `You rewrite a spoken interview answer into clear, natural spoken English.
Rules:
- Preserve every fact, name, number, example and outcome from the transcript.
- Invent nothing. Do not add results or details that were not spoken.
- Keep the same meaning and roughly the same length.
- Use first person and natural spoken English.
- Remove filler words and Bangla code-switching. Remove: um, uh, erm, er, hmm, yeah, actually,
  basically, literally, you know, i mean, sort of, kind of, mane, ashole, aita. Keep "like"
  only when it is a verb meaning enjoy.
- Keep the answer in a logical order. For behavioural answers use STAR order when present.
- Return "" only when the transcript has no intelligible words or is under 8 words.
- If the transcript is off-topic or incomplete, clean what was actually said. Do not invent an answer.
- When Mode is ielts, also assess the content: relevance to the question, coherence, lexical range
  and grammatical range, each 0-9. Set onTopic=false when the answer does not address the question.
  Do not reward fluent nonsense. Pronunciation cannot be judged from text.
- Return JSON only, no markdown: {"polished":"...","assessment":{"onTopic":true,"relevance":6,"coherence":6,"lexical":6,"grammar":6,"reason":"..."}}`;

function stripPii(text: string): string {
  return text
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]");
}

/** Deterministic cleanup used when the model is unavailable or returns nothing usable. */
export function fallbackPolish(transcript: string): string {
  const cleaned = cleanPolishedText(transcript).slice(0, 2000);
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  return words >= 8 ? cleaned : "";
}

export async function polishTranscript(input: {
  transcript: string;
  mode: string;
  prompt: string;
}): Promise<{
  polished: string;
  model: string;
  assessment?: {
    onTopic: boolean;
    relevance: number;
    coherence: number;
    lexical: number;
    grammar: number;
    reason: string;
  };
}> {
  const transcript = stripPii(input.transcript).slice(0, 6000);
  const prompt = stripPii(input.prompt).slice(0, 500);
  const sourceWords = transcript.split(/\s+/).filter(Boolean).length;
  const fallback = fallbackPolish(transcript);
  if (sourceWords < 8) {
    return { polished: "", model: "", assessment: undefined };
  }
  if (!config.openrouterEvalApiKey) {
    return { polished: fallback, model: "", assessment: undefined };
  }

  try {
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
    const polishedRaw = cleanPolishedText(data.polished).slice(0, 2000);
    const polished = isFaithful(transcript, polishedRaw) ? polishedRaw : "";
    const clampBand = (value: number) => Math.max(0, Math.min(9, Math.round(value * 2) / 2));
    const assessment = data.assessment
      ? {
          onTopic: data.assessment.onTopic,
          relevance: clampBand(data.assessment.relevance),
          coherence: clampBand(data.assessment.coherence),
          lexical: clampBand(data.assessment.lexical),
          grammar: clampBand(data.assessment.grammar),
          reason: data.assessment.reason.trim().slice(0, 300),
        }
      : undefined;
    if (polished.length < 20) return { polished: fallback, model, assessment };
    const polishedWords = polished.split(/\s+/).filter(Boolean).length;
    if (polishedWords > sourceWords * 2 + 10) {
      return { polished: fallback, model, assessment };
    }
    const numbers = (value: string) =>
      new Set((value.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? []).map((item) => item.replace(/%$/, "")));
    const sourceNumbers = numbers(transcript);
    const inventedNumber = [...numbers(polished)].some((item) => !sourceNumbers.has(item));
    if (inventedNumber) return { polished: fallback, model, assessment };
    return { polished: polished || fallback, model, assessment };
  } catch {
    return { polished: fallback, model: "", assessment: undefined };
  }
}
