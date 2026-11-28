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
  unlocked?: boolean;
  metrics?: StoredMetrics;
  analysis?: {
    topFixes?: string[];
    headlineStat?: string;
    wpm?: number;
    transcript?: string;
  };
}

const FALLBACK = "Hold steady lens gaze and pace 135-155 WPM.";

function metricFixes(metrics: StoredMetrics, mode: string | undefined): string[] {
  const fixes: string[] = [];
  const wpm = Math.round(metrics.wpm ?? 0);

  if (wpm > 0 && (wpm < 120 || wpm > 175)) {
    fixes.push(
      wpm < 120
        ? `Pace ${wpm} WPM, target 135-155.`
        : `Slow down: ${wpm} WPM, target 135-155.`,
    );
  }

  if ((metrics.fillers ?? 0) >= 3) {
    fixes.push(`${metrics.fillers} fillers - pause instead of filling.`);
  }

  const target = MODE_META[(mode ?? "custom") as Mode]?.target ?? 60;
  const duration = Math.round(metrics.durationSec ?? 0);
  if (duration > 0 && duration < Math.round(target * 0.8)) {
    fixes.push(`Spoke ${duration}s of ${target}s - extend your answer.`);
  }

  if (metrics.visionAvailable !== false && (metrics.eyeContact ?? 100) < 60) {
    fixes.push(`Eye contact ${Math.round(metrics.eyeContact ?? 0)}% - face the lens.`);
  }

  if (metrics.visionAvailable !== false && (metrics.posture ?? 100) < 70) {
    fixes.push(`Posture ${Math.round(metrics.posture ?? 0)}% - sit tall.`);
  }

  return fixes;
}

/**
 * Build the SMS cheat-sheet body from the saved report. Content fixes win, but only
 * for an unlocked report — locked reports fall back to delivery metrics so the paid
 * rewrite never leaks. Metrics-only runs also get delivery numbers instead of a bare
 * header.
 */
export function buildCheatSheetMessage(report: CheatSheetReport): string {
  const contentFixes =
    report.unlocked === false
      ? []
      : (report.analysis?.topFixes ?? [])
          .map((fix) => String(fix).trim())
          .filter(Boolean);

  const chosen =
    contentFixes.length > 0
      ? contentFixes.slice(0, 2)
      : metricFixes(report.metrics ?? {}, report.mode);

  const body =
    chosen.length > 0
      ? chosen.slice(0, 2).join(" ")
      : report.analysis?.headlineStat?.trim() || FALLBACK;

  return `[PitchMirror SMS] ${body}`.slice(0, 300);
}
