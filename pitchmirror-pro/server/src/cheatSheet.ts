import { MODE_META, type Mode } from "./analysisHelpers.js";

interface StoredMetrics {
  wpm?: number;
  fillers?: number;
  durationSec?: number;
  eyeContact?: number;
  posture?: number;
  visionAvailable?: boolean;
}

export interface CheatSheetReport {
  mode?: string;
  prompt?: string;
  unlocked?: boolean;
  metrics?: StoredMetrics;
  analysis?: {
    topFixes?: string[];
    headlineStat?: string;
    wpm?: number;
    transcript?: string;
    sayThisInstead?: string;
  };
}

const FALLBACK = "Hold steady lens gaze and pace 135-155 WPM.";

function metricFixes(metrics: StoredMetrics, mode: string | undefined): string[] {
  const fixes: string[] = [];
  const wpm = Math.round(metrics.wpm ?? 0);

  if (wpm > 0 && (wpm < 120 || wpm > 175)) {
    fixes.push(
      wpm < 120
        ? `Pace ${wpm} WPM, target 135–155.`
        : `Slow down: ${wpm} WPM, target 135–155.`,
    );
  }

  if ((metrics.fillers ?? 0) >= 3) {
    fixes.push(`${metrics.fillers} fillers — pause instead of filling.`);
  }

  const target = MODE_META[(mode ?? "custom") as Mode]?.target ?? 60;
  const duration = Math.round(metrics.durationSec ?? 0);
  if (duration > 0 && duration < Math.round(target * 0.8)) {
    fixes.push(`Spoke ${duration}s of ${target}s — extend your answer.`);
  }

  if (metrics.visionAvailable !== false && (metrics.eyeContact ?? 100) < 60) {
    fixes.push(`Eye contact ${Math.round(metrics.eyeContact ?? 0)}% — face the lens.`);
  }

  if (metrics.visionAvailable !== false && (metrics.posture ?? 100) < 70) {
    fixes.push(`Posture ${Math.round(metrics.posture ?? 0)}% — sit tall.`);
  }

  return fixes;
}

/**
 * Build the SMS cheat-sheet body from the saved report. Unlocked reports lead
 * with the polished rewrite, then one fix if it still fits in one SMS. Locked
 * reports fall back to delivery metrics so the paid rewrite never leaks.
 */
export function buildCheatSheetMessage(report: CheatSheetReport): string {
  const unlocked = report.unlocked !== false;
  const analysis = report.analysis ?? {};
  const rewrite = unlocked
    ? String(analysis.sayThisInstead ?? "")
        .replace(/\b(?:um+|uh+|erm+|hmm+)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";
  const fixes = unlocked
    ? (analysis.topFixes ?? []).map((fix) => String(fix).trim()).filter(Boolean)
    : [];
  const delivery = metricFixes(report.metrics ?? {}, report.mode).slice(0, 2).join(" ");

  const parts = rewrite
    ? [rewrite]
    : [fixes[0] ?? (delivery || FALLBACK)];

  return composeMessage(parts);
}

const PREFIX = "[PitchMirror SMS] ";
const MAX_LENGTH = 300;

function truncateAtBoundary(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, Math.max(0, max - 1));
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (sentence > max * 0.5) return `${cut.slice(0, sentence + 1).trim()}…`;
  const word = cut.lastIndexOf(" ");
  return `${(word > 0 ? cut.slice(0, word) : cut).trim()}…`;
}

function composeMessage(parts: string[]): string {
  const room = MAX_LENGTH - PREFIX.length;
  let body = "";
  for (const part of parts) {
    const clean = part.trim();
    if (!clean) continue;
    const candidate = body ? `${body} ${clean}` : clean;
    if (candidate.length <= room) {
      body = candidate;
      continue;
    }
    if (!body) body = truncateAtBoundary(clean, room);
    break;
  }
  return `${PREFIX}${truncateAtBoundary(body || FALLBACK, room)}`;
}
