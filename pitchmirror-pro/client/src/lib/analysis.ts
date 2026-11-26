import { MODE_META, clamp } from "./format";
import type { Mode, ReportAnalysis, TimelinePin, VisionMetrics } from "./types";

function paceScore(wpm: number, mode: Mode): number {
  const ideal = mode === "ielts" ? 148 : 152;
  return clamp(100 - Math.abs(wpm - ideal) * 1.1, 30, 100);
}

function fillerScore(fillers: number): number {
  return clamp(100 - fillers * 11, 20, 100);
}

export function buildAnalysis(
  mode: Mode,
  prompt: string,
  metrics: VisionMetrics,
  pins: TimelinePin[],
  transcriptHint?: string,
): ReportAnalysis {
  const meta = MODE_META[mode];
  const eye = clamp(metrics.eyeContact, 0, 100);
  const posture = clamp(metrics.posture, 0, 100);
  const pace = paceScore(metrics.wpm, mode);
  const fillers = fillerScore(metrics.fillers);
  const durationScore = clamp((metrics.durationSec / meta.target) * 100, 30, 100);

  const readiness = Math.round(
    eye * 0.26 + posture * 0.14 + pace * 0.24 + fillers * 0.16 + durationScore * 0.2,
  );

  const wpmNote =
    metrics.wpm > 168 ? "(rushing)" : metrics.wpm < 118 ? "(hesitant)" : "(steady)";
  const headlineStat = `${metrics.wpm} WPM ${wpmNote} with ${metrics.fillers} filler ${
    metrics.fillers === 1 ? "word" : "words"
  } across ${Math.round(metrics.durationSec)}s`;

  const excerpt = prompt.trim().slice(0, 120) || meta.cue;
  const transcript =
    transcriptHint ??
    (mode === "ielts"
      ? `The piece of technology I find most difficult to use is one I depend on every day. Let me describe it: ${excerpt}. It looks simple at first, but the parts that frustrate me are the small, repeated interactions rather than the big features.`
      : `Let me address that directly. ${excerpt}. The core of my answer is that I focused on the problem first, then the method, and finally the measurable result, because that is the order a strict committee or interviewer actually evaluates.`);

  const sayThisInstead =
    mode === "thesis"
      ? `To frame it precisely: ${excerpt}. Our method addresses the constraint directly, and the evaluation shows a measurable improvement over the baseline while acknowledging the validation limits.`
      : mode === "ielts"
        ? `What makes it genuinely difficult is not the interface itself, but the fact that its structure keeps shifting. That inconsistency, rather than complexity, is what costs users time.`
        : `The situation was clear: activation was leaking at the first step. My task was to reverse that. I rebuilt onboarding into three guided steps, instrumented each drop-off, and the result was a material lift in week-one retention.`;

  const fixes: string[] = [];
  if (metrics.wpm > 168) fixes.push("Bring pace down into the 140–160 WPM band; pause at section changes.");
  if (metrics.wpm < 118) fixes.push("Lift pace slightly and cut long hesitations before key terms.");
  if (metrics.fillers >= 4) fixes.push("Replace filler clusters with a one-second silent breath.");
  if (metrics.eyeContact < 80) fixes.push("Return your gaze to the lens at the end of each sentence.");
  if (metrics.posture < 85) fixes.push("Reduce shoulder sway; plant both feet and hold the torso steady.");
  if (fixes.length === 0) fixes.push("Hold this delivery and add one concrete number to the closing statement.");
  if (fixes.length < 3) fixes.push("End with an explicit result sentence instead of trailing off.");
  fixes.push(`Keep the answer inside the ${meta.target}-second target for this format.`);

  const followUps =
    mode === "ielts"
      ? [
          "Why do you think that experience is common for first-time users?",
          "How would you redesign it if you had one week?",
        ]
      : mode === "thesis"
        ? [
            "What is the strongest threat to the validity of that result?",
            "Which design decision would you reverse with more time?",
          ]
        : mode === "pitch"
          ? [
              "Why will this win against a well-funded incumbent?",
              "What evidence do you have that the unit economics survive scale?",
            ]
          : [
              "What would you do differently if the result had not appeared?",
              "How did you measure the impact, and who disagreed with it?",
            ];

  const bandBase = clamp(Math.round((3.5 + readiness * 0.05) * 2) / 2, 4, 9);

  return {
    readinessScore: readiness,
    headlineStat,
    transcript,
    wpm: metrics.wpm,
    starScore: {
      situation: Math.min(9, Math.max(1, Math.round(readiness / 11))),
      task: Math.min(9, Math.max(1, Math.round(readiness / 12))),
      action: Math.min(9, Math.max(1, Math.round(readiness / 10))),
      result: Math.min(9, Math.max(1, Math.round(readiness / 13))),
    },
    ieltsBand:
      mode === "ielts"
        ? {
            overall: bandBase,
            fluencyCoherence: clamp(bandBase - 0.5, 4, 9),
            lexicalResource: bandBase,
            grammarAccuracy: clamp(bandBase + 0.5, 4, 9),
            deliveryPronunciation: clamp(bandBase + 0.5, 4, 9),
          }
        : undefined,
    timelinePins: pins.slice().sort((a, b) => a.sec - b.sec),
    sayThisInstead,
    topFixes: fixes.slice(0, 4),
    followUpQuestions: followUps,
    engine: "on-device",
  };
}
