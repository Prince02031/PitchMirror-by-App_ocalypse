import { z } from "zod";
import { config } from "../config.js";
import { isFaithful, looksLikeAnswer } from "./fidelity.js";
import { generateStructured } from "./openrouter.js";
import { cleanPolishedText } from "./textClean.js";

const BeatSchema = z.object({
  present: z.boolean(),
  score: z.number().min(0).max(9),
  evidence: z.string().max(300).default(""),
});

const AnswerSchema = z.object({
  questionId: z.string().min(1).max(80),
  situation: BeatSchema,
  task: BeatSchema,
  action: BeatSchema,
  result: BeatSchema,
  rewrite: z.string().max(400).default(""),
  polished: z.string().max(1600).default(""),
});

const EvaluationSchema = z.object({
  answers: z.array(AnswerSchema).min(1).max(5),
});

export interface InterviewAnswerInput {
  questionId: string;
  question: string;
  transcript: string;
  durationSec?: number;
}

export interface InterviewStarEvaluation {
  answers: Array<z.infer<typeof AnswerSchema>>;
  model: string;
}

const SYSTEM_PROMPT = `You evaluate behavioural job-interview answers with the STAR method.
Rules:
- Score each answer independently. Never mix evidence or scores across answers.
- Return exactly one result per input question, with the same questionId.
- For each beat, set present=true only when the speaker actually covers that beat.
  Labels alone are not evidence. Saying "situation", "task", "action" or "result"
  without substantive content means absent.
  situation = concrete context; task = the speaker's responsibility or goal;
  action = specific actions the speaker took; result = an outcome, ideally measurable.
- present=true always requires a non-empty evidence quote from that answer.
- Score each beat 0-9. 0-3 missing or vague, 4-5 partial, 6-7 clear, 8-9 specific and convincing.
- Evidence must quote or paraphrase that answer only, max 20 words. Use "" when absent.
- Ignore grammar, accent, pace and filler words. Judge content only.
- If an answer has fewer than 15 words, mark every beat absent with score 0.
- rewrite: one short improved skeleton only when a beat is missing, max 2 sentences. Otherwise "".
- polished: rewrite the full answer as natural spoken English. Keep the same facts, names,
  numbers and outcome. Invent nothing. Use first person, STAR order, no filler words and no
  Bangla code-switching. Remove: um, uh, erm, er, hmm, yeah, actually, basically, literally,
  you know, i mean, sort of, kind of, mane, ashole, aita. Max 180 words. Return "" if the
  answer is too short or unintelligible.
- Return JSON only, no markdown, no commentary:
{"answers":[{"questionId":"...","situation":{"present":true,"score":7,"evidence":"..."},"task":{"present":true,"score":6,"evidence":"..."},"action":{"present":true,"score":7,"evidence":"..."},"result":{"present":false,"score":2,"evidence":""},"rewrite":"...","polished":"..."}]}`;

function stripPii(text: string): string {
  return text
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]");
}

export async function evaluateInterviewAnswers(
  answers: InterviewAnswerInput[],
): Promise<InterviewStarEvaluation> {
  if (!config.openrouterEvalApiKey) {
    throw new Error("OPENROUTER_EVAL_API_KEY is not configured.");
  }
  const cleaned = answers.map((answer) => ({
    questionId: answer.questionId,
    question: stripPii(answer.question).slice(0, 500),
    transcript: stripPii(answer.transcript).slice(0, 4000),
    durationSec: answer.durationSec,
  }));

  const { data, model } = await generateStructured(
    SYSTEM_PROMPT,
    `Evaluate these interview answers:\n${JSON.stringify({ answers: cleaned })}`,
    EvaluationSchema,
    3000,
    18000,
    4,
    { enabled: false },
    config.openrouterEvalApiKey,
  );

  const wordsOf = (text: string) => (text.match(/[A-Za-z']+/g) ?? []).length;
  const answersById = new Map(cleaned.map((answer) => [answer.questionId, answer]));
  const sanitized = data.answers.map((answer) => {
    const source = answersById.get(answer.questionId);
    const tooShort = !source || wordsOf(source.transcript) < 15;
    const beat = (value: z.infer<typeof BeatSchema>) =>
      tooShort || !value.present || !value.evidence.trim()
        ? { present: false, score: 0, evidence: "" }
        : { ...value, score: Math.round(value.score) };
    const sourceWords = source ? wordsOf(source.transcript) : 0;
    const polishedText = cleanPolishedText(String(answer.polished ?? "")).slice(0, 1600);
    const polishedWords = wordsOf(polishedText);
    const faithful =
      Boolean(source) &&
      looksLikeAnswer(source?.transcript ?? "") &&
      isFaithful(source?.transcript ?? "", polishedText);
    return {
      ...answer,
      situation: beat(answer.situation),
      task: beat(answer.task),
      action: beat(answer.action),
      result: beat(answer.result),
      polished:
        tooShort || !faithful || polishedWords > sourceWords * 2 + 10 ? "" : polishedText,
    };
  });

  return { answers: sanitized, model };
}
