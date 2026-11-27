export type Mode = "thesis" | "job" | "ielts" | "pitch" | "custom";

export interface TimelinePin {
  sec: number;
  type: "gaze" | "pause" | "gesture" | "filler" | "posture";
  label: string;
  good?: boolean;
}

export interface VisionMetrics {
  eyeContact: number;
  posture: number;
  gestures: number;
  fidget: number;
  wpm: number;
  fillers: number;
  durationSec: number;
  recordingDurationSec?: number;
  speechRatio: number;
  pauses: { sec: number; len: number }[];
  visionAvailable?: boolean;
}

export interface ReportAnalysis {
  readinessScore: number;
  headlineStat: string;
  transcript: string;
  wpm: number;
  starScore: { situation: number; task: number; action: number; result: number };
  ieltsBand?: {
    overall: number;
    fluencyCoherence: number;
    lexicalResource: number;
    grammarAccuracy: number;
    deliveryPronunciation: number;
  };
  timelinePins: TimelinePin[];
  sayThisInstead: string;
  topFixes: string[];
  followUpQuestions: string[];
  engine: "on-device" | "gemini";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const MODE_META: Record<Mode, { target: number; cue: string }> = {
  thesis: {
    target: 90,
    cue: "Defend your methodology, limitations and contribution in a strict academic viva.",
  },
  job: {
    target: 60,
    cue: "Walk the interviewer through a high-impact project using STAR and measurable outcomes.",
  },
  ielts: {
    target: 120,
    cue: "Describe a piece of technology you find difficult to use, and explain how you feel about it.",
  },
  pitch: {
    target: 60,
    cue: "Pitch your startup in 60 seconds: problem, solution, traction and the ask.",
  },
  custom: { target: 60, cue: "Custom question from pasted material." },
};
