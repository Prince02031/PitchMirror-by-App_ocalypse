import { ARENAS, type ArenaDefinition, type ArenaId } from "./arenas";
import { clamp } from "./format";
import type {
  Mode,
  ReportAnalysis,
  RubricScore,
  StageResult,
  TimelinePin,
  VisionMetrics,
} from "./types";

export interface StageCapture {
  stageId: string;
  title: string;
  prompt: string;
  transcript: string;
  durationSec: number;
  kind: "prep" | "response";
}

export interface RuleInput {
  arena: ArenaId;
  mode: Mode;
  prompt: string;
  transcript: string;
  metrics: VisionMetrics;
  pins: TimelinePin[];
  stages: StageCapture[];
  notes?: string;
}

export const FILLERS = [
  "um",
  "uh",
  "erm",
  "er",
  "like",
  "actually",
  "basically",
  "literally",
  "you know",
  "i mean",
  "sort of",
  "kind of",
  "mane",
  "matlab",
  "ki bole",
  "thik ache",
];

const DISCOURSE = [
  "however",
  "therefore",
  "firstly",
  "secondly",
  "finally",
  "on the other hand",
  "for example",
  "in contrast",
  "as a result",
  "moreover",
  "although",
  "whereas",
  "because",
  "which",
  "while",
];

const THESIS_TERMS = {
  argument: ["contribution", "novel", "propose", "this thesis", "we show", "aim", "research question", "gap"],
  method: ["method", "methodology", "dataset", "sample", "validity", "reliability", "baseline", "evaluation", "participants"],
  evidence: ["result", "results", "improved", "increase", "decrease", "percent", "%", "accuracy", "f1", "significant"],
  critical: ["limitation", "limitations", "however", "threat", "future work", "generalis", "generaliz", "weakness", "alternative"],
};

const STAR_TERMS = {
  situation: ["situation", "project", "team", "company", "when", "context", "at the time", "we were"],
  task: ["task", "goal", "responsible", "needed", "asked", "objective", "had to"],
  action: ["i built", "i led", "i decided", "i implemented", "i analysed", "i analyzed", "i designed", "i ran", "i created", "i fixed", "i organised", "i organized"],
  result: ["result", "increased", "reduced", "saved", "delivered", "improved", "lift", "percent", "%", "growth", "impact"],
};

const NUMBERS = /\b\d+(?:[.,]\d+)?%?\b/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countPhrase(text: string, phrase: string): number {
  const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "gi");
  return (text.match(pattern) ?? []).length;
}

function countTerms(text: string, terms: string[]): number {
  return terms.reduce((total, term) => total + countPhrase(text, term), 0);
}

function clampScore(value: number): number {
  return Math.round(clamp(value, 15, 98));
}

function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[a-z']+/g) ?? []).filter((word) => word.length > 1);
}

function paceScore(wpm: number, ideal = 152): number {
  return clamp(100 - Math.abs(wpm - ideal) * 1.1, 30, 100);
}

function deliveryScore(metrics: VisionMetrics): number {
  const eye = metrics.visionAvailable === false ? 70 : metrics.eyeContact;
  const posture = metrics.visionAvailable === false ? 80 : metrics.posture;
  const pace = paceScore(metrics.wpm);
  const fillers = clamp(100 - metrics.fillers * 11, 20, 100);
  return Math.round(eye * 0.3 + posture * 0.15 + pace * 0.3 + fillers * 0.25);
}

function bandFrom(score: number): number {
  return clamp(Math.round((4 + (score / 100) * 5) * 2) / 2, 4, 9);
}

function starPresence(text: string): Record<keyof typeof STAR_TERMS, boolean> {
  return {
    situation: countTerms(text, STAR_TERMS.situation) > 0,
    task: countTerms(text, STAR_TERMS.task) > 0,
    action: countTerms(text, STAR_TERMS.action) > 0,
    result: countTerms(text, STAR_TERMS.result) > 0 || (text.match(NUMBERS) ?? []).length > 0,
  };
}

function rubricScore(arena: ArenaDefinition, id: string, value: number, note: string): RubricScore {
  const dimension = arena.rubric.find((item) => item.id === id);
  return {
    id,
    label: dimension?.label ?? id,
    score: clampScore(value),
    weight: dimension?.weight ?? 25,
    note,
  };
}

export function starSnapshot(text: string): Record<keyof typeof STAR_TERMS, boolean> {
  return starPresence(text);
}

