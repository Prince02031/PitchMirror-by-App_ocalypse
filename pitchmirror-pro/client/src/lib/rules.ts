import { ARENAS, type ArenaDefinition, type ArenaId } from "./arenas";
import { countFillers } from "./fillers";
import { clamp } from "./format";
import type {
  AnswerQuality,
  IeltsReview,
  Mode,
  ReportAnalysis,
  RubricScore,
  StageResult,
  StarEvaluation,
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
  /** Alternative ASR spellings, used only for filler detection. */
  fillerTexts?: string[];
}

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
  const pace = paceScore(metrics.wpm);
  const fillers = clamp(100 - metrics.fillers * 11, 20, 100);
  if (metrics.visionAvailable === false) {
    return Math.round(pace * 0.6 + fillers * 0.4);
  }
  const eye = metrics.eyeContact;
  const posture = metrics.posture;
  return Math.round(eye * 0.3 + posture * 0.15 + pace * 0.3 + fillers * 0.25);
}

function bandFrom(score: number): number {
  return clamp(Math.round((4 + (score / 100) * 5) * 2) / 2, 3, 9);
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

const STAR_BEATS = ["situation", "task", "action", "result"] as const;
const BEAT_LABELS: Record<(typeof STAR_BEATS)[number], string> = {
  situation: "Situation",
  task: "Task",
  action: "Action",
  result: "Result",
};

export function ruleStarEvaluation(transcript: string): StarEvaluation {
  const text = transcript.trim();
  const presence = starPresence(text);
  const numbers = (text.match(NUMBERS) ?? []).length;
  const beats = {} as Record<(typeof STAR_BEATS)[number], StarEvaluation["situation"]>;
  for (const beat of STAR_BEATS) {
    const hits = countTerms(text, STAR_TERMS[beat]);
    const score = presence[beat]
      ? clamp(
          Math.round(5 + hits * 1.5 + (beat === "result" ? Math.min(numbers, 2) : 0)),
          4,
          9,
        )
      : 2;
    beats[beat] = { present: presence[beat], score, evidence: "" };
  }
  const missing = STAR_BEATS.filter((beat) => !beats[beat].present).map((beat) => BEAT_LABELS[beat]);
  return {
    ...beats,
    starComplete: missing.length === 0,
    missing,
    rewrite: "",
    source: "rules",
  };
}

export interface AiStarAnswer {
  questionId: string;
  situation: { present: boolean; score: number; evidence: string };
  task: { present: boolean; score: number; evidence: string };
  action: { present: boolean; score: number; evidence: string };
  result: { present: boolean; score: number; evidence: string };
  rewrite?: string;
  polished?: string;
}

export function aiStarToEvaluation(answer: AiStarAnswer): StarEvaluation {
  const beats = {} as Record<(typeof STAR_BEATS)[number], StarEvaluation["situation"]>;
  for (const beat of STAR_BEATS) {
    const source = answer[beat];
    beats[beat] = {
      present: Boolean(source.present),
      score: clamp(Math.round(source.score), 0, 9),
      evidence: String(source.evidence ?? "").slice(0, 300),
    };
  }
  const missing = STAR_BEATS.filter((beat) => !beats[beat].present).map((beat) => BEAT_LABELS[beat]);
  return {
    ...beats,
    starComplete: missing.length === 0,
    missing,
    rewrite: String(answer.rewrite ?? "").slice(0, 400),
    source: "ai",
  };
}

function rubricScoreFromStars(stars: StarEvaluation[]): number {
  if (stars.length === 0) return 0;
  const beatAverage =
    STAR_BEATS.reduce(
      (total, beat) => total + stars.reduce((sum, star) => sum + star[beat].score, 0) / stars.length,
      0,
    ) / STAR_BEATS.length;
  const completeRatio = stars.filter((star) => star.starComplete).length / stars.length;
  return clamp(Math.round((beatAverage / 9) * 70 + completeRatio * 30), 0, 100);
}

/** Replace rule STAR details with AI per-answer scores and recompute the overall view. */
export function applyInterviewStar(
  analysis: ReportAnalysis,
  answers: AiStarAnswer[],
  model?: string,
): ReportAnalysis {
  if (!analysis.stageResults?.length || answers.length === 0) return analysis;
  const byQuestion = new Map(answers.map((answer) => [answer.questionId, answer]));
  let merged = 0;

  const stageResults: StageResult[] = analysis.stageResults.map((stage) => {
    const answer = byQuestion.get(stage.stageId);
    if (!answer) return stage;
    merged += 1;
    const star = aiStarToEvaluation(answer);
    const average =
      STAR_BEATS.reduce((total, beat) => total + star[beat].score, 0) / STAR_BEATS.length;
    return { ...stage, star, score: clamp(Math.round((average / 9) * 100), 0, 100) };
  });

  const stars = stageResults.map((stage) => stage.star).filter((star): star is StarEvaluation => Boolean(star));
  if (stars.length === 0 || merged === 0) return analysis;
  const complete = stars.filter((star) => star.starComplete).length;
  const averageBeat = Math.round(
    (STAR_BEATS.reduce(
      (total, beat) => total + stars.reduce((sum, star) => sum + star[beat].score, 0) / stars.length,
      0,
    ) /
      STAR_BEATS.length) *
      10,
  ) / 10;
  const starScore = {
    situation: Math.round(stars.reduce((sum, star) => sum + star.situation.score, 0) / stars.length),
    task: Math.round(stars.reduce((sum, star) => sum + star.task.score, 0) / stars.length),
    action: Math.round(stars.reduce((sum, star) => sum + star.action.score, 0) / stars.length),
    result: Math.round(stars.reduce((sum, star) => sum + star.result.score, 0) / stars.length),
  };
  const rubricScore = rubricScoreFromStars(stars);
  const rubricScores = analysis.rubricScores?.map((dimension) =>
    dimension.id === "star"
      ? {
          ...dimension,
          score: rubricScore,
          note: `${complete}/${stars.length} answers complete STAR · ${averageBeat}/9 average${
            model ? ` · ${model}` : ""
          }`,
        }
      : dimension,
  );
  const readinessScore = rubricScores
    ? Math.round(rubricScores.reduce((total, dim) => total + (dim.score * dim.weight) / 100, 0))
    : analysis.readinessScore;
  const polishedAnswers = stageResults
    .map((stage) => byQuestion.get(stage.stageId)?.polished?.trim() ?? "")
    .filter(Boolean);

  return {
    ...analysis,
    stageResults,
    starScore,
    rubricScores,
    readinessScore,
    headlineStat: `${complete}/${stars.length} answers complete STAR · ${analysis.wpm} WPM.`,
    sayThisInstead: polishedAnswers.length
      ? polishedAnswers.join("\n\n")
      : analysis.sayThisInstead,
    starEvaluatedBy: "ai",
  };
}

export function applyIeltsReview(analysis: ReportAnalysis, review: IeltsReview): ReportAnalysis {
  const existing = analysis.ieltsBand;
  if (!existing) return { ...analysis, ieltsReview: review };
  const roundHalf = (value: number) => Math.round(value * 2) / 2;
  const reviewClearsHeuristic =
    review.onTopic && review.relevance >= 3;
  const qualityCap =
    analysis.answerQuality && !analysis.answerQuality.valid && !reviewClearsHeuristic ? 4.0 : 9;
  const offTopic = !review.onTopic || review.relevance < 3;
  const cap = offTopic ? Math.min(qualityCap, 4.0) : qualityCap;
  const fluencyCoherence = Math.min(existing.fluencyCoherence, review.coherence, cap);
  const lexicalResource = Math.min(existing.lexicalResource, review.lexical, cap);
  const grammarAccuracy = Math.min(existing.grammarAccuracy, review.grammar, cap);
  const deliveryPronunciation = Math.min(existing.deliveryPronunciation, cap);
  const overall = clamp(
    roundHalf(
      (fluencyCoherence + lexicalResource + grammarAccuracy + deliveryPronunciation) / 4,
    ),
    3,
    cap,
  );
  return {
    ...analysis,
    ieltsBand: {
      overall,
      fluencyCoherence,
      lexicalResource,
      grammarAccuracy,
      deliveryPronunciation,
    },
    ieltsReview: review,
    headlineStat: offTopic
      ? `Insufficient answer — did not address the question · Band ${overall.toFixed(1)}.`
      : `Estimated Band ${overall.toFixed(1)} · ${analysis.wpm} WPM.`,
  };
}

export function analyseWithRules(input: RuleInput): ReportAnalysis {  const arena = ARENAS[input.arena];
  const text = input.transcript.trim();
  const words = wordsOf(text);
  const wordCount = words.length;
  const minutes = Math.max(0.1, input.metrics.durationSec / 60);
  const hasTranscript = wordCount >= 8;
  const transcriptWpm =
    wordCount > 0 ? clamp(Math.round(wordCount / minutes), 0, 240) : 0;
  const wpm =
    hasTranscript && transcriptWpm > 0
      ? transcriptWpm
      : Math.round(input.metrics.wpm || 0);
  const numbers = (text.match(NUMBERS) ?? []).length;
  const fillerStats = countFillers(input.fillerTexts?.length ? input.fillerTexts : [text]);
  const transcriptFillers = fillerStats.total;
  const fillers = hasTranscript ? transcriptFillers : input.metrics.fillers;
  const fillerRate = wordCount > 0 ? (fillers / wordCount) * 100 : 0;
  const discourse = DISCOURSE.reduce((total, phrase) => total + countPhrase(text, phrase), 0);
  const unique = new Set(words).size;
  const ttr = wordCount > 0 ? unique / wordCount : 0;
  const rare = new Set(words.filter((word) => word.length >= 8)).size;
  const iCount = countPhrase(text, "i");
  const weCount = countPhrase(text, "we");
  const delivery = deliveryScore({ ...input.metrics, fillers });

  const responseStages = input.stages.filter((stage) => stage.kind === "response");
  const responseStars = responseStages.map((stage) => ({
    stageId: stage.stageId,
    star: ruleStarEvaluation(stage.transcript),
  }));
  const starById = new Map(responseStars.map((entry) => [entry.stageId, entry.star]));
  const hasStageText = responseStages.some((stage) => wordsOf(stage.transcript).length >= 8);
  const starsForOverall =
    responseStars.length > 0 && hasStageText
      ? responseStars.map((entry) => entry.star)
      : [ruleStarEvaluation(text)];
  const completeAnswers = starsForOverall.filter((entry) => entry.starComplete).length;
  const totalAnswers = starsForOverall.length;
  const starRubric = rubricScoreFromStars(starsForOverall);
  const starScoreOverall = {
    situation: Math.round(
      starsForOverall.reduce((sum, entry) => sum + entry.situation.score, 0) / totalAnswers,
    ),
    task: Math.round(starsForOverall.reduce((sum, entry) => sum + entry.task.score, 0) / totalAnswers),
    action: Math.round(
      starsForOverall.reduce((sum, entry) => sum + entry.action.score, 0) / totalAnswers,
    ),
    result: Math.round(starsForOverall.reduce((sum, entry) => sum + entry.result.score, 0) / totalAnswers),
  };

  const scores: RubricScore[] = [];
  let answerQuality: AnswerQuality | undefined;

  if (input.arena === "interview") {
    const ownership = 30 + (iCount / Math.max(1, iCount + weCount)) * 45 + countPhrase(text, "i decided") * 4 + countPhrase(text, "i led") * 4;
    const impact = 28 + numbers * 10 + countTerms(text, STAR_TERMS.result) * 5;
    scores.push(
      rubricScore(
        arena,
        "star",
        starRubric,
        `${completeAnswers}/${totalAnswers} answers complete STAR · per-answer detection`,
      ),
      rubricScore(arena, "ownership", ownership, hasTranscript ? `I-to-we ratio: ${iCount}:${weCount}` : "No transcript — score is an estimate"),
      rubricScore(arena, "impact", impact, `${numbers} measurable value${numbers === 1 ? "" : "s"} mentioned`),
      rubricScore(arena, "delivery", delivery, `${wpm} WPM, ${fillers} fillers, eye ${input.metrics.eyeContact}%`),
    );
  }

  if (input.arena === "ielts") {
    const tokenCounts = new Map<string, number>();
    for (const word of words) tokenCounts.set(word, (tokenCounts.get(word) ?? 0) + 1);
    const topTokenShare = wordCount > 0 ? Math.max(0, ...tokenCounts.values()) / wordCount : 0;
    const stopwords = new Set([
      "the","a","an","to","of","and","or","but","is","are","was","were","i","you","it","that",
      "this","what","how","about","for","in","on","with","my","your","me","we","they","he","she",
      "do","does","did","be","been","have","has","had","at","as","so","if","not","no","yes","describe",
    ]);
    const contentWords = (value: string) =>
      wordsOf(value).filter((word) => word.length > 2 && !stopwords.has(word));
    const promptContent = [...new Set(contentWords(input.prompt))];
    const spoken = new Set(words);
    const promptOverlap = promptContent.filter((word) =>
      spoken.has(word) || spoken.has(`${word}s`) || spoken.has(word.replace(/s$/, "")),
    ).length;
    const noQuestionLink =
      promptContent.length >= 3 && promptOverlap === 0 && wordCount < 40;
    const reasons: string[] = [];
    if (!hasTranscript) reasons.push("No transcript captured");
    else {
      if (wordCount < 20) reasons.push("Fewer than 20 spoken words");
      if (ttr < 0.3) reasons.push("Very little vocabulary variation");
      if (topTokenShare > 0.3) reasons.push("One word repeated too often");
      if (fillerRate > 15) reasons.push("Filler rate above 15%");
      if (noQuestionLink) reasons.push("No clear link to the question");
    }
    answerQuality = {
      valid: reasons.length === 0,
      reasons,
      wordCount,
      fillerRate: Math.round(fillerRate),
      uniqueRatio: Math.round(ttr * 100) / 100,
    };

    const pausePenalty = input.metrics.pauses.reduce((total, pause) => total + (pause.len >= 1.2 ? 6 : 0), 0);
    const fluency = 40 - pausePenalty + Math.min(discourse, 6) * 3 + (wpm >= 120 && wpm <= 175 ? 8 : 0) - Math.min(fillerRate, 8) * 2;
    const lexical = 18 + ttr * 65 + Math.min(rare, 10) * 1.2;
    const grammar = 18 + Math.min(discourse, 8) * 4 + Math.min(unique, 120) * 0.12 + (wpm > 100 ? 5 : 0);
    const pronunciation = 30 + input.metrics.speechRatio * 28 - Math.min(pausePenalty, 20) + (wpm >= 110 ? 6 : 0);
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

  const stageResults: StageResult[] = input.stages
    .filter((stage) => stage.kind === "response")
    .map((stage) => {
      const stageWords = wordsOf(stage.transcript).length;
      const stageNumbers = (stage.transcript.match(NUMBERS) ?? []).length;
      const stageFillers = countFillers(stage.transcript).total;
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
        star: input.arena === "interview" ? starById.get(stage.stageId) : undefined,
      };
    });

  const fixes: string[] = [];
  if (weakest) fixes.push(`Improve ${weakest.label.toLowerCase()}: ${weakest.note}.`);
  if (input.metrics.wpm > 168) fixes.push("Slow the pace into the 140–160 WPM band; pause at section changes.");
  if (input.metrics.wpm > 0 && input.metrics.wpm < 115) fixes.push("Lift the pace; cut long searches for words.");
  if (fillers >= 4) fixes.push("Replace filler clusters with a one-second silent breath.");
  if (fillerStats.banglish > 0) {
    const terms = fillerStats.terms
      .filter((entry) => entry.category === "banglish")
      .slice(0, 2)
      .map((entry) => `“${entry.term}”`)
      .join(" and ");
    fixes.push(
      `Replace code-switch fillers such as ${terms} with a one-second pause or an English connector.`,
    );
  }
  if (input.metrics.eyeContact < 78) fixes.push("Return your gaze to the lens at the end of each sentence.");
  if (!hasTranscript) fixes.push("Enable browser speech recognition so the next report can score content, not only delivery.");

  const headline =
    input.arena === "interview"
      ? `${completeAnswers}/${totalAnswers} answers complete STAR · ${wpm} WPM.`
      : !hasTranscript
        ? "No transcript captured — band not estimated."
        : answerQuality && !answerQuality.valid
          ? `Insufficient answer — band capped at 4.0 · ${wpm} WPM.`
          : `Estimated Band ${bandFrom(readiness).toFixed(1)} · ${wpm} WPM · ${input.metrics.pauses.length} pauses.`;

  const bandCap = answerQuality && !answerQuality.valid ? 4.0 : undefined;
  const ieltsBand =
    input.arena === "ielts" && hasTranscript
      ? {
          overall: Math.min(bandFrom(readiness), bandCap ?? 9),
          fluencyCoherence: Math.min(
            bandFrom(scores.find((s) => s.id === "fc")?.score ?? readiness),
            bandCap ?? 9,
          ),
          lexicalResource: Math.min(
            bandFrom(scores.find((s) => s.id === "lr")?.score ?? readiness),
            bandCap ?? 9,
          ),
          grammarAccuracy: Math.min(
            bandFrom(scores.find((s) => s.id === "gra")?.score ?? readiness),
            bandCap ?? 9,
          ),
          deliveryPronunciation: Math.min(
            bandFrom(scores.find((s) => s.id === "p")?.score ?? readiness),
            bandCap ?? 9,
          ),
        }
      : undefined;

  return {
    readinessScore: clamp(readiness, 0, 100),
    headlineStat: headline,
    transcript: hasTranscript
      ? text
      : "",
    wpm: wpm || 0,
    starScore: hasTranscript
      ? starScoreOverall
      : {
          situation: Math.max(1, Math.min(9, Math.round(readiness / 11))),
          task: Math.max(1, Math.min(9, Math.round(readiness / 12))),
          action: Math.max(1, Math.min(9, Math.round(readiness / 10))),
          result: Math.max(1, Math.min(9, Math.round(readiness / 13))),
        },
    ieltsBand,
    timelinePins: input.pins.slice().sort((a, b) => a.sec - b.sec),
    sayThisInstead: "",
    topFixes: fixes.slice(0, 4),
    followUpQuestions: arena.probeBank.slice(0, 2),
    engine: "on-device",
    arena: input.arena,
    rubricScores: scores,
    stageResults,
    transcriptSource: hasTranscript ? "browser" : "none",
    confidence: hasTranscript ? "measured" : "estimated",
    fillerCount: fillers,
    fillerBreakdown: {
      english: fillerStats.english,
      banglish: fillerStats.banglish,
      terms: fillerStats.terms,
    },
    starEvaluatedBy: input.arena === "interview" ? "rules" : undefined,
    answerQuality,
  };
}
