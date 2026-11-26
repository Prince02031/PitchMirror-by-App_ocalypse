import { clamp } from "./format";
import type { TimelinePin } from "./types";

export interface LiveMetrics {
  eyeContact: number;
  posture: number;
  gestures: number;
  fidget: number;
}

export interface VisionHandle {
  stop: () => void;
}

const FACE = { left: 33, right: 263, nose: 1, top: 10, chin: 152 } as const;

export async function startVision(
  video: HTMLVideoElement,
  startedAt: number,
  onTick: (m: LiveMetrics) => void,
  onEvent: (pin: TimelinePin) => void,
): Promise<VisionHandle | null> {
  let landmarker: {
    detectForVideo: (v: HTMLVideoElement, ts: number) => unknown;
    close: () => void;
  } | null = null;

  try {
    const { FilesetResolver, HolisticLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/wasm");
    const base = {
      modelAssetPath: "/models/holistic_landmarker.task",
      delegate: "GPU",
    } as const;
    try {
      landmarker = await HolisticLandmarker.createFromOptions(fileset, {
        baseOptions: base,
        runningMode: "VIDEO",
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
      });
    } catch {
      landmarker = await HolisticLandmarker.createFromOptions(fileset, {
        baseOptions: { ...base, delegate: "CPU" },
        runningMode: "VIDEO",
      });
    }
  } catch {
    return null;
  }

  const lm = landmarker;
  if (!lm) return null;
  let stopped = false;
  let raf = 0;
  let lastTs = -1;
  let frames = 0;
  let away = 0;
  let awayStart = 0;
  let awayLogged = false;
  let gestureActive = false;
  let gestureCount = 0;
  let calibrated = 0;
  let baseYaw = 0;
  let basePitch = 0;
  let baseSway = 0;
  const swaySamples: number[] = [];

  type Landmark = { x: number; y: number; z?: number };
  interface Result {
    faceLandmarks?: Landmark[][];
    poseLandmarks?: Landmark[];
    leftHandLandmarks?: Landmark[];
    rightHandLandmarks?: Landmark[];
  }

  const loop = () => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (now - lastTs < 120) return;
    if (video.readyState < 2 || video.videoWidth === 0) return;
    lastTs = now;

    let result: Result;
    try {
      result = lm.detectForVideo(video, now) as Result;
    } catch {
      return;
    }

    const sec = (now - startedAt) / 1000;
    const face = result.faceLandmarks?.[0];
    let eyeContact = 100;
    let posture = 90;
    let fidget = 8;

    if (face) {
      const l = face[FACE.left];
      const r = face[FACE.right];
      const nose = face[FACE.nose];
      const top = face[FACE.top];
      const chin = face[FACE.chin];
      if (l && r && nose && top && chin) {
        const width = Math.hypot(r.x - l.x, r.y - l.y) || 0.001;
        const centerX = (l.x + r.x) / 2;
        const yaw = (nose.x - centerX) / width;
        const pitch = (nose.y - (l.y + r.y) / 2) / (chin.y - top.y || 0.001);

        if (calibrated < 12) {
          calibrated += 1;
          baseYaw += (yaw - baseYaw) / calibrated;
          basePitch += (pitch - basePitch) / calibrated;
        } else {
          const dYaw = Math.abs(yaw - baseYaw);
          const dPitch = Math.abs(pitch - basePitch);
          const awayNow = dYaw > 0.17 || dPitch > 0.12;
          if (awayNow) {
            if (awayStart === 0) awayStart = sec;
            if (!awayLogged && sec - awayStart >= 1.5) {
              awayLogged = true;
              onEvent({
                sec: Math.round(sec),
                type: "gaze",
                label: `Looked away from lens (${(sec - awayStart).toFixed(1)}s)`,
              });
            }
          } else {
            awayStart = 0;
            awayLogged = false;
          }
          frames += 1;
          if (awayNow) away += 1;
          eyeContact = 100 - (away / Math.max(1, frames)) * 100;
        }
      }
    }

    if (result.poseLandmarks) {
      const ls = result.poseLandmarks[11];
      const rs = result.poseLandmarks[12];
      if (ls && rs) {
        const midX = (ls.x + rs.x) / 2;
        if (baseSway === 0) baseSway = midX;
        const sway = Math.abs(midX - baseSway);
        baseSway += (midX - baseSway) / 240;
        swaySamples.push(sway);
        if (swaySamples.length > 40) swaySamples.shift();
        const avg = swaySamples.reduce((a, b) => a + b, 0) / swaySamples.length;
        posture = clamp(100 - avg * 420, 45, 100);
        fidget = clamp(Math.round(avg * 500), 0, 100);
      }
    }

    const hands = Boolean(result.leftHandLandmarks?.length || result.rightHandLandmarks?.length);
    if (hands && !gestureActive) {
      gestureCount += 1;
      if (gestureCount <= 3) {
        onEvent({
          sec: Math.round(sec),
          type: "gesture",
          label: "Open gesture detected",
          good: true,
        });
      }
    }
    gestureActive = hands;

    onTick({
      eyeContact: Math.round(clamp(eyeContact, 0, 100)),
      posture: Math.round(posture),
      gestures: gestureCount,
      fidget,
    });
  };

  raf = requestAnimationFrame(loop);

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      try {
        lm.close();
      } catch {
        /* already closed */
      }
    },
  };
}