export function analyseWithRules(input: RuleInput): ReportAnalysis {  const arena = ARENAS[input.arena];
  const text = input.transcript.trim();
  const words = wordsOf(text);
  const wordCount = words.length;
  const minutes = Math.max(0.25, input.metrics.durationSec / 60);
  const hasTranscript = wordCount >= 8;
  const wpm = Math.round(input.metrics.wpm || wordCount / minutes || 0);
  const numbers = (text.match(NUMBERS) ?? []).length;
  const transcriptFillers = FILLERS.reduce((total, filler) => total + countPhrase(text, filler), 0);
  const fillers = hasTranscript ? transcriptFillers : input.metrics.fillers;
  const fillerRate = wordCount > 0 ? (fillers / wordCount) * 100 : 0;
  const discourse = DISCOURSE.reduce((total, phrase) => total + countPhrase(text, phrase), 0);
  const unique = new Set(words).size;
  const ttr = wordCount > 0 ? unique / wordCount : 0;
  const rare = new Set(words.filter((word) => word.length >= 8)).size;
  const iCount = countPhrase(text, "i");
  const weCount = countPhrase(text, "we");
  const star = starPresence(text);
  const delivery = deliveryScore({ ...input.metrics, fillers });

  const scores: RubricScore[] = [];

  if (input.arena === "thesis") {
    const argument = 32 + countTerms(text, THESIS_TERMS.argument) * 7 + Math.min(numbers, 3) * 4 + Math.min(wordCount, 120) * 0.12;
    const method = 30 + countTerms(text, THESIS_TERMS.method) * 6 + countPhrase(text, "alternative") * 5 + countPhrase(text, "baseline") * 4 + countPhrase(text, "compared") * 4;
    const evidence = 30 + numbers * 8 + countTerms(text, THESIS_TERMS.evidence) * 4;
    const critical = 30 + countTerms(text, THESIS_TERMS.critical) * 6 + Math.min(discourse, 5) * 3;
    scores.push(
      rubricScore(arena, "argument", argument, hasTranscript ? "Claim markers, contribution language, specificity" : "No transcript — score is an estimate"),
      rubricScore(arena, "method", method, hasTranscript ? "Method justification, alternatives, validity terms" : "No transcript — score is an estimate"),
      rubricScore(arena, "evidence", evidence, hasTranscript ? "Numbers and result language in answers" : "No transcript — score is an estimate"),
      rubricScore(arena, "critical", critical, hasTranscript ? "Limitations, concessions, counter-argument" : "No transcript — score is an estimate"),
    );
  }

  if (input.arena === "interview") {
    const starCount = Object.values(star).filter(Boolean).length;
    const starScore = 22 + starCount * 15 + Math.min(numbers, 3) * 5;
    const ownership = 30 + (iCount / Math.max(1, iCount + weCount)) * 45 + countPhrase(text, "i decided") * 4 + countPhrase(text, "i led") * 4;
    const impact = 28 + numbers * 10 + countTerms(text, STAR_TERMS.result) * 5;
    scores.push(
      rubricScore(arena, "star", starScore, `${starCount}/4 STAR beats detected in the transcript`),
      rubricScore(arena, "ownership", ownership, hasTranscript ? `I-to-we ratio: ${iCount}:${weCount}` : "No transcript — score is an estimate"),
      rubricScore(arena, "impact", impact, `${numbers} measurable value${numbers === 1 ? "" : "s"} mentioned`),
      rubricScore(arena, "delivery", delivery, `${wpm} WPM, ${fillers} fillers, eye ${input.metrics.eyeContact}%`),
    );
  }

  if (input.arena === "ielts") {
    const pausePenalty = input.metrics.pauses.reduce((total, pause) => total + (pause.len >= 1.2 ? 6 : 0), 0);
    const fluency = 62 - pausePenalty + Math.min(discourse, 6) * 3 + (wpm >= 120 && wpm <= 175 ? 8 : 0) - Math.min(fillerRate, 8) * 2;
    const lexical = 40 + ttr * 55 + Math.min(rare, 10) * 1.6;
    const grammar = 40 + Math.min(discourse, 8) * 4 + Math.min(unique, 120) * 0.12 + (wpm > 100 ? 5 : 0);
    const pronunciation = 58 + input.metrics.speechRatio * 25 - Math.min(pausePenalty, 20) + (wpm >= 110 ? 6 : 0);
    scores.push(
      rubricScore(arena, "fc", fluency, `${input.metrics.pauses.length} pauses ≥1.2s, ${wpm} WPM, ${discourse} discourse markers`),
      rubricScore(arena, "lr", lexical, `${Math.round(ttr * 100)}% type-token ratio, ${rare} less common words`),
      rubricScore(arena, "gra", grammar, "Estimated from clause linking and range — transcript only"),
      rubricScore(arena, "p", pronunciation, "Estimated from rhythm and pace; not phoneme-level"),
    );
  }

  const readiness = hasTranscript
    ? Math.round(scores.reduce((total, score) => total + (score.score * score.weight) / 100, 0))
    : Math.round(delivery * 0.55 + 45 * 0.45);

  const sorted = scores.slice().sort((a, b) => a.score - b.score);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];

  const stageResults: StageResult[] = input.stages
    .filter((stage) => stage.kind === "response")
    .map((stage) => {
      const stageWords = wordsOf(stage.transcript).length;
      const stageNumbers = (stage.transcript.match(NUMBERS) ?? []).length;
      const stageFillers = FILLERS.reduce((total, filler) => total + countPhrase(stage.transcript, filler), 0);
      const ratio = clamp(stage.durationSec > 0 ? stageWords / (stage.durationSec * 2.4) : 0, 0, 1);
      let score = 45 + ratio * 35 + Math.min(stageNumbers, 2) * 6 - Math.min(stageFillers, 4) * 3;
      if (input.arena === "interview") {
        const beats = Object.values(starPresence(stage.transcript)).filter(Boolean).length;
        score = 40 + beats * 10 + Math.min(stageNumbers, 2) * 5 - Math.min(stageFillers, 4) * 2;
      }
      return {
        stageId: stage.stageId,
        title: stage.title,
        prompt: stage.prompt,
        score: clampScore(score),
        note:
          stageWords === 0
            ? "No transcript captured for this question."
            : `${stageWords} words, ${stageNumbers} metric${stageNumbers === 1 ? "" : "s"}, ${stageFillers} filler${stageFillers === 1 ? "" : "s"}.`,
      };
    });

  const fixes: string[] = [];
  if (weakest) fixes.push(`Improve ${weakest.label.toLowerCase()}: ${weakest.note}.`);
  if (input.metrics.wpm > 168) fixes.push("Slow the pace into the 140–160 WPM band; pause at section changes.");
  if (input.metrics.wpm > 0 && input.metrics.wpm < 115) fixes.push("Lift the pace; cut long searches for words.");
  if (fillers >= 4) fixes.push("Replace filler clusters with a one-second silent breath.");
  if (input.metrics.eyeContact < 78) fixes.push("Return your gaze to the lens at the end of each sentence.");
  if (!hasTranscript) fixes.push("Enable browser speech recognition so the next report can score content, not only delivery.");

  const headline =
    input.arena === "thesis"
      ? `${strongest?.label ?? "Delivery"} is strongest; ${weakest?.label ?? "argument"} needs the next rep.`
      : input.arena === "interview"
        ? `${Object.values(star).filter(Boolean).length}/4 STAR beats, ${numbers} metrics, ${wpm} WPM.`
        : `Estimated Band ${bandFrom(readiness).toFixed(1)} · ${wpm} WPM · ${input.metrics.pauses.length} pauses.`;

  const excerpt = input.prompt.trim().slice(0, 110);

  return {
    readinessScore: clamp(readiness, 0, 100),
    headlineStat: headline,
    transcript:
      hasTranscript
        ? text
        : "No transcript was captured. Enable browser speech recognition (Chrome/Edge) or type notes before the next run for content scoring.",
    wpm: wpm || 0,
    starScore: hasTranscript
      ? {
          situation: clamp(3 + countTerms(text, STAR_TERMS.situation) * 2 + (star.situation ? 2 : 0), 1, 9),
          task: clamp(3 + countTerms(text, STAR_TERMS.task) * 2 + (star.task ? 2 : 0), 1, 9),
          action: clamp(3 + countTerms(text, STAR_TERMS.action) * 2 + (star.action ? 2 : 0), 1, 9),
          result: clamp(3 + countTerms(text, STAR_TERMS.result) * 2 + Math.min(numbers, 2) * 2, 1, 9),
        }
      : {
          situation: Math.max(1, Math.min(9, Math.round(readiness / 11))),
          task: Math.max(1, Math.min(9, Math.round(readiness / 12))),
          action: Math.max(1, Math.min(9, Math.round(readiness / 10))),
          result: Math.max(1, Math.min(9, Math.round(readiness / 13))),
        },
    ieltsBand:
      input.arena === "ielts"
        ? {
            overall: bandFrom(readiness),
            fluencyCoherence: bandFrom(scores.find((s) => s.id === "fc")?.score ?? readiness),
            lexicalResource: bandFrom(scores.find((s) => s.id === "lr")?.score ?? readiness),
            grammarAccuracy: bandFrom(scores.find((s) => s.id === "gra")?.score ?? readiness),
            deliveryPronunciation: bandFrom(scores.find((s) => s.id === "p")?.score ?? readiness),
          }
        : undefined,
    timelinePins: input.pins.slice().sort((a, b) => a.sec - b.sec),
    sayThisInstead:
      input.arena === "thesis"
        ? `Frame it as: “${excerpt}” → claim, method, evidence, limitation. Concede one weakness explicitly, then defend the contribution.`
        : input.arena === "interview"
          ? `Structure every story as S-T-A-R: one line of context, your task, two concrete actions, one measured result. Start with “I”.`
          : `Extend every Part 3 answer: direct answer → reason → example → contrast. Replace pauses with a short linking phrase such as “What I mean is…”.`,
    topFixes: fixes.slice(0, 4),
    followUpQuestions: arena.probeBank.slice(0, 2),
    engine: "on-device",
    arena: input.arena,
    rubricScores: scores,
    stageResults,
    transcriptSource: hasTranscript ? "browser" : "none",
    confidence: hasTranscript ? "measured" : "estimated",
    fillerCount: fillers,
  };
}
