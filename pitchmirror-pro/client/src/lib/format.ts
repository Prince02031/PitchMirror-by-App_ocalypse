import type { Mode } from "./types";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function relTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function maskMsisdn(msisdn: string | null | undefined): string {
  if (!msisdn) return "019****0000";
  const digits = msisdn.replace(/^tel:/, "").replace(/^\+?880/, "");
  if (digits.length < 7) return "019****0000";
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

export function normaliseMsisdn(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "").replace(/^00/, "").replace(/^\+/, "");
  let local = digits;
  if (local.startsWith("880")) local = local.slice(3);
  if (local.startsWith("0")) local = local.slice(1);
  if (!/^1[3-9]\d{8}$/.test(local)) return null;
  return `tel:880${local}`;
}

export function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function generateCorrelator(): string {
  let out = "880144";
  while (out.length < 31) out += String(Math.floor(Math.random() * 10));
  return out;
}

export function poisha(amountBdt: number): number {
  return Math.round(amountBdt * 100);
}

export function bdt(amountBdt: number): string {
  return `BDT ${amountBdt.toFixed(2)}`;
}

export const MODE_META: Record<
  Mode,
  { label: string; short: string; blurb: string; cue: string; target: number }
> = {
  thesis: {
    label: "Thesis & Defense Viva",
    short: "Thesis Viva",
    blurb:
      "Practice aggressive committee cross-examinations, methodology scrutiny and literature gaps with poised, scholarly articulation.",
    cue: "Defend your methodology, limitations and contribution in a strict academic viva.",
    target: 90,
  },
  job: {
    label: "Job and Behavioral Interview Section",
    short: "Job Interview",
    blurb:
      "Master the STAR framework, salary negotiation pressure and case triage with pace and filler tracking.",
    cue: "Walk the interviewer through a high-impact project using STAR and measurable outcomes.",
    target: 60,
  },
  ielts: {
    label: "IELTS Speaking Section",
    short: "IELTS Speaking",
    blurb:
      "Strict preparation then an uninterrupted monologue, with an estimated Band 1.0–9.0 breakdown.",
    cue: "Describe a piece of technology you find difficult to use, and explain how you feel about it.",
    target: 120,
  },
  pitch: {
    label: "Startup Pitch & Demo Day",
    short: "Startup Pitch",
    blurb:
      "Sharpen your investor hook, unit-economics defense and executive presence against adversarial VC questions.",
    cue: "Pitch your startup in 60 seconds: problem, solution, traction and the ask.",
    target: 60,
  },
  custom: {
    label: "Custom Viva",
    short: "Custom",
    blurb: "Paste any abstract, job description or topic and get a tailored oral defense.",
    cue: "Custom question from your pasted material.",
    target: 60,
  },
};

export function pinTone(type: string, good?: boolean): "good" | "bad" | "warn" {
  if (good) return "good";
  if (type === "filler" || type === "gaze" || type === "pause") return "bad";
  return "warn";
}
