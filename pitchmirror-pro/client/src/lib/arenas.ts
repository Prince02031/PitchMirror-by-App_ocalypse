export type ArenaId = "thesis" | "interview" | "ielts";
export type StageKind = "prep" | "response";

export interface ArenaStage {
  id: string;
  kind: StageKind;
  title: string;
  prompt: string;
  detail?: string;
  durationSec: number;
  part?: string;
  notes?: boolean;
  competency?: string;
}

export interface RubricDimension {
  id: string;
  label: string;
  weight: number;
  description: string;
}

export interface ArenaDefinition {
  id: ArenaId;
  label: string;
  short: string;
  route: string;
  tagline: string;
  durationLabel: string;
  stages: ArenaStage[];
  rubric: RubricDimension[];
  personas: { name: string; role: string }[];
  probeBank: string[];
  coach: string;
}

export const ARENAS: Record<ArenaId, ArenaDefinition> = {
  thesis: {
    id: "thesis",
    label: "Thesis Viva Arena",
    short: "Thesis Viva",
    route: "/arena/thesis",
    tagline: "Defend the work, not just describe it.",
    durationLabel: "5 questions · ~5 min",
    coach:
      "Committees look for contribution, methodological justification, evidence, and awareness of limitations. Concede what is weak; defend what is strong.",
    personas: [
      { name: "Internal examiner", role: "Methodology, validity, sampling" },
      { name: "External examiner", role: "Contribution, literature, impact" },
    ],
    rubric: [
      { id: "argument", label: "Argument & contribution", weight: 30, description: "Clear claim, novelty, relevance to the question" },
      { id: "method", label: "Methodology & validity", weight: 30, description: "Justification, alternatives, threats to validity" },
      { id: "evidence", label: "Evidence & results", weight: 20, description: "Numbers, interpretation, confidence" },
      { id: "critical", label: "Critical handling", weight: 20, description: "Conceding, defending, handling probes" },
    ],
    probeBank: [
      "What is the strongest threat to the validity of your main claim?",
      "If your result is wrong, which part of the work still stands?",
      "Which design decision would you reverse with more time?",
    ],
    stages: [
      {
        id: "t1",
        kind: "response",
        title: "Opening & contribution",
        prompt: "Summarise your thesis and its contribution in one clear minute. What is new here?",
        detail: "Lead with the claim, then the gap, then the contribution.",
        durationSec: 75,
      },
      {
        id: "t2",
        kind: "response",
        title: "Methodology & validity",
        prompt: "Why this method over the alternatives? What threatens validity?",
        detail: "Name the alternative you rejected and the threat you cannot remove.",
        durationSec: 90,
      },
      {
        id: "t3",
        kind: "response",
        title: "Evidence under pressure",
        prompt: "Which result are you least confident in, and why?",
        detail: "Give the number, the caveat, and what would strengthen it.",
        durationSec: 90,
      },
      {
        id: "t4",
        kind: "response",
        title: "Limitations & future work",
        prompt: "What would you change with six more months? What should be studied next?",
        detail: "Show that you know the boundary of your contribution.",
        durationSec: 75,
      },
      {
        id: "t5",
        kind: "response",
        title: "Hostile probe",
        prompt: "If your main claim is wrong, what part of the work still stands?",
        detail: "Answer without becoming defensive. Separate the claim from the method.",
        durationSec: 45,
      },
    ],
  },
  interview: {
    id: "interview",
    label: "Job and Behavioural Interview Arena",
    short: "Job Interview",
    route: "/arena/interview",
    tagline: "Structure the story. Own the outcome.",
    durationLabel: "3 competencies · ~5 min",
    coach:
      "Use STAR: Situation, Task, Action, Result. Say “I” for your decisions, add one number per story, and finish with the outcome.",
    personas: [{ name: "Hiring manager", role: "MTO / tech / corporate track" }],
    rubric: [
      { id: "star", label: "STAR structure", weight: 30, description: "Situation, task, action, result all present" },
      { id: "ownership", label: "Ownership", weight: 20, description: "“I” decisions, trade-offs, accountability" },
      { id: "impact", label: "Evidence & impact", weight: 25, description: "Numbers, outcome, before/after" },
      { id: "delivery", label: "Delivery", weight: 25, description: "Pace, fillers, gaze, concision" },
    ],
    probeBank: [
      "What would you do differently if the result had not appeared?",
      "Who disagreed with that decision, and how did you handle it?",
      "What did you personally do that a teammate did not?",
    ],
    stages: [
      {
        id: "i0p",
        kind: "prep",
        title: "Think: ownership story",
        prompt: "Pick a project you owned end to end. Plan the four STAR beats in 15 seconds.",
        durationSec: 15,
        competency: "Ownership",
      },
      {
        id: "i1",
        kind: "response",
        title: "Ownership",
        prompt: "Tell me about a project you owned end to end.",
        detail: "Situation → task → your actions → measurable result.",
        durationSec: 90,
        competency: "Ownership",
      },
      {
        id: "i2p",
        kind: "prep",
        title: "Think: failure story",
        prompt: "Pick a real failure and the change it caused. Plan STAR in 15 seconds.",
        durationSec: 15,
        competency: "Failure",
      },
      {
        id: "i2",
        kind: "response",
        title: "Failure & learning",
        prompt: "Describe a time you failed. What changed after?",
        detail: "Own the failure. End with the specific behaviour you changed.",
        durationSec: 90,
        competency: "Failure",
      },
      {
        id: "i3p",
        kind: "prep",
        title: "Think: conflict story",
        prompt: "Pick a disagreement that mattered. Plan STAR in 15 seconds.",
        durationSec: 15,
        competency: "Conflict",
      },
      {
        id: "i3",
        kind: "response",
        title: "Conflict & influence",
        prompt: "Tell me about a disagreement with a teammate and how you resolved it.",
        detail: "Show the other side, your move, and the outcome.",
        durationSec: 90,
        competency: "Conflict",
      },
    ],
  },
  ielts: {
    id: "ielts",
    label: "IELTS Speaking Arena",
    short: "IELTS Speaking",
    route: "/arena/ielts",
    tagline: "Full test shape. Official four criteria.",
    durationLabel: "3 parts · ~7 min",
    coach:
      "Part 1 short answers. Part 2: 1 minute prep, then speak for 2 minutes without stopping. Part 3: abstract discussion. Extend every answer.",
    personas: [{ name: "IELTS examiner", role: "Parts 1–3, four criteria" }],
    rubric: [
      { id: "fc", label: "Fluency & coherence", weight: 25, description: "Continuity, pauses, discourse markers" },
      { id: "lr", label: "Lexical resource", weight: 25, description: "Range, paraphrase, less common words" },
      { id: "gra", label: "Grammatical range & accuracy", weight: 25, description: "Clause variety, connectors, errors" },
      { id: "p", label: "Pronunciation & delivery", weight: 25, description: "Estimated from rhythm, pace, volume" },
    ],
    probeBank: [
      "Why do you think that has changed in recent years?",
      "How might this differ for the next generation?",
      "What could institutions do about it?",
    ],
    stages: [
      {
        id: "p1a",
        kind: "response",
        title: "Part 1 · Hometown",
        part: "Part 1",
        prompt: "Where are you from, and what do you like most about it?",
        durationSec: 25,
      },
      {
        id: "p1b",
        kind: "response",
        title: "Part 1 · Work or study",
        part: "Part 1",
        prompt: "Do you work or study? What do you enjoy about it?",
        durationSec: 25,
      },
      {
        id: "p1c",
        kind: "response",
        title: "Part 1 · Free time",
        part: "Part 1",
        prompt: "What do you usually do in your free time?",
        durationSec: 25,
      },
      {
        id: "p1d",
        kind: "response",
        title: "Part 1 · Technology",
        part: "Part 1",
        prompt: "How often do you use technology in your daily life?",
        durationSec: 25,
      },
      {
        id: "p2prep",
        kind: "prep",
        title: "Part 2 · Preparation",
        part: "Part 2",
        prompt:
          "Describe a piece of technology you find difficult to use. Say what it is, when you got it, why it is difficult, and how you feel about it.",
        detail: "Make notes. You have one minute. Then speak for up to two minutes.",
        durationSec: 60,
        notes: true,
        competency: "Cue card",
      },
      {
        id: "p2",
        kind: "response",
        title: "Part 2 · Cue card talk",
        part: "Part 2",
        prompt:
          "Describe a piece of technology you find difficult to use. Say what it is, when you got it, why it is difficult, and how you feel about it.",
        detail: "Keep going. Cover all four bullets. Aim for the full two minutes.",
        durationSec: 120,
        competency: "Cue card",
      },
      {
        id: "p3a",
        kind: "response",
        title: "Part 3 · Society",
        part: "Part 3",
        prompt: "Why do people adopt new technology so quickly, even when it is hard to use?",
        durationSec: 45,
      },
      {
        id: "p3b",
        kind: "response",
        title: "Part 3 · Education",
        part: "Part 3",
        prompt: "Should schools teach students how to evaluate technology? How?",
        durationSec: 45,
      },
      {
        id: "p3c",
        kind: "response",
        title: "Part 3 · Change",
        part: "Part 3",
        prompt: "How might the technology people find difficult change in the next ten years?",
        durationSec: 45,
      },
    ],
  },
};

export function arenaForMode(mode: string): ArenaId {
  if (mode === "ielts") return "ielts";
  if (mode === "job" || mode === "pitch") return "interview";
  return "thesis";
}

export function rubricById(arena: ArenaDefinition, id: string): RubricDimension | undefined {
  return arena.rubric.find((dimension) => dimension.id === id);
}
