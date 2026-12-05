import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Camera,
  CameraOff,
  Check,
  CircleStop,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  ListChecks,
  Mic,
  MicOff,
  NotebookPen,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Timer,
  Users,
  Waves,
  X,
} from "lucide-react";
import { Chip } from "../components/ui";
import { AiArenaChat } from "./AiArenaChat";
import {
  ARENAS,
  type ArenaId,
  type ArenaStage,
  type RubricDimension,
} from "../lib/arenas";
import { clamp, cn, fmtClock, uid } from "../lib/format";
import { pickFillerText, findFillers, banglaLabel } from "../lib/fillers";
import { analyseWithRules, applyInterviewStar, applyIeltsReview, aiStarToEvaluation, ruleStarEvaluation, starSnapshot, type AiStarAnswer, type StageCapture } from "../lib/rules";
import { api } from "../lib/api";
import { createRecorder, saveVideo, type RecorderHandle } from "../lib/recorder";
import { startSpeech, browserSpeechSupported, type SpeechHandle } from "../lib/speech";
import { fillerPins, mergePins, pausePins, type TimedSegment } from "../lib/pins";
import { startVision, type LiveMetrics, type VisionHandle } from "../lib/vision";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import type { Mode, SessionReport, StarEvaluation, TimelinePin, VisionMetrics } from "../lib/types";

interface Props {
  arena: ArenaId;
}

type Phase = "brief" | "prep" | "response" | "finishing";

const ARENA_ICON: Record<ArenaId, typeof Briefcase> = {
  interview: Briefcase,
  ielts: Mic,
};

const MODE_OF: Record<ArenaId, Mode> = {
  interview: "job",
  ielts: "ielts",
};

const GLASS_PILL =
  "rounded-full border border-white/60 bg-white/45 px-3.5 py-1.5 text-[12px] font-semibold text-muted shadow-sm backdrop-blur-md transition hover:bg-white/75 hover:text-ink";

const SETUP_COPY = {
  interview: {
    eyebrow: "Job interview setup",
    predefinedCta: "Use predefined questions",
    predefinedBody: "Fixed three-question interview.",
    aiBody: "Describe the role, get custom questions.",
  },
  ielts: {
    eyebrow: "IELTS speaking setup",
    predefinedCta: "Use predefined test",
    predefinedBody: "Fixed three-part speaking test.",
    aiBody: "Describe topics, get a custom test.",
  },
} as const;

function mediaErrorMessage(error: unknown): string {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: string }).name)
      : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission is blocked. Click the camera/lock icon in the address bar, set Camera to Allow, then reload. On Windows also check Settings → Privacy & security → Camera.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera was detected. Connect a webcam, close other apps, or use microphone-only mode.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The camera is busy in another app (Zoom, Teams, Camera). Close it and retry.";
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return "The camera does not support the requested resolution. Retry with basic settings.";
  }
  if (name === "SecurityError") {
    return "Camera access requires HTTPS or localhost. Open the app through https:// or http://localhost.";
  }
  return `Camera could not start${name ? ` (${name})` : ""}. Allow the browser prompt and retry, or use microphone-only mode.`;
}

