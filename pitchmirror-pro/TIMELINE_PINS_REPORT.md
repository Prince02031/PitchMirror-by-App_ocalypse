# Timeline Pins — Presentation Report

Standalone report for the PitchMirror Pro timeline-pin feature. Not part of the README.

## 1. Problem

The report screen showed a replay timeline with `0 keypoints`. Users could watch the video but
could not see where things went wrong.

Two separate causes:

1. **Locked reports stripped every pin.** `redactLockedAnalysis()` in `server/src/routes/sessions.ts`
   returned `timelinePins: []`, so any locked report rendered an empty timeline.
2. **Speech events never became pins.** Filler words and long pauses were counted for scores but
   never placed on the timeline. Vision only produced pins for extreme gaze loss, bad posture and
   gestures, so a calm one-minute answer usually tripped nothing.

## 2. What the timeline shows now

Every pin is a clickable moment in the local video. Clicking seeks the replay to that second.
Each type has its own colour and the legend filters the timeline.

| Pin | Colour | Trigger | Example label |
|---|---|---|---|
| Filler | Violet | filler word in a finalised speech segment | `Filler “um”` |
| Pause | Slate | silence ≥ **2.0s** during a response | `Pause 2.4s` |
| Gaze | Amber | gaze < 45 for ≥ 1.5s | `Looked away from lens (2.1s)` |
| Gaze | Amber | face missing from frame | `Face out of frame (1.8s)` |
| Posture | Orange | head roll ≥ 15° for ≥ 1.5s | `Head tilted 21°` |
| Posture | Orange | posture < 62 for ≥ 2s | `Shoulders tilted (2.6s)` |
| Gesture | Green | open hand, first 3 only | `Open gesture detected` |

Positive pins are green with a check mark. Negative pins use their type colour.

## 3. Pipeline

```
Microphone ──► Web Speech API ──► final utterance + wall-clock span
                                   │
                                   ├─► filler words → estimated seconds
                                   │
Microphone ──► WebAudio RMS ──────► silence gaps ≥ 2s → pause seconds
                                   │
Camera ─────► MediaPipe Holistic ─► gaze / head tilt / posture / gesture events
                                   │
                                   ▼
                        lib/pins.ts  (new)
                  merge → dedupe → clamp → cap 40
                                   │
                                   ▼
                 report.analysis.timelinePins (saved with report)
                                   │
                                   ▼
                 Report screen: markers, legend, filter, seek, loop
```

## 4. Implementation

| File | Role |
|---|---|
| `client/src/lib/speech.ts` | Emits `{ text, startMs, endMs }` per final utterance. Filler positions estimated by character offset inside the segment (about ±1.5s). |
| `client/src/lib/pins.ts` | `fillerPins()`, `pausePins()` (default 2s), `mergePins()` with 4s dedupe window, filler-inside-pause removal and 40-pin cap. Exports colour metadata. |
| `client/src/lib/vision.ts` | Dedicated head-tilt pin at roll ≥ 15°, posture threshold lowered to 62 with a 2s sustain, severity and duration fields, resets on pause. |
| `client/src/screens/ArenaRunner.tsx` | Collects speech segments, builds all pin sources, merges before analysis and save. |
| `client/src/screens/Report.tsx` | Type-coloured markers and chips, legend with per-type filter, live counts, empty state, active overlay coloured by type. |
| `server/src/routes/sessions.ts` | Locked reports now expose the first 5 pins as a teaser while transcript and fixes stay redacted. |

## 5. Merge rules

- Same type inside a 4-second window collapses to one pin; the higher severity wins.
- A filler pin that falls inside a pause span is dropped, because the pause already explains it.
- Pins are sorted by time. If more than 40 survive, the highest-severity 40 are kept, then re-sorted.
- Pins are clamped to the replay duration by the report screen.

## 6. Accuracy and limits

- Web Speech does not expose word timestamps. Filler time is interpolated across the utterance, so
  placement is approximate to about one second. The marker still lands inside the right sentence.
- Pause detection uses WebAudio RMS with a 0.018 threshold, so a very quiet room voice can read as
  silence. The 2-second floor filters short breaths.
- Vision pins need Chrome or Edge with camera permission. Without a camera, filler and pause pins
  still work; gaze and posture pins do not exist for that run.
- Locked reports show only the first 5 pins by design. Unlock reveals the full set.

## 7. Verification performed

- Pin helper probe: `"So um I led..."` produced filler pins at 4s and 9s, `"you know"` at 30s; a
  1.5s pause produced no pin; a 2.4s pause produced one.
- Merge probe: duplicate fillers 2s apart collapsed to one; a filler inside a pause was removed.
- Locked report with 6 stored pins returned 5 on the client and rendered `5 of 5 keypoints`.
- Legend filter: selecting `Pause` changed the view to `3 of 5 keypoints`, `All` restored it.
- Client typecheck, server typecheck and production build all exit 0.

## 8. Demo script (presentation)

1. Open the report with the replay card. Point at the legend: gaze, filler, pause, posture, gesture.
2. Say a filler-heavy sentence during a new run, pause for two seconds, then tilt your head.
3. Open the report. Show pins at those seconds; click the filler pin and let the video jump there.
4. Toggle `Pause` only, then `All`, to show filtering.
5. Mention the cap and dedupe: the timeline stays readable after a 10-minute answer.
6. Mention privacy: all detection is local; only the numeric report is stored.

## 9. Deliberate scope

- No cloud speech or vision service, no new dependency.
- No readme change; this file is the presentation-facing record.
- Thesis, Job and IELTS use the same pin pipeline.
