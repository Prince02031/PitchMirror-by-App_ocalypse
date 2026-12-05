import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Camera,
  CameraOff,
  CheckCircle2,
  CircleStop,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  Pause,
  Play,
  RefreshCcw,
  ShieldCheck,
  Timer,
  Video,
  Waves,
} from "lucide-react";
import { Chip, Modal, Toast } from "../components/ui";
import { MODE_META, bdt, clamp, cn, fmtClock, uid } from "../lib/format";
import { api } from "../lib/api";
import { buildAnalysis } from "../lib/analysis";
import { createRecorder, saveVideo, type RecorderHandle } from "../lib/recorder";
import { startVision, type LiveMetrics, type VisionHandle } from "../lib/vision";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import type { SessionReport, TimelinePin, VisionMetrics } from "../lib/types";

type Stage = "idle" | "calibrating" | "recording" | "finishing";

const BARS = 22;

export function PracticeScreen() {
  const mode = useStore((s) => s.lastMode);
  const draftPrompt = useStore((s) => s.draftPrompt);
  const setDraftPrompt = useStore((s) => s.setDraftPrompt);
  const addReport = useStore((s) => s.addReport);

  const meta = MODE_META[mode];
  const duration = mode === "ielts" ? 120 : 60;

  const [prompt, setPrompt] = useState(draftPrompt || meta.cue);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptDraft, setPromptDraft] = useState(prompt);
  const [stage, setStage] = useState<Stage>("idle");
  const [remaining, setRemaining] = useState(duration);
  const [cameraState, setCameraState] = useState<"off" | "starting" | "on" | "denied">("off");
  const [visionState, setVisionState] = useState<"loading" | "on" | "off">("off");
  const [overlayOn, setOverlayOn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [live, setLive] = useState<LiveMetrics>({ eyeContact: 0, posture: 0, gestures: 0, fidget: 0 });
  const [wpm, setWpm] = useState(0);
  const [fillers, setFillers] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef(false);
  const pausedRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<RecorderHandle | null>(null);
  const visionRef = useRef<VisionHandle | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioTimerRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const pausedMsRef = useRef(0);
  const pausedAtRef = useRef(0);
  const speechMsRef = useRef(0);
  const pauseStartRef = useRef(0);
  const pausesRef = useRef<{ sec: number; len: number }[]>([]);
  const pinsRef = useRef<TimelinePin[]>([]);
  const liveRef = useRef<LiveMetrics>({ eyeContact: 0, posture: 0, gestures: 0, fidget: 0 });
  const wpmRef = useRef(0);
  const stageRef = useRef<Stage>("idle");
  const finishRef = useRef<() => void>(() => undefined);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
    audioTimerRef.current = null;
    visionRef.current?.stop();
    visionRef.current = null;
    if (recorderRef.current) {
      void recorderRef.current.stop();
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

  useEffect(() => () => cleanupMedia(), [cleanupMedia]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const enableCamera = async () => {
    setCameraState("starting");
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState("on");
    } catch {
      setCameraState("denied");
      setError("Camera or microphone unavailable. You can still run a timed session.");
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
        const speaking = rms > 0.018;
        const now = Date.now();
        const elapsed = (now - startedAtRef.current - pausedMsRef.current) / 1000;

        if (speaking) {
          speechMsRef.current += 120;
          if (pauseStartRef.current > 0) {
            const len = (now - pauseStartRef.current) / 1000;
            if (len >= 1.2) {
              const sec = Math.max(1, Math.round((pauseStartRef.current - startedAtRef.current - pausedMsRef.current) / 1000));
              pausesRef.current.push({ sec, len });
            }
            pauseStartRef.current = 0;
          }
        } else if (pauseStartRef.current === 0) {
          pauseStartRef.current = now;
        }

        const speechSec = speechMsRef.current / 1000;
        const minutes = Math.max(0.15, elapsed / 60);
        const estimate = clamp(Math.round((speechSec * 2.5) / minutes), 0, 240);
        if (estimate > 0) wpmRef.current = estimate;
        setAudioLevel(clamp(Math.round(rms * 900), 4, 100));
        setWpm(wpmRef.current);
        setFillers(clamp(Math.round(pausesRef.current.length * 1.3), 0, 9));
      }, 120);
    } catch {
      /* audio meter optional */
    }
  };

  const beginRecording = () => {
    stageRef.current = "recording";
    setStage("recording");
    startedAtRef.current = Date.now();
    pausedMsRef.current = 0;
    speechMsRef.current = 0;
    pauseStartRef.current = 0;
    pausesRef.current = [];
    pinsRef.current = [];
    wpmRef.current = 0;

    const stream = streamRef.current;
    if (stream) {
      const recorder = createRecorder(stream);
      recorderRef.current = recorder;
      startAudioMeter(stream);
      setVisionState("loading");
      void startVision(
        () => videoRef.current,
        startedAtRef.current,
        (m) => {
          liveRef.current = { ...m };
          setLive(m);
        },
        (pin) => {
          pinsRef.current.push(pin);
        },
        {
          getCanvas: () => canvasRef.current,
          isOverlayEnabled: () => overlayRef.current,
          isScoringActive: () => stageRef.current === "recording" && !pausedRef.current,
          isPaused: () => pausedRef.current,
          getPausedMs: () => pausedMsRef.current,
        },
      ).then((handle) => {
        visionRef.current = handle;
        setVisionState(handle ? "on" : "off");
      });
    } else {
      setVisionState("off");
    }

    timerRef.current = window.setInterval(() => {
      if (stageRef.current !== "recording") return;
      const elapsed = (Date.now() - startedAtRef.current - pausedMsRef.current) / 1000;
      const left = Math.max(0, duration - elapsed);
      setRemaining(left);
      if (left <= 0) {
        finishRef.current();
      }
    }, 250);
  };

  const startRun = () => {
    setError(null);
    setPaused(false);
    pausedRef.current = false;
    setRemaining(duration);
    stageRef.current = "calibrating";
    setStage("calibrating");
    setDraftPrompt(prompt);
    window.setTimeout(() => {
      if (stageRef.current === "calibrating") beginRecording();
    }, 3000);
  };

  const finish = useCallback(async () => {
    if (stageRef.current !== "recording") return;
    stageRef.current = "finishing";
    setStage("finishing");
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
    audioTimerRef.current = null;

    const elapsed = clamp(
      (Date.now() - startedAtRef.current - pausedMsRef.current) / 1000,
      1,
      duration,
    );
    const speechRatio = clamp(speechMsRef.current / 1000 / elapsed, 0, 1);
    const pauses = pausesRef.current.slice();
    if (pauseStartRef.current > 0) {
      const len = (Date.now() - pauseStartRef.current) / 1000;
      if (len >= 1.2) {
        pauses.push({
          sec: Math.round((pauseStartRef.current - startedAtRef.current - pausedMsRef.current) / 1000),
          len,
        });
      }
    }

    const pins = [
      ...pinsRef.current,
      ...pauses.map((p) => ({
        sec: p.sec,
        type: "pause" as const,
        label: `${p.len.toFixed(1)}s hesitation pause`,
      })),
    ].filter((pin, index, all) => all.findIndex((p) => p.sec === pin.sec && p.type === pin.type) === index);

    const visionOn = visionState === "on" || Boolean(visionRef.current);
    const visionSummary = visionRef.current?.getSummary() ?? liveRef.current;
    const metrics: VisionMetrics = {
      eyeContact: visionOn ? visionSummary.eyeContact : 72,
      posture: visionOn ? visionSummary.posture : 84,
      gestures: visionSummary.gestures,
      fidget: visionSummary.fidget,
      wpm: wpmRef.current || 130,
      fillers: clamp(Math.round(pauses.length * 1.3), 0, 9),
      durationSec: Math.round(elapsed),
      speechRatio,
      pauses,
      visionAvailable: visionOn,
    };

    const analysis = buildAnalysis(mode, prompt, metrics, pins);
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
        /* recording unavailable */
      }
      recorderRef.current = null;
    }

    const report: SessionReport = {
      id: localId,
      mode,
      prompt,
      createdAt: Date.now(),
      unlocked: false,
      videoKey,
      metrics,
      analysis,
    };

    let finalId = localId;
    const server = await api.analyze({
      mode,
      prompt,
      metrics,
      pins: analysis.timelinePins,
    });
    if (server?.statusCode === "S1000" && server.report) {
      finalId = server.report.id;
      const serverReport = {
        ...(server.report as unknown as SessionReport),
        videoKey,
      };
      addReport(serverReport);
    } else {
      addReport(report);
    }

    setStage("idle");
    cleanupMedia();
    navigate(`/report/${finalId}`);
  }, [addReport, cleanupMedia, duration, mode, prompt]);

  finishRef.current = () => {
    void finish();
  };

  const togglePause = () => {
    if (stage !== "recording") return;
    if (paused) {
      pausedMsRef.current += Date.now() - pausedAtRef.current;
      pausedRef.current = false;
      recorderRef.current?.resume();
      setPaused(false);
    } else {
      pausedAtRef.current = Date.now();
      pausedRef.current = true;
      recorderRef.current?.pause();
      setPaused(true);
    }
  };

  const toggleOverlay = () => {
    setOverlayOn((prev) => {
      const next = !prev;
      overlayRef.current = next;
      return next;
    });
  };

  const reset = () => {
    cleanupMedia();
    stageRef.current = "idle";
    setStage("idle");
    setRemaining(duration);
    setPaused(false);
    pausedRef.current = false;
    setLive({ eyeContact: 0, posture: 0, gestures: 0, fidget: 0 });
    liveRef.current = { eyeContact: 0, posture: 0, gestures: 0, fidget: 0 };
    setWpm(0);
    setFillers(0);
    setAudioLevel(0);
    if (cameraState !== "on") {
      void enableCamera();
    }
  };

  const running = stage === "recording";
  const timerProgress = 1 - remaining / duration;
  const ring = 2 * Math.PI * 20;

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-xl bg-danger-soft px-4 py-2.5 text-[13px] font-semibold text-danger">
          {error}
        </div>
      ) : null}

      <div className="relative h-[clamp(340px,50vh,560px)] overflow-hidden rounded-[26px] bg-gradient-to-br from-surface-4 via-surface-3 to-surface-2 shadow-xl">
        <video
          ref={videoRef}
          muted
          playsInline
          className={cn(
            "absolute inset-0 h-full w-full object-cover",
            cameraState === "on" ? "opacity-100" : "opacity-0",
          )}
        />
        <canvas
          ref={canvasRef}
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full",
            cameraState === "on" ? "opacity-100" : "opacity-0",
          )}
        />

        {cameraState !== "on" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white/80 text-primary shadow">
              {cameraState === "denied" ? <CameraOff size={26} /> : <Camera size={26} />}
            </span>
            <h3 className="font-serif text-2xl text-ink">Bring the arena to life</h3>
            <p className="max-w-md text-sm text-muted">
              Enable the camera for real-time gaze, posture and gesture telemetry. Video is
              recorded locally; sharing a report with an assigned mentor uploads a private copy.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => void enableCamera()}
                className="btn-primary px-5 py-2.5 text-sm"
                disabled={cameraState === "starting"}
              >
                {cameraState === "starting" ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                Enable camera &amp; mic
              </button>
              <button onClick={startRun} className="btn-outline px-4 py-2.5 text-sm">
                Run without camera
              </button>
            </div>
          </div>
        ) : null}

        {stage === "calibrating" ? (
          <div className="absolute inset-0 grid place-items-center bg-ink/50 backdrop-blur-sm">
            <div className="rounded-2xl bg-white/95 px-8 py-6 text-center shadow-xl animate-rise">
              <p className="eyebrow">3-second calibration</p>
              <h3 className="mt-1 font-serif text-2xl text-ink">Look at the lens</h3>
              <p className="mt-1 text-sm text-muted">Then screen centre, then down at notes.</p>
              <div className="mt-4 flex items-center justify-center gap-2">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-2.5 w-10 animate-pulse rounded-full bg-primary"
                    style={{ animationDelay: `${i * 0.9}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div className="absolute inset-x-0 top-0 flex justify-center p-3">
          <div className="glass flex w-full max-w-2xl items-start gap-2 rounded-2xl px-4 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
              <Gauge size={17} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                {meta.short} · live prompt
              </p>
              <p className="line-clamp-2 font-sans text-[15px] italic leading-snug text-ink">
                “{prompt}”
              </p>
            </div>
          </div>
        </div>

        <div className="absolute right-3 top-20 flex flex-col items-end gap-2">
          <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2">
            <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
              <circle cx="24" cy="24" r="20" fill="none" stroke="#efeeec" strokeWidth="3.5" />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#a33900"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - timerProgress)}
              />
            </svg>
            <div>
              <div className="metric text-[20px] font-semibold text-ink">{fmtClock(remaining)}</div>
              <p className="metric text-[10px] uppercase tracking-wider text-soft">
                {paused ? "paused" : running ? "recording" : "time left"}
              </p>
            </div>
          </div>
        </div>

        <div className="absolute left-3 top-20 hidden flex-col gap-2 sm:flex">
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2">
            <Gauge size={15} className="text-accent" />
            <div>
              <p className="text-[11px] font-semibold text-ink">
                Eye contact{" "}
                <span className="metric text-accent">
                  {stage === "recording" || visionState === "on" ? `${live.eyeContact}%` : "—"}
                </span>
              </p>
              <p className="text-[10px] text-soft">Lens alignment</p>
            </div>
          </div>
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2">
            <Activity size={15} className="text-primary" />
            <div>
              <p className="text-[11px] font-semibold text-ink">
                Posture{" "}
                <span className="metric text-primary">
                  {stage === "recording" || visionState === "on" ? `${live.posture}%` : "—"}
                </span>
              </p>
              <p className="text-[10px] text-soft">Upright &amp; centred</p>
            </div>
          </div>
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-2">
            <Waves size={15} className="text-accent" />
            <div>
              <p className="text-[11px] font-semibold text-ink">Gestures</p>
              <p className="text-[10px] text-soft">
                {visionState === "on" ? `${live.gestures} open detected` : "waiting for vision"}
              </p>
            </div>
          </div>
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <div className="glass flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px]">
            <ShieldCheck size={13} className="text-accent" />
            <span className="font-semibold text-ink">Local by default</span>
            <span className="text-soft">share sends a private copy</span>
          </div>
          <div className="flex items-center gap-2">
            {cameraState === "on" ? (
              <button
                type="button"
                onClick={toggleOverlay}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold shadow-sm transition",
                  overlayOn
                    ? "bg-accent text-white"
                    : "glass text-ink hover:bg-white",
                )}
              >
                {overlayOn ? <Eye size={13} /> : <EyeOff size={13} />}
                {overlayOn ? "Overlay on" : "Overlay off"}
              </button>
            ) : null}
            {running ? (
              <span className="flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> recording
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="rounded-[24px] bg-white/80 p-4 shadow-sm backdrop-blur-xl">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
          <div className="flex items-center gap-3 rounded-xl bg-surface-2/70 p-3 lg:col-span-6">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-primary">
              <Waves size={15} /> Cadence
            </span>
            <div className="flex h-8 flex-1 items-center justify-between gap-0.5">
              {Array.from({ length: BARS }).map((_, index) => {
                const factor = 0.3 + Math.abs(Math.sin(index * 1.7)) * 0.7;
                const height = clamp(audioLevel * factor, 8, 100);
                return (
                  <span
                    key={index}
                    className={cn(
                      "w-1 rounded-full",
                      index % 4 === 0 ? "bg-primary-bright" : "bg-primary/70",
                      running && !paused && "animate-eq",
                    )}
                    style={{
                      height: `${height}%`,
                      animationDelay: `${(index % 7) * 0.08}s`,
                      animationDuration: `${0.6 + (index % 5) * 0.1}s`,
                    }}
                  />
                );
              })}
            </div>
            <span className="metric text-[11px] text-soft">{audioLevel}%</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:col-span-6 lg:justify-end">
            <div className="flex items-center gap-2 rounded-xl bg-surface-2/70 px-3 py-2">
              <Gauge size={17} className="text-accent" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-soft">pace</p>
                <p className="metric text-sm font-bold text-ink">
                  {wpm || "—"} <span className="text-[10px] font-normal text-muted">WPM</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-surface-2/70 px-3 py-2">
              <Activity size={17} className="text-primary" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-soft">fillers</p>
                <p className="metric text-sm font-bold text-ink">{fillers}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-surface-2/70 px-3 py-2">
              <Timer size={17} className="text-muted" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-soft">target</p>
                <p className="metric text-sm font-bold text-ink">{fmtClock(duration)}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-line/20 pt-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={togglePause}
              disabled={!running}
              className="btn-ghost px-4 py-2 text-[13px]"
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
              {paused ? "Resume" : "Pause"}
            </button>
            <button onClick={reset} className="btn-ghost px-4 py-2 text-[13px]">
              <RefreshCcw size={15} /> Recalibrate
            </button>
            <button
              onClick={() => {
                setPromptDraft(prompt);
                setPromptOpen(true);
              }}
              className="btn-ghost hidden px-4 py-2 text-[13px] sm:flex"
            >
              <Video size={15} /> Change prompt
            </button>
          </div>

          {stage === "idle" || stage === "finishing" ? (
            <button onClick={startRun} className="btn-primary px-6 py-3 text-sm">
              {stage === "finishing" ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Play size={17} />
              )}
              {stage === "finishing" ? "Building report…" : `Start ${fmtClock(duration)} run`}
            </button>
          ) : (
            <button
              onClick={() => void finish()}
              className="btn-primary px-6 py-3 text-sm"
              disabled={stage !== "recording"}
            >
              <CircleStop size={17} />
              Stop &amp; generate feedback
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-line/20 pt-2 text-[11px] text-soft sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 size={12} className="text-accent" />
            Vision runs at ~8 FPS · recorder 30 FPS · audio meter local
          </span>
          <span className="metric">
            unlock after preview: {bdt(5)} one run · {bdt(15)} weekly
          </span>
        </div>
      </div>

      <Modal
        open={promptOpen}
        onClose={() => setPromptOpen(false)}
        title="Edit this run's prompt"
        badge={<Chip tone="primary">{meta.short}</Chip>}
      >
        <textarea
          value={promptDraft}
          onChange={(event) => setPromptDraft(event.target.value)}
          rows={4}
          className="input resize-none"
          placeholder="Paste a question, abstract or job description…"
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <button onClick={() => setPromptOpen(false)} className="btn-ghost px-4 py-2 text-[13px]">
            Cancel
          </button>
          <button
            onClick={() => {
              const next = promptDraft.trim();
              if (!next) return;
              setPrompt(next);
              setDraftPrompt(next);
              setPromptOpen(false);
              setToast("Prompt updated for this run.");
            }}
            className="btn-primary px-5 py-2 text-[13px]"
          >
            Save prompt
          </button>
        </div>
      </Modal>

      <Toast message={toast} />
    </div>
  );
}