export function ArenaRunner({ arena }: Props) {
  const definition = ARENAS[arena];
  const ArenaIcon = ARENA_ICON[arena];
  const storeMode = MODE_OF[arena];
  const addReport = useStore((s) => s.addReport);
  const setMode = useStore((s) => s.setMode);

  const [phase, setPhase] = useState<Phase>("brief");
  const [entry, setEntry] = useState<"select" | "predefined" | "ai">("select");
  const [aiStages, setAiStages] = useState<ArenaStage[] | null>(null);
  const [aiMeta, setAiMeta] = useState<{ model: string; context: string } | null>(null);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [starEnabled, setStarEnabled] = useState<boolean | null>(null);
  const [stageIndex, setStageIndex] = useState(-1);
  const [remaining, setRemaining] = useState(0);
  const [paused, setPaused] = useState(false);
  const [notes, setNotes] = useState("");
  const [transcript, setTranscript] = useState("");
  const [speechOn, setSpeechOn] = useState(false);
  const [cameraState, setCameraState] = useState<"off" | "starting" | "on" | "denied" | "audio">("off");
  const [visionState, setVisionState] = useState<"loading" | "on" | "off">("off");
  const [overlayOn, setOverlayOn] = useState(false);
  const [live, setLive] = useState<LiveMetrics>({ eyeContact: 0, posture: 0, gestures: 0, fidget: 0 });
  const [wpm, setWpm] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const visionRef = useRef<VisionHandle | null>(null);
  const visionPromiseRef = useRef<Promise<VisionHandle | null> | null>(null);
  const visionTokenRef = useRef(0);
  const speechRef = useRef<SpeechHandle | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioTimerRef = useRef<number | null>(null);
  const stageStartRef = useRef(0);
  const pausedMsRef = useRef(0);
  const totalPausedMsRef = useRef(0);
  const pausedAtRef = useRef(0);
  const pausedRef = useRef(false);
  const overallStartRef = useRef(0);
  const responseMsRef = useRef(0);
  const speechMsRef = useRef(0);
  const pauseStartRef = useRef(0);
  const pausesRef = useRef<{ sec: number; len: number }[]>([]);
  const speechSegmentsRef = useRef<TimedSegment[]>([]);
  const pinsRef = useRef<TimelinePin[]>([]);
  const liveRef = useRef<LiveMetrics>({ eyeContact: 0, posture: 0, gestures: 0, fidget: 0 });
  const wpmRef = useRef(0);
  const transcriptRef = useRef("");
  const transcriptLenRef = useRef(0);
  const capturesRef = useRef<StageCapture[]>([]);
  const stageIndexRef = useRef(-1);
  const currentStageRef = useRef<ArenaStage | null>(null);
  const finishingRef = useRef(false);
  const advanceRef = useRef<() => void>(() => undefined);
  const starRequestsRef = useRef<Set<string>>(new Set());
  const starPromisesRef = useRef<Map<string, Promise<void>>>(new Map());
  const aiStarsRef = useRef<Map<string, AiStarAnswer>>(new Map());
  const starModelRef = useRef<string | null>(null);
  const banglishTextsRef = useRef<string[]>([]);

  const [answerStars, setAnswerStars] = useState<Record<string, StarEvaluation>>({});
  const [starLoading, setStarLoading] = useState<Record<string, boolean>>({});
  const [banglishLive, setBanglishLive] = useState<string[]>([]);

  const stages = aiStages ?? definition.stages;

  const stage = stageIndex >= 0 ? stages[stageIndex] : null;
  const stageDuration = stage?.durationSec ?? 0;
  const running = phase === "prep" || phase === "response";
  const ring = 2 * Math.PI * 20;
  const timerProgress = stageDuration > 0 ? 1 - remaining / stageDuration : 0;
  const starLive = starSnapshot(transcript.slice(transcriptLenRef.current));
  const completedResponses =
    stageIndex > 0 ? stages.slice(0, stageIndex).filter((item) => item.kind === "response") : [];
  const lastCompletedResponse = completedResponses[completedResponses.length - 1];
  const lastResponseStar = lastCompletedResponse
    ? answerStars[lastCompletedResponse.id]
    : undefined;
  const lastResponseLoading = lastCompletedResponse
    ? Boolean(starLoading[lastCompletedResponse.id])
    : false;

  const cleanupMedia = useCallback(() => {
    visionTokenRef.current += 1;
    visionPromiseRef.current = null;
    if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
    audioTimerRef.current = null;
    visionRef.current?.stop();
    visionRef.current = null;
    speechRef.current?.stop();
    speechRef.current = null;
    if (recorderRef.current) {
      void recorderRef.current.stop().catch(() => undefined);
      recorderRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const toggleOverlay = () => {
    setOverlayOn((prev) => {
      const next = !prev;
      overlayRef.current = next;
      return next;
    });
  };

  const ensureVision = useCallback((startedAt: number) => {
    if (visionRef.current) {
      visionRef.current.resetSession(startedAt);
      setVisionState("on");
      return;
    }
    if (visionPromiseRef.current) {
      const token = visionTokenRef.current;
      void visionPromiseRef.current.then((handle) => {
        if (token !== visionTokenRef.current) return;
        handle?.resetSession(startedAt);
      });
      return;
    }
    const token = ++visionTokenRef.current;
    setVisionState("loading");
    const promise = startVision(
      () => videoRef.current,
      startedAt,
      (next) => {
        liveRef.current = { ...next };
        setLive(next);
      },
      (pin) => pinsRef.current.push(pin),
      {
        getCanvas: () => canvasRef.current,
        isOverlayEnabled: () => overlayRef.current,
        isScoringActive: () => currentStageRef.current?.kind === "response" && !pausedRef.current,
        isPaused: () => pausedRef.current,
        getPausedMs: () => totalPausedMsRef.current,
      },
    ).then((handle) => {
      if (token !== visionTokenRef.current) {
        handle?.stop();
        return null;
      }
      visionRef.current = handle;
      visionPromiseRef.current = null;
      setVisionState(handle ? "on" : "off");
      return handle;
    });
    visionPromiseRef.current = promise;
  }, []);

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    void video.play().catch(() => undefined);
  }, [phase, cameraState]);

  useEffect(() => {
    setMode(storeMode);
  }, [setMode, storeMode]);

  useEffect(() => {
    setEntry("select");
    setAiStages(null);
    setAiMeta(null);
  }, [arena]);

  useEffect(() => {
    void api.aiStatus().then((response) => {
      setAiEnabled(response ? Boolean(response.enabled) : false);
      setStarEnabled(response ? Boolean(response.evaluationEnabled) : false);
    });
  }, [arena]);

  const enableCamera = async () => {
    setCameraState("starting");
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("denied");
      setError("This browser does not expose camera access. Use Chrome or Edge over HTTPS or localhost.");
      return;
    }
    if (!window.isSecureContext) {
      setCameraState("denied");
      setError("Camera access requires HTTPS or localhost. Open the app through https:// or http://localhost.");
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
          audio: true,
        });
      } catch (first) {
        const name = first && typeof first === "object" && "name" in first ? String((first as { name?: string }).name) : "";
        if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError" || name === "NotFoundError") {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } else {
          throw first;
        }
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState("on");
      ensureVision(Date.now());
    } catch (caught) {
      setCameraState("denied");
      setError(mediaErrorMessage(caught));
    }
  };

  const enableMicOnly = async () => {
    setCameraState("starting");
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("denied");
      setError("This browser does not expose microphone access. Use Chrome or Edge over HTTPS or localhost.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setCameraState("audio");
    } catch (caught) {
      setCameraState("denied");
      setError(mediaErrorMessage(caught));
    }
  };

  const startAudioMeter = (stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      audioTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const value = (data[i] - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / data.length);
        setAudioLevel(clamp(Math.round(rms * 900), 4, 100));

        // Do not penalise silence or advance speech metrics during prep stages or while paused.
        if (pausedRef.current || currentStageRef.current?.kind !== "response") {
          pauseStartRef.current = 0;
          return;
        }

        const speaking = rms > 0.018;
        const now = Date.now();
        responseMsRef.current += 120;
        if (speaking) {
          speechMsRef.current += 120;
          if (pauseStartRef.current > 0) {
            const len = (now - pauseStartRef.current) / 1000;
            if (len >= 1.2) {
              pausesRef.current.push({
                sec: Math.max(
                  1,
                  Math.round((pauseStartRef.current - overallStartRef.current - totalPausedMsRef.current) / 1000),
                ),
                len,
              });
            }
            pauseStartRef.current = 0;
          }
        } else if (pauseStartRef.current === 0) {
          pauseStartRef.current = now;
        }
        const speechSec = speechMsRef.current / 1000;
        const minutes = Math.max(0.2, responseMsRef.current / 60000);
        const estimate = clamp(Math.round((speechSec * 2.5) / minutes), 0, 240);
        if (estimate > 0) wpmRef.current = estimate;
        setWpm(wpmRef.current);
      }, 120);
    } catch {
      /* optional */
    }
  };

  const evaluateStageStar = (capture: StageCapture) => {
    if (arena !== "interview" || capture.kind !== "response") return;
    if (starRequestsRef.current.has(capture.stageId)) return;
    const wordCount = capture.transcript.trim().split(/\s+/).filter(Boolean).length;
    const fallback = ruleStarEvaluation(capture.transcript);
    if (wordCount < 8 || starEnabled !== true) {
      setAnswerStars((current) => ({ ...current, [capture.stageId]: fallback }));
      return;
    }

    starRequestsRef.current.add(capture.stageId);
    setStarLoading((current) => ({ ...current, [capture.stageId]: true }));
    const task = api
      .evaluateInterview([
        {
          questionId: capture.stageId,
          question: capture.prompt,
          transcript: capture.transcript,
          durationSec: capture.durationSec,
        },
      ])
      .then((response) => {
        const answer = response?.evaluation?.answers?.find(
          (entry) => entry.questionId === capture.stageId,
        );
        if (response?.statusCode === "S1000" && answer) {
          aiStarsRef.current.set(capture.stageId, answer);
          if (response.model) starModelRef.current = response.model;
          setAnswerStars((current) => ({
            ...current,
            [capture.stageId]: aiStarToEvaluation(answer),
          }));
        } else {
          setAnswerStars((current) => ({ ...current, [capture.stageId]: fallback }));
        }
      })
      .catch(() => {
        setAnswerStars((current) => ({ ...current, [capture.stageId]: fallback }));
      })
      .finally(() => {
        setStarLoading((current) => ({ ...current, [capture.stageId]: false }));
      });
    starPromisesRef.current.set(capture.stageId, task);
  };

  const captureStage = () => {
    const current = currentStageRef.current;
    if (!current) return;
    const full = transcriptRef.current;
    const delta = full.slice(transcriptLenRef.current);
    transcriptLenRef.current = full.length;
    const capture: StageCapture = {
      stageId: current.id,
      title: current.title,
      prompt: current.prompt,
      transcript: delta.trim(),
      durationSec: current.durationSec,
      kind: current.kind,
    };
    capturesRef.current.push(capture);
    evaluateStageStar(capture);
  };

  const enterStage = (index: number) => {
    const next = stages[index];
    stageIndexRef.current = index;
    currentStageRef.current = next;
    setStageIndex(index);
    setPhase(next.kind);
    setRemaining(next.durationSec);
    setPaused(false);
    pausedRef.current = false;
    pauseStartRef.current = 0;
    stageStartRef.current = Date.now();
    pausedMsRef.current = 0;
    if (next.notes) setNotes("");
  };

  const finish = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setPhase("finishing");
    captureStage();
    const fullText = transcriptRef.current;
    const speech = speechRef.current;
    speech?.stop();
    speechRef.current = null;

    const activeElapsed = clamp(
      responseMsRef.current > 0
        ? responseMsRef.current / 1000
        : (Date.now() - overallStartRef.current - totalPausedMsRef.current) / 1000,
      1,
      900,
    );
    const speechRatio = clamp(speechMsRef.current / 1000 / activeElapsed, 0, 1);
    const pauses = pausesRef.current.slice();
    if (pauseStartRef.current > 0 && currentStageRef.current?.kind === "response" && !pausedRef.current) {
      const len = (Date.now() - pauseStartRef.current) / 1000;
      if (len >= 1.2) {
        pauses.push({
          sec: Math.max(1, Math.round((pauseStartRef.current - overallStartRef.current - totalPausedMsRef.current) / 1000)),
          len,
        });
      }
    }
    const pins = mergePins([
      ...pinsRef.current,
      ...pausePins(pauses),
      ...fillerPins(speechSegmentsRef.current),
    ]);

    const visionOn = visionState === "on" || Boolean(visionRef.current);
    const visionSummary = visionRef.current?.getSummary() ?? liveRef.current;
    const recordingDurationSec = Math.max(
      Math.round(activeElapsed),
      Math.round((Date.now() - overallStartRef.current - totalPausedMsRef.current) / 1000),
    );
    const metrics: VisionMetrics = {
      eyeContact: visionOn ? visionSummary.eyeContact : 70,
      posture: visionOn ? visionSummary.posture : 82,
      gestures: visionSummary.gestures,
      fidget: visionSummary.fidget,
      wpm: wpmRef.current,
      fillers: clamp(Math.round(pauses.length * 1.3), 0, 12),
      durationSec: Math.round(activeElapsed),
      recordingDurationSec,
      speechRatio,
      pauses,
      visionAvailable: visionOn,
    };

    const analysis = analyseWithRules({
      arena,
      mode: storeMode,
      prompt: stages.find((item) => item.kind === "response")?.prompt ?? definition.tagline,
      transcript: fullText,
      metrics,
      pins,
      stages: capturesRef.current,
      notes,
      fillerTexts: [
        ...speechSegmentsRef.current.map((segment) =>
          pickFillerText(segment.text, segment.alternatives),
        ),
        ...banglishTextsRef.current,
      ],
    });
    if (analysis.transcriptSource === "browser") {
      metrics.wpm = analysis.wpm;
      if (typeof analysis.fillerCount === "number") {
        metrics.fillers = analysis.fillerCount;
      }
    }

    let enrichedAnalysis = analysis;

    const localId = uid("r-");
    let videoKey: string | undefined;
    const recorder = recorderRef.current;
    if (recorder) {
      try {
        const blob = await recorder.stop();
        if (blob.size > 0) {
          await saveVideo(localId, blob);
          videoKey = localId;
        }
      } catch {
        /* no recording */
      }
      recorderRef.current = null;
    }

    cleanupMedia();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (arena === "interview" && starEnabled === true) {
      for (const capture of capturesRef.current) {
        if (capture.kind === "response" && !starRequestsRef.current.has(capture.stageId)) {
          evaluateStageStar(capture);
        }
      }
    }

    const pendingStars = [...starPromisesRef.current.values()];
    if (pendingStars.length > 0) {
      await Promise.race([
        Promise.allSettled(pendingStars).then(() => undefined),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 9000);
        }),
      ]);
    }
    const aiAnswers = [...aiStarsRef.current.values()];
    if (arena === "interview" && aiAnswers.length > 0) {
      enrichedAnalysis = applyInterviewStar(analysis, aiAnswers, starModelRef.current ?? undefined);
    }

    const transcriptWords = enrichedAnalysis.transcript.trim().split(/\s+/).filter(Boolean).length;
    if (
      starEnabled === true &&
      !enrichedAnalysis.sayThisInstead.trim() &&
      transcriptWords >= 8
    ) {
      const polished = await api.polishTranscript({
        transcript: enrichedAnalysis.transcript,
        mode: storeMode,
        prompt: stages.find((item) => item.kind === "response")?.prompt ?? definition.tagline,
      });
      if (polished?.statusCode === "S1000" && polished.polished?.trim()) {
        enrichedAnalysis = {
          ...enrichedAnalysis,
          sayThisInstead: polished.polished.trim(),
        };
      }
      if (polished?.statusCode === "S1000" && polished.assessment && arena === "ielts") {
        enrichedAnalysis = applyIeltsReview(enrichedAnalysis, polished.assessment);
      }
    }

    const report: SessionReport = {
      id: localId,
      mode: storeMode,
      prompt: stages.find((item) => item.kind === "response")?.prompt ?? definition.tagline,
      createdAt: Date.now(),
      unlocked: false,
      videoKey,
      metrics,
      analysis: enrichedAnalysis,
    };

    let finalId = localId;
    const server = await api.analyze({
      mode: storeMode,
      prompt: report.prompt,
      metrics,
      pins,
      analysis: enrichedAnalysis,
      stages: capturesRef.current,
    });
    if (server?.statusCode === "S1000" && server.report) {
      finalId = server.report.id;
      addReport({ ...(server.report as unknown as SessionReport), videoKey });
    } else {
      addReport(report);
    }
    navigate(`/report/${finalId}`);
  }, [addReport, aiEnabled, arena, cleanupMedia, definition.tagline, notes, stages, starEnabled, storeMode, visionState]);

  const advanceStage = useCallback(() => {
    if (finishingRef.current) return;
    const next = stageIndexRef.current + 1;
    if (next >= stages.length) {
      void finish();
      return;
    }
    if (currentStageRef.current) captureStage();
    enterStage(next);
  }, [finish, stages.length]);

  advanceRef.current = advanceStage;

  const startSession = () => {
    if (phase !== "brief") return;
    setError(null);
    finishingRef.current = false;
    capturesRef.current = [];
    starRequestsRef.current.clear();
    starPromisesRef.current.clear();
    aiStarsRef.current.clear();
    starModelRef.current = null;
    banglishTextsRef.current = [];
    setAnswerStars({});
    setStarLoading({});
    setBanglishLive([]);
    transcriptLenRef.current = 0;
    transcriptRef.current = "";
    setTranscript("");
    pausesRef.current = [];
    pinsRef.current = [];
    speechSegmentsRef.current = [];
    responseMsRef.current = 0;
    totalPausedMsRef.current = 0;
    pausedRef.current = false;
    speechMsRef.current = 0;
    pauseStartRef.current = 0;
    wpmRef.current = 0;
    overallStartRef.current = Date.now();

    if (browserSpeechSupported()) {
      const speech = startSpeech(
        (text) => {
          transcriptRef.current = text;
          setTranscript(text);
        },
        {
          audioTrack: streamRef.current?.getAudioTracks()[0],
          onBanglish: (text) => {
            banglishTextsRef.current.push(text);
            const labels = findFillers(text)
              .filter((hit) => hit.category === "banglish")
              .map((hit) => banglaLabel(hit.term))
              .filter(Boolean);
            if (labels.length > 0) {
              setBanglishLive((current) => [...new Set([...current, ...labels])].slice(-6));
            }
          },
          onSegment: (segment) => {
            if (currentStageRef.current?.kind !== "response") return;
            const startSec = Math.max(
              1,
              (segment.startMs - overallStartRef.current - totalPausedMsRef.current) / 1000,
            );
            const endSec = Math.max(
              startSec + 0.4,
              (segment.endMs - overallStartRef.current - totalPausedMsRef.current) / 1000,
            );
            speechSegmentsRef.current.push({
              text: segment.text,
              alternatives: segment.alternatives,
              startSec,
              endSec,
            });
          },
        },
      );
      if (speech.supported) {
        speechRef.current = speech;
        setSpeechOn(true);
      } else {
        setSpeechOn(false);
      }
    } else {
      setSpeechOn(false);
    }

    const stream = streamRef.current;
    if (stream) {
      const hasVideo = stream.getVideoTracks().length > 0;
      if (hasVideo) {
        recorderRef.current = createRecorder(stream);
      }
      startAudioMeter(stream);
      if (hasVideo) {
        ensureVision(overallStartRef.current);
      } else {
        setVisionState("off");
      }
    } else {
      setVisionState("off");
    }

    enterStage(0);
  };

  useEffect(() => {
    if (!running || paused) return;
    const timer = window.setInterval(() => {
      const elapsed = (Date.now() - stageStartRef.current - pausedMsRef.current) / 1000;
      const left = Math.max(0, stageDuration - elapsed);
      setRemaining(left);
      if (left <= 0) advanceRef.current();
    }, 250);
    return () => window.clearInterval(timer);
  }, [paused, phase, stageDuration, stageIndex, running]);

  const togglePause = () => {
    if (!running) return;
    if (paused) {
      const delta = Date.now() - pausedAtRef.current;
      pausedMsRef.current += delta;
      totalPausedMsRef.current += delta;
      pausedRef.current = false;
      pauseStartRef.current = 0;
      recorderRef.current?.resume();
      setPaused(false);
    } else {
      pausedAtRef.current = Date.now();
      pausedRef.current = true;
      pauseStartRef.current = 0;
      recorderRef.current?.pause();
      setPaused(true);
    }
  };

  const leave = () => {
    if (running || phase === "finishing") {
      if (!window.confirm("Leave this arena? The current run will be discarded.")) return;
    }
    cleanupMedia();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    navigate("/?workspace=self");
  };

  const renderRubric = (rubric: RubricDimension[]) => (
    <div className="grid gap-2 sm:grid-cols-2">
      {rubric.map((dimension) => (
        <div key={dimension.id} className="rounded-xl bg-surface-2/70 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink">{dimension.label}</span>
            <span className="metric text-primary">{dimension.weight}%</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{dimension.description}</p>
        </div>
      ))}
    </div>
  );

  if ((arena === "interview" || arena === "ielts") && entry === "select") {
    const setup = SETUP_COPY[arena];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate("/?workspace=self")} className="btn-ghost h-8 w-8 p-0" aria-label="Back home">
              <ArrowLeft size={16} />
            </button>
            <Chip tone="primary">
              <ArenaIcon size={13} /> {definition.short}
            </Chip>
            <Chip>
              <Timer size={13} /> {definition.durationLabel}
            </Chip>
          </div>
        </div>

        <div className="pt-1">
          <p className="eyebrow">{setup.eyebrow}</p>
          <h1 className="mt-1 font-sans text-[30px] font-black leading-tight tracking-tight text-ink md:text-[38px]">
            Choose your question source
          </h1>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <button
              onClick={() => setEntry("predefined")}
              className="source-card group"
            >
              <div className="source-card__top">
                <span className="source-card__icon">
                  <ListChecks size={26} />
                </span>
                <span className="source-card__tag">PATH 01</span>
              </div>
              <h2 className="source-card__title">Predefined set</h2>
              <p className="source-card__body">{setup.predefinedBody}</p>
              <div className="source-card__spacer" />
              <div className="source-card__foot">
                <span className="source-card__action">
                  {setup.predefinedCta}
                  <span className="source-card__arrow">
                    <ArrowRight size={14} />
                  </span>
                </span>
              </div>
            </button>

            <button
              onClick={() => setEntry("ai")}
              disabled={aiEnabled === false}
              className="source-card group"
            >
              <div className="source-card__top">
                <span className="source-card__icon source-card__icon--ai">
                  <Sparkles size={26} />
                </span>
                <span className="source-card__tag">PATH 02</span>
              </div>
              <h2 className="source-card__title">AI-generated set</h2>
              <p className="source-card__body">{setup.aiBody}</p>
              <div className="source-card__spacer" />
              <div className="source-card__foot">
                <span className="source-card__action">
                  Generate with free AI
                  <span className="source-card__arrow">
                    <ArrowRight size={14} />
                  </span>
                </span>
                <span
                  className={cn(
                    "source-card__status",
                    aiEnabled === true
                      ? "bg-accent-soft text-accent"
                      : aiEnabled === false
                        ? "bg-danger-soft text-danger"
                        : "bg-surface-3 text-muted",
                  )}
                >
                  <span className="source-card__dot" />
                  {aiEnabled === true
                    ? "models ready"
                    : aiEnabled === false
                      ? "API key missing"
                      : "checking…"}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if ((arena === "interview" || arena === "ielts") && entry === "ai") {
    return (
      <AiArenaChat
        mode={arena}
        onUse={(generatedStages, meta) => {
          setAiStages(generatedStages);
          setAiMeta(meta);
          setEntry("predefined");
        }}
        onPredefined={() => setEntry("predefined")}
        onCancel={() => setEntry("select")}
      />
    );
  }

  if (phase === "brief") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={leave} className="btn-ghost h-8 w-8 p-0" aria-label="Back to landing">
              <ArrowLeft size={16} />
            </button>
            <Chip tone="primary">
              <ArenaIcon size={13} /> {definition.short}
            </Chip>
            <Chip>
              <Timer size={13} /> {definition.durationLabel}
            </Chip>
            {aiMeta ? (
              <Chip tone="good">
                <Sparkles size={13} /> AI · {aiMeta.model}
              </Chip>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setAiStages(null);
                setAiMeta(null);
                setEntry("select");
              }}
              className={GLASS_PILL}
            >
              Change question source
            </button>
            <button onClick={() => navigate("/?workspace=self")} className={GLASS_PILL}>
              Switch arena
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-white via-white to-surface-2 p-6 shadow-sm md:p-8">
          <p className="eyebrow">Arena briefing</p>
          <h1 className="mt-1 font-serif text-[34px] leading-tight text-ink md:text-[44px]">
            {definition.label}
          </h1>

          <div className="mt-5 flex flex-wrap gap-2">
            {definition.personas.map((persona) => (
              <Chip key={persona.name}>
                <Users size={13} /> {persona.name}
              </Chip>
            ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-soft">Scoring rubric</p>
              {renderRubric(definition.rubric)}
            </div>
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-soft">Run shape</p>
              <div className="space-y-1.5">
                {stages.map((item, index) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg bg-white/70 px-3 py-2 text-[12px] shadow-sm">
                    <span className="flex items-center gap-2">
                      <span className="metric grid h-5 w-5 place-items-center rounded-full bg-surface-3 text-[10px] text-muted">
                        {index + 1}
                      </span>
                      <span className="font-medium text-ink">{item.title}</span>
                    </span>
                    <span className="metric text-[10px] text-soft">
                      {item.kind === "prep" ? "prep " : ""}
                      {fmtClock(item.durationSec)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {cameraState === "on" ? (
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-ink shadow-inner">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="aspect-video w-full object-cover"
              />
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
              <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                {visionState === "on" ? (
                  <span className="metric rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-ink">
                    Gaze {live.eyeContact}% · Posture {live.posture}%
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={toggleOverlay}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold shadow-sm transition",
                    overlayOn
                      ? "bg-accent text-white"
                      : "bg-white/85 text-ink hover:bg-white",
                  )}
                >
                  {overlayOn ? <Eye size={13} /> : <EyeOff size={13} />}
                  {overlayOn ? "Overlay on" : "Overlay off"}
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 border-t border-line/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {cameraState === "on" ? (
                <Chip tone="good">
                  <Camera size={13} /> Camera ready
                </Chip>
              ) : cameraState === "audio" ? (
                <Chip tone="primary">
                  <Mic size={13} /> Microphone only · gaze and posture off
                </Chip>
              ) : (
                <button
                  onClick={() => void enableCamera()}
                  className="btn-outline px-4 py-2 text-[13px]"
                  disabled={cameraState === "starting"}
                >
                  {cameraState === "starting" ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : cameraState === "denied" ? (
                    <CameraOff size={15} />
                  ) : (
                    <Camera size={15} />
                  )}
                  {cameraState === "denied" ? "Retry camera" : "Enable camera & mic"}
                </button>
              )}
            </div>
            <button
              onClick={startSession}
              className="btn-primary px-6 py-3 text-sm"
              disabled={cameraState === "off" || cameraState === "starting" || cameraState === "denied"}
            >
              <Play size={16} /> Start {definition.short}
            </button>
          </div>
          {cameraState === "denied" ? (
            <div className="mt-3 rounded-xl border border-line/40 bg-surface-2/70 p-3">
              <p className="text-[12px] font-semibold text-ink">Camera blocked or unavailable?</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                You can continue with microphone only. Gaze, posture and gesture will not be scored.
              </p>
              <button
                onClick={() => void enableMicOnly()}
                className="btn-ghost mt-2 px-3 py-1.5 text-[12px]"
              >
                <Mic size={14} /> Continue with microphone only
              </button>
            </div>
          ) : null}
          {error ? (
            <div className="mt-3 rounded-xl bg-danger-soft/50 px-3 py-2 text-[12px] leading-relaxed text-danger">
              <strong>Media error:</strong> {error}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={leave} className="btn-ghost h-8 w-8 p-0" aria-label="Leave arena">
            <ArrowLeft size={16} />
          </button>
          <Chip tone="primary">
            <ArenaIcon size={13} /> {definition.short}
          </Chip>
          {stage?.part ? <Chip>{stage.part}</Chip> : null}
          <Chip>
            <Timer size={13} /> question {stageIndex + 1}/{stages.length}
          </Chip>
          {phase === "prep" ? <Chip tone="good">prepare</Chip> : null}
          {speechOn ? (
            <Chip tone="good">
              <Mic size={13} /> transcript on
            </Chip>
          ) : (
            <Chip>
              <MicOff size={13} /> no transcript
            </Chip>
          )}
          {cameraState === "on" && running ? (
            <Chip tone="good">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" /> recording video
            </Chip>
          ) : null}
          <Chip tone={visionState === "on" ? "good" : "neutral"}>
            <Activity size={13} /> vision {visionState}
          </Chip>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={togglePause} className="btn-ghost px-3 py-2 text-[12px]" disabled={!running}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button onClick={() => void finish()} className="btn-primary px-4 py-2 text-[12px]" disabled={phase === "finishing"}>
            <CircleStop size={14} /> Stop & report
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {arena === "interview" ? (
            <div className="card">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="primary">Interviewer</Chip>
                <Chip>{stage?.competency ?? "Competency"}</Chip>
                {phase === "prep" ? <Chip tone="good">think time</Chip> : null}
              </div>
              <h2 className="mt-3 font-serif text-2xl text-ink">{stage?.title}</h2>
              <p className="mt-2 font-sans text-[19px] italic leading-snug text-ink">“{stage?.prompt}”</p>
              {stage?.detail ? <p className="mt-2 text-[12px] text-muted">{stage.detail}</p> : null}
              <div className="mt-4 grid grid-cols-4 gap-2">
                {(["situation", "task", "action", "result"] as const).map((beat) => (
                  <div
                    key={beat}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-wider",
                      starLive[beat]
                        ? "border-accent/40 bg-accent-soft/50 text-accent"
                        : "border-line/30 bg-surface-2 text-soft",
                    )}
                  >
                    {starLive[beat] ? <Check size={11} className="mx-auto mb-0.5" /> : null}
                    {beat}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-soft">
                Keyword cues update as you speak. AI scores the full answer when this question ends.
              </p>
            </div>
          ) : null}

          {arena === "interview" && phase === "prep" && lastCompletedResponse ? (
            <div className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Last answer STAR</p>
                  <p className="mt-1 text-[13px] font-semibold text-ink">
                    {lastCompletedResponse.title}
                  </p>
                </div>
                <Chip
                  tone={
                    lastResponseLoading
                      ? "neutral"
                      : lastResponseStar?.source === "ai"
                        ? "good"
                        : "primary"
                  }
                >
                  {lastResponseLoading ? (
                    <>
                      <Loader2 size={11} className="animate-spin" /> scoring
                    </>
                  ) : lastResponseStar?.source === "ai" ? (
                    "AI checked"
                  ) : (
                    "keyword estimate"
                  )}
                </Chip>
              </div>
              {lastResponseLoading ? (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
                  <Loader2 size={12} className="animate-spin text-primary" />
                  Checking situation, task, action and result for that answer.
                </p>
              ) : lastResponseStar ? (
                <>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {(["situation", "task", "action", "result"] as const).map((beat) => (
                      <div
                        key={beat}
                        title={lastResponseStar[beat].evidence || undefined}
                        className={cn(
                          "rounded-lg border px-2 py-1.5 text-center",
                          lastResponseStar[beat].present
                            ? "border-accent/40 bg-accent-soft/50"
                            : "border-line/30 bg-surface-2",
                        )}
                      >
                        <p className="text-[9px] font-bold uppercase tracking-wider text-soft">{beat}</p>
                        <p className="metric flex items-center justify-center gap-1 text-[11px] font-semibold text-ink">
                          {lastResponseStar[beat].present ? <Check size={10} className="text-accent" /> : <X size={10} className="text-danger" />}
                          {lastResponseStar[beat].score}/9
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    {lastResponseStar.starComplete
                      ? "All four beats present."
                      : `Missing: ${lastResponseStar.missing.join(", ")}.`}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[11px] text-muted">No STAR detail for that answer.</p>
              )}
            </div>
          ) : null}

          {arena === "ielts" ? (
            <div className="card">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="primary">IELTS examiner</Chip>
                <Chip>{stage?.part ?? "Part 1"}</Chip>
                {phase === "prep" ? <Chip tone="good">preparation minute</Chip> : null}
              </div>
              <h2 className="mt-3 font-serif text-2xl text-ink">{stage?.title}</h2>
              <div className="mt-2 rounded-xl bg-surface-2/80 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  {stage?.competency === "Cue card" ? "Cue card" : "Examiner asks"}
                </p>
                <p className="mt-1 font-sans text-[18px] italic leading-snug text-ink">“{stage?.prompt}”</p>
                {stage?.detail ? <p className="mt-1 text-[11px] text-muted">{stage.detail}</p> : null}
              </div>
              {stage?.notes || (stage?.part === "Part 2" && phase === "response") ? (
                <div className="mt-3">
                  <label className="field-label" htmlFor="cue-notes">
                    <NotebookPen size={12} className="mr-1 inline" /> Cue-card notes
                  </label>
                  <textarea
                    id="cue-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    readOnly={phase === "response"}
                    rows={4}
                    placeholder="One line per bullet: what / when / why difficult / how you feel"
                    className="input mt-1 resize-none text-[13px]"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="relative grid h-16 w-16 place-items-center">
                <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
                  <circle cx="24" cy="24" r="20" fill="none" stroke="#efeeec" strokeWidth="3.5" />
                  <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke={phase === "prep" ? "#006948" : "#a33900"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ring}
                    strokeDashoffset={ring * (1 - timerProgress)}
                  />
                </svg>
                <span className="metric absolute text-[13px] font-semibold text-ink">
                  {fmtClock(remaining)}
                </span>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-soft">
                  {phase === "prep" ? "Prepare" : phase === "response" ? "Speak now" : "Finishing"}
                </p>
                <p className="text-[13px] font-semibold text-ink">
                  {phase === "prep" ? "Think in STAR beats or plan your bullets." : "Keep going until the timer ends."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {phase === "prep" ? (
                <button onClick={() => advanceRef.current()} className="btn-ghost px-3 py-2 text-[12px]">
                  <SkipForward size={14} /> Skip prep
                </button>
              ) : (
                <button onClick={() => advanceRef.current()} className="btn-ghost px-3 py-2 text-[12px]">
                  <SkipForward size={14} /> Next question
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="relative h-[260px] overflow-hidden rounded-2xl bg-gradient-to-br from-surface-4 to-surface-2 shadow-lg">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className={cn("h-full w-full object-cover", cameraState === "on" ? "opacity-100" : "opacity-0")}
            />
            <canvas
              ref={canvasRef}
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full",
                cameraState === "on" ? "opacity-100" : "opacity-0",
              )}
            />
            {cameraState !== "on" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                <Camera size={24} className="text-primary" />
                <p className="text-[13px] font-semibold text-ink">Camera off</p>
                <p className="text-[11px] text-muted">Delivery metrics still run from the mic.</p>
              </div>
            ) : null}
            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-2">
              <span className="metric rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-ink">
                {definition.short}
              </span>
              <div className="flex items-center gap-1.5">
                {cameraState === "on" ? (
                  <button
                    type="button"
                    onClick={toggleOverlay}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold shadow-sm transition",
                      overlayOn
                        ? "bg-accent text-white"
                        : "bg-white/85 text-ink hover:bg-white",
                    )}
                    title="Toggle MediaPipe landmark & posture overlay"
                  >
                    {overlayOn ? <Eye size={12} /> : <EyeOff size={12} />}
                    {overlayOn ? "Overlay on" : "Overlay off"}
                  </button>
                ) : null}
                <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] text-accent">
                  local video
                </span>
              </div>
            </div>
          </div>

          <div className="card p-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-soft">Live delivery</p>
              <Waves size={14} className="text-primary" />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-surface-2/70 p-2">
                <p className="text-[9px] uppercase tracking-wider text-soft">Gaze</p>
                <p className="metric text-sm font-semibold text-ink">
                  {visionState === "on" ? `${live.eyeContact}%` : "—"}
                </p>
              </div>
              <div className="rounded-lg bg-surface-2/70 p-2">
                <p className="text-[9px] uppercase tracking-wider text-soft">Posture</p>
                <p className="metric text-sm font-semibold text-ink">
                  {visionState === "on" ? `${live.posture}%` : "—"}
                </p>
              </div>
              <div className="rounded-lg bg-surface-2/70 p-2">
                <p className="text-[9px] uppercase tracking-wider text-soft">Pace</p>
                <p className="metric text-sm font-semibold text-ink">{wpm || "—"}</p>
              </div>
            </div>
            <div className="mt-2 flex h-6 items-end gap-0.5">
              {Array.from({ length: 24 }).map((_, index) => (
                <span
                  key={index}
                  className="flex-1 rounded-full bg-primary/60"
                  style={{ height: `${clamp(audioLevel * (0.4 + Math.abs(Math.sin(index * 1.3)) * 0.6), 8, 100)}%` }}
                />
              ))}
            </div>
          </div>

          <div className="card p-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-soft">Browser transcript</p>
              <Gauge size={14} className="text-accent" />
            </div>
            <p className="mt-1 max-h-32 overflow-y-auto text-[11px] leading-relaxed text-muted">
              {transcript || (speechOn ? "Listening…" : "Speech recognition is unavailable in this browser. Use Chrome or Edge for content scoring.")}
            </p>
            {banglishLive.length > 0 ? (
              <p className="mt-1 text-[10px] leading-relaxed text-muted">
                <span className="font-semibold text-primary">Bangla fillers:</span>{" "}
                {banglishLive.join(" · ")}
              </p>
            ) : null}
            {phase === "response" && arena === "ielts" ? (
              <p className="mt-1 text-[10px] text-soft">
                Estimated band updates after the run; this is not an official IELTS score.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {phase === "finishing" ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-xl">
            <Loader2 size={18} className="animate-spin text-primary" />
            <span className="text-sm font-semibold text-ink">Scoring the arena…</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
