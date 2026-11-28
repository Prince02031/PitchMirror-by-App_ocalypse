import { FILLERS } from "./rules";
import type { PinType, TimelinePin } from "./types";

export interface TimedSegment {
  text: string;
  startSec: number;
  endSec: number;
}

export interface PauseRecord {
  sec: number;
  len: number;
}

export const PIN_META: Record<PinType, { label: string; color: string; soft: string }> = {
  gaze: { label: "Gaze", color: "#d97706", soft: "#fef3c7" },
  filler: { label: "Filler", color: "#7c3aed", soft: "#ede9fe" },
  pause: { label: "Pause", color: "#64748b", soft: "#e2e8f0" },
  posture: { label: "Posture", color: "#ea580c", soft: "#ffedd5" },
  gesture: { label: "Gesture", color: "#059669", soft: "#d1fae5" },
};

export const GOOD_COLOR = "#059669";
export const GOOD_SOFT = "#d1fae5";

/** Turn finalised speech chunks into filler-word pins with estimated positions. */
export function fillerPins(segments: TimedSegment[]): TimelinePin[] {
  const pins: TimelinePin[] = [];
  for (const segment of segments) {
    const text = segment.text.toLowerCase();
    const duration = Math.max(0.4, segment.endSec - segment.startSec);
    for (const filler of FILLERS) {
      const pattern = new RegExp(`\\b${filler.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
      let match = pattern.exec(text);
      while (match) {
        const offset = text.length > 0 ? match.index / text.length : 0;
        pins.push({
          sec: Math.max(1, Math.round(segment.startSec + offset * duration)),
          type: "filler",
          label: `Filler “${match[0]}”`,
          severity: 45,
        });
        match = pattern.exec(text);
      }
    }
  }
  return pins;
}

/** Long hesitations inside a response become pause pins. Default floor: 2 seconds. */
export function pausePins(pauses: PauseRecord[], minSec = 2): TimelinePin[] {
  return pauses
    .filter((pause) => pause.len >= minSec)
    .map((pause) => ({
      sec: Math.max(1, Math.round(pause.sec)),
      type: "pause" as const,
      label: `Pause ${pause.len.toFixed(1)}s`,
      durationSec: pause.len,
      severity: 40 + Math.min(pause.len, 5) * 12,
    }));
}

/**
 * Remove duplicate flags, drop filler pins that sit inside a pause, and cap the
 * list so the timeline stays readable.
 */
export function mergePins(pins: TimelinePin[], limit = 40): TimelinePin[] {
  const valid = pins
    .filter((pin) => Number.isFinite(pin.sec) && pin.sec >= 0)
    .slice()
    .sort((a, b) => a.sec - b.sec || (b.severity ?? 0) - (a.severity ?? 0));

  const pauses = valid.filter((pin) => pin.type === "pause");

  const kept: TimelinePin[] = [];
  for (const pin of valid) {
    if (pin.type === "filler") {
      const insidePause = pauses.some(
        (pause) =>
          pin.sec >= pause.sec - 0.5 &&
          pin.sec <= pause.sec + (pause.durationSec ?? 0) + 0.5,
      );
      if (insidePause) continue;
    }
    const duplicate = kept.find(
      (existing) => existing.type === pin.type && Math.abs(existing.sec - pin.sec) < 4,
    );
    if (duplicate) {
      if ((pin.severity ?? 0) > (duplicate.severity ?? 0)) {
        duplicate.sec = pin.sec;
        duplicate.label = pin.label;
        duplicate.durationSec = pin.durationSec;
        duplicate.severity = pin.severity;
      }
      continue;
    }
    kept.push({ ...pin });
  }

  if (kept.length <= limit) return kept;

  return kept
    .slice()
    .sort((a, b) => (b.severity ?? 0) - (a.severity ?? 0))
    .slice(0, limit)
    .sort((a, b) => a.sec - b.sec);
}
