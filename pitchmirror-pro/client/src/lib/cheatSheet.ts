import { MODE_META } from "./format";
import type { Mode, ReportAnalysis, VisionMetrics } from "./types";

const PREFIX = "[PitchMirror SMS] ";
const MAX_LENGTH = 300;
const FALLBACK = "Hold steady lens gaze and pace 135–155 WPM.";

function deliveryFixes(metrics: VisionMetrics, mode: Mode): string[] {
  const fixes: string[] = [];
  const wpm = Math.round(metrics.wpm ?? 0);
  if (wpm > 0 && (wpm < 120 || wpm > 175)) {
    fixes.push(wpm < 120 ? `Pace ${wpm} WPM, target 135–155.` : `Slow down: ${wpm} WPM, target 135–155.`);
  }
  if ((metrics.fillers ?? 0) >= 3) {
    fixes.push(`${metrics.fillers} fillers — pause instead of filling.`);
  }
  const target = MODE_META[mode]?.target ?? 60;
  const duration = Math.round(metrics.durationSec ?? 0);
  if (duration > 0 && duration < Math.round(target * 0.8)) {
    fixes.push(`Spoke ${duration}s of ${target}s — extend your answer.`);
  }
  if (metrics.visionAvailable !== false && metrics.eyeContact < 60) {
    fixes.push(`Eye contact ${Math.round(metrics.eyeContact)}% — face the lens.`);
  }
  if (metrics.visionAvailable !== false && metrics.posture < 70) {
    fixes.push(`Posture ${Math.round(metrics.posture)}% — sit tall.`);
  }
  return fixes;
}

function cleanPolishedText(value: string): string {
  let output = value
    .replace(/\b(?:um+|uh+|erm+|hmm+|yeah)\b/gi, " ")
    .replace(/\b(?:you know|i mean|sort of|kind of|basically|literally|actually)\b/gi, " ")
    .replace(/\b(?:mane|ashole|aita)\b/gi, " ")
    .replace(/\bashol\s+e\b/gi, " ")
    .replace(/\basol\s+e\b/gi, " ")
    .replace(/(?:মানে|আসলে|এইটা|এটা|ঐটা)/g, " ")
    .replace(/\ber\b/g, " ")
    .replace(/(^|[.!?]\s+)like\b[,\s]*/gi, "$1")
    .replace(/,\s*like\s*,/gi, ", ")
    .replace(/\s*,\s*,/g, ",")
    .replace(/([.!?])\s*,/g, "$1")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/,\s*$/, ".")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/([.,!?])\1+/g, "$1")
    .replace(/^[,\s]+/, "")
    .trim();
  if (!output) return "";
  return output
    .replace(/([.!?]\s+)([a-z])/g, (_match, punctuation, letter) => punctuation + letter.toUpperCase())
    .replace(/^./, (letter) => letter.toUpperCase());
}

function truncateAtBoundary(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, Math.max(0, max - 1));
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (sentence > max * 0.5) return `${cut.slice(0, sentence + 1).trim()}…`;
  const word = cut.lastIndexOf(" ");
  return `${(word > 0 ? cut.slice(0, word) : cut).trim()}…`;
}

function compose(parts: string[]): string {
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

/** Mirror of the server cheat-sheet builder, used for preview and offline fallback. */
export function buildCheatSheetPreview(
  analysis: ReportAnalysis,
  metrics: VisionMetrics,
  mode: Mode,
  unlocked: boolean,
): string {
  const rewrite = unlocked ? cleanPolishedText(analysis.sayThisInstead ?? "") : "";
  const fixes = unlocked
    ? (analysis.topFixes ?? []).map((fix) => String(fix).trim()).filter(Boolean)
    : [];
  const delivery = deliveryFixes(metrics, mode).slice(0, 2).join(" ");
  const parts = rewrite ? [rewrite] : [fixes[0] ?? (delivery || FALLBACK)];
  return compose(parts);
}
