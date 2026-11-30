import type {
  Classifications,
  DrawingUtils as DrawingUtilsType,
  HolisticLandmarker as HolisticLandmarkerType,
  HolisticLandmarkerResult,
  Landmark,
  NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import { clamp } from "./format";
import type { TimelinePin } from "./types";

export interface LiveMetrics {
  eyeContact: number;
  posture: number;
  gestures: number;
  fidget: number;
}

export interface VisionOptions {
  /** Returns the overlay canvas layered over the video element, if mounted. */
  getCanvas?: () => HTMLCanvasElement | null;
  /** Returns whether the visual tracking overlay should be rendered. */
  isOverlayEnabled?: () => boolean;
  /** Returns whether frames should accumulate toward session summary & pins. */
  isScoringActive?: () => boolean;
  /** Returns whether the session is currently paused. */
  isPaused?: () => boolean;
  /** Returns accumulated paused time in ms for accurate pin timestamps. */
  getPausedMs?: () => number;
}

export interface VisionHandle {
  stop: () => void;
  /** Reset session accumulators & pins without reloading the MediaPipe model. */
  resetSession: (startedAt: number) => void;
  /** Returns true response-only session averages (falls back to live EMA). */
  getSummary: () => LiveMetrics;
}

const FACE = {
  rightEyeOuter: 33,
  rightEyeInner: 133,
  rightEyeTop: 159,
  rightEyeBottom: 145,
  rightIris: 468,
  leftEyeOuter: 263,
  leftEyeInner: 362,
  leftEyeTop: 386,
  leftEyeBottom: 374,
  leftIris: 473,
  noseTip: 1,
  forehead: 10,
  chin: 152,
  rightCheek: 234,
  leftCheek: 454,
} as const;

const POSE = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
} as const;

interface FrameDebug {
  faceDetected: boolean;
  poseDetected: boolean;
  irisSource: "blendshape" | "iris" | "none";
  yaw: number;
  pitchDelta: number;
  rollDeg: number;
  irisDev: number;
  shoulderTiltDeg: number;
  slouch: number;
  postureCue: string;
  frameGaze: number;
  framePosture: number;
}

function firstSet<T>(value?: T[] | T[][]): T[] | undefined {
  if (!value || value.length === 0) return undefined;
  const first = value[0];
  return Array.isArray(first) ? (first as T[]) : (value as T[]);
}

function isVisible(lm?: NormalizedLandmark | Landmark, minVis = 0.35): boolean {
  if (!lm) return false;
  return (lm.visibility ?? 1) >= minVis;
}

function scoreColor(score: number): string {
  if (score >= 75) return "#10b981"; // emerald
  if (score >= 50) return "#f59e0b"; // amber
  return "#ef4444"; // red
}

function readBlendshapeGaze(blendshapes?: Classifications[]): {
  available: boolean;
  blinking: boolean;
  deviation: number;
} {
  const categories = blendshapes?.[0]?.categories;
  if (!categories || categories.length === 0) {
    return { available: false, blinking: false, deviation: 0 };
  }
  const map = new Map<string, number>();
  for (const c of categories) {
    map.set(c.categoryName, c.score);
  }
  if (!map.has("eyeLookOutLeft") && !map.has("eyeLookInLeft")) {
    return { available: false, blinking: false, deviation: 0 };
  }
  const blinkL = map.get("eyeBlinkLeft") ?? 0;
  const blinkR = map.get("eyeBlinkRight") ?? 0;
  const blinking = blinkL > 0.58 && blinkR > 0.58;

  const lookRight = ((map.get("eyeLookOutRight") ?? 0) + (map.get("eyeLookInLeft") ?? 0)) / 2;
  const lookLeft = ((map.get("eyeLookOutLeft") ?? 0) + (map.get("eyeLookInRight") ?? 0)) / 2;
  const lookUp = ((map.get("eyeLookUpLeft") ?? 0) + (map.get("eyeLookUpRight") ?? 0)) / 2;
  const lookDown = ((map.get("eyeLookDownLeft") ?? 0) + (map.get("eyeLookDownRight") ?? 0)) / 2;

  const horiz = Math.max(lookRight, lookLeft);
  const vert = Math.max(lookUp, lookDown);
  return {
    available: true,
    blinking,
    deviation: Math.max(horiz, vert * 0.9),
  };
}

export async function startVision(
  videoOrGetter: HTMLVideoElement | (() => HTMLVideoElement | null),
  startedAt: number,
  onTick: (m: LiveMetrics) => void,
  onEvent: (pin: TimelinePin) => void,
  options: VisionOptions = {},
): Promise<VisionHandle | null> {
  let landmarker: HolisticLandmarkerType | null = null;
  let HolisticCtor: typeof HolisticLandmarkerType | null = null;
  let DrawingCtor: typeof DrawingUtilsType | null = null;

  try {
    const mp = await import("@mediapipe/tasks-vision");
    HolisticCtor = mp.HolisticLandmarker;
    DrawingCtor = mp.DrawingUtils;
    const fileset = await mp.FilesetResolver.forVisionTasks("/wasm");
    const modelAssetPath = "/models/holistic_landmarker.task";

    const attempts: { delegate: "GPU" | "CPU"; blendshapes: boolean }[] = [
      { delegate: "GPU", blendshapes: true },
      { delegate: "CPU", blendshapes: true },
      { delegate: "GPU", blendshapes: false },
      { delegate: "CPU", blendshapes: false },
    ];

    for (const attempt of attempts) {
      try {
        landmarker = await mp.HolisticLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate: attempt.delegate },
          runningMode: "VIDEO",
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          outputFaceBlendshapes: attempt.blendshapes,
        });
        break;
      } catch {
        /* try next fallback */
      }
    }
  } catch {
    return null;
  }

  if (!landmarker || !HolisticCtor || !DrawingCtor) return null;
  const lm = landmarker;
  const Holistic = HolisticCtor;
  const DrawingUtilsClass = DrawingCtor;

  const getVideo =
    typeof videoOrGetter === "function" ? videoOrGetter : () => videoOrGetter;

  let stopped = false;
  let raf = 0;
  let lastPerfTs = -1;
  let sessionStartMs = startedAt;

  // Gentle upright calibration (clamped so bad starting poses never become 100%)
  let pitchCalCount = 0;
  let basePitch = 0.31;
  let neckCalCount = 0;
  let baseNeckRatio = 0.56;

  // Live EMA state for responsive UI
  let emaGaze = 100;
  let emaPosture = 100;
  let emaFidget = 0;
  let emaInitialized = false;

  // Rolling short-window sway buffer (for fidget — independent of static posture)
  const shoulderWindow: { x: number; y: number }[] = [];

  // Response-only session accumulators for accurate final report
  let activeSamples = 0;
  let sumGaze = 0;
  let sumPosture = 0;
  let sumFidget = 0;

  // Pin tracking
  let awayStartSec = 0;
  let awayLogged = false;
  let lastGazePinSec = -99;
  let badPostureStartSec = 0;
  let badPostureLogged = false;
  let lastPosturePinSec = -99;
  let tiltStartSec = 0;
  let tiltLogged = false;
  let gestureActive = false;
  let gestureCount = 0;

  // Overlay canvas cache
  let cachedCtx: CanvasRenderingContext2D | null = null;
  let drawingUtils: DrawingUtilsType | null = null;
  let overlayWasDrawn = false;

  const clearOverlayIfNeeded = () => {
    const canvas = options.getCanvas?.();
    if (!canvas) return;
    if (!overlayWasDrawn) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    overlayWasDrawn = false;
  };

  const drawOverlay = (
    video: HTMLVideoElement,
    face: NormalizedLandmark[] | undefined,
    pose: NormalizedLandmark[] | undefined,
    leftHand: NormalizedLandmark[] | undefined,
    rightHand: NormalizedLandmark[] | undefined,
    debug: FrameDebug,
    gazeVec: { nx: number; ny: number; dx: number; dy: number } | null,
  ) => {
    const enabled = options.isOverlayEnabled?.() ?? false;
    const canvas = options.getCanvas?.();
    if (!enabled || !canvas) {
      clearOverlayIfNeeded();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const cw = Math.round(rect.width);
    const ch = Math.round(rect.height);
    if (cw === 0 || ch === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(cw * dpr);
    const targetH = Math.round(ch * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (cachedCtx !== ctx) {
      cachedCtx = ctx;
      drawingUtils = new DrawingUtilsClass(ctx);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetW, targetH);

    const vw = video.videoWidth || cw;
    const vh = video.videoHeight || ch;
    const scale = Math.max(cw / vw, ch / vh);
    const offsetX = (cw - vw * scale) / 2;
    const offsetY = (ch - vh * scale) / 2;

    const gazeCol = scoreColor(debug.frameGaze);
    const postureCol = scoreColor(debug.framePosture);

    // Map normalized video landmarks pixel-accurately onto object-cover box
    ctx.save();
    ctx.setTransform((vw * scale) / cw, 0, 0, (vh * scale) / ch, offsetX * dpr, offsetY * dpr);

    // 1. Clean posture guide: horizontal level reference + shoulder bar + subtle spine tick
    if (pose && pose.length > POSE.rightShoulder) {
      const ls = pose[POSE.leftShoulder];
      const rs = pose[POSE.rightShoulder];
      if (isVisible(ls) && isVisible(rs)) {
        const lsX = ls.x * targetW;
        const lsY = ls.y * targetH;
        const rsX = rs.x * targetW;
        const rsY = rs.y * targetH;
        const midX = (lsX + rsX) / 2;
        const midY = (lsY + rsY) / 2;

        // Soft horizontal horizon reference through shoulder midpoint
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.2 * dpr;
        ctx.setLineDash([4 * dpr, 5 * dpr]);
        ctx.beginPath();
        ctx.moveTo(Math.min(lsX, rsX) - 10 * dpr, midY);
        ctx.lineTo(Math.max(lsX, rsX) + 10 * dpr, midY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Clean shoulder-level bar colored by posture score
        ctx.save();
        ctx.globalAlpha = 0.82;
        ctx.strokeStyle = postureCol;
        ctx.lineWidth = 2.6 * dpr;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(lsX, lsY);
        ctx.lineTo(rsX, rsY);
        ctx.stroke();

        // Minimal joint dots
        ctx.fillStyle = postureCol;
        for (const [x, y] of [
          [lsX, lsY],
          [rsX, rsY],
        ]) {
          ctx.beginPath();
          ctx.arc(x, y, 3.2 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle vertical center alignment tick above shoulder midpoint
        const nose = face?.[FACE.noseTip] ?? pose[POSE.nose];
        if (nose) {
          const tickTopY = midY - Math.min(46 * dpr, Math.max(16 * dpr, (midY - nose.y * targetH) * 0.45));
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = postureCol;
          ctx.lineWidth = 1.5 * dpr;
          ctx.setLineDash([3 * dpr, 4 * dpr]);
          ctx.beginPath();
          ctx.moveTo(midX, midY);
          ctx.lineTo(midX, tickTopY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }

    // 2. Clean studio-style face framing brackets + minimal eye & gaze indicator (no creepy eye loops)
    if (face && face.length > FACE.leftCheek) {
      const top = face[FACE.forehead];
      const chin = face[FACE.chin];
      const rCheek = face[FACE.rightCheek];
      const lCheek = face[FACE.leftCheek];
      if (top && chin && rCheek && lCheek) {
        const xs = [top.x, chin.x, rCheek.x, lCheek.x].map((v) => v * targetW);
        const ys = [top.y, chin.y, rCheek.y, lCheek.y].map((v) => v * targetH);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const bw = maxX - minX;
        const bh = maxY - minY;
        const padX = bw * 0.14;
        const padY = bh * 0.12;
        const x1 = minX - padX;
        const y1 = minY - padY;
        const x2 = maxX + padX;
        const y2 = maxY + padY;
        const corner = Math.min(bw, bh) * 0.22;

        // 4 sleek viewfinder corner brackets
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = gazeCol;
        ctx.lineWidth = 2 * dpr;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x1, y1 + corner);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1 + corner, y1);
        // Top-right
        ctx.moveTo(x2 - corner, y1);
        ctx.lineTo(x2, y1);
        ctx.lineTo(x2, y1 + corner);
        // Bottom-left
        ctx.moveTo(x1, y2 - corner);
        ctx.lineTo(x1, y2);
        ctx.lineTo(x1 + corner, y2);
        // Bottom-right
        ctx.moveTo(x2 - corner, y2);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2, y2 - corner);
        ctx.stroke();
        ctx.restore();
      }

      // Soft translucent dots at eye/iris centers (gentle, non-intrusive)
      const rDot = face.length >= 478 ? face[FACE.rightIris] : face[FACE.rightEyeOuter];
      const lDot = face.length >= 478 ? face[FACE.leftIris] : face[FACE.leftEyeOuter];
      if (rDot && lDot) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = "#ffffff";
        for (const pt of [rDot, lDot]) {
          ctx.beginPath();
          ctx.arc(pt.x * targetW, pt.y * targetH, 2.2 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Clean floating gaze focus reticle (centered when on-lens, drifts gently when looking away)
      if (gazeVec) {
        const cx = gazeVec.nx * targetW;
        const cy = gazeVec.ny * targetH;
        const mag = Math.hypot(gazeVec.dx, gazeVec.dy);
        const shiftX = cx + gazeVec.dx * 44 * dpr;
        const shiftY = cy + gazeVec.dy * 44 * dpr;

        ctx.save();
        // Faint anchor ring
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = gazeCol;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, 7 * dpr, 0, Math.PI * 2);
        ctx.stroke();

        // Soft directional cue only when drifting away
        if (mag > 0.16) {
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = gazeCol;
          ctx.lineWidth = 1.8 * dpr;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(shiftX, shiftY);
          ctx.stroke();

          ctx.fillStyle = gazeCol;
          ctx.beginPath();
          ctx.arc(shiftX, shiftY, 3 * dpr, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = gazeCol;
          ctx.beginPath();
          ctx.arc(cx, cy, 2.4 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3. Soft hand accents when gestures enter frame
    if (drawingUtils) {
      if (leftHand?.length) {
        drawingUtils.drawConnectors(leftHand, Holistic.HAND_CONNECTIONS, {
          color: "rgba(52, 211, 153, 0.45)",
          lineWidth: 1.5 * dpr,
        });
      }
      if (rightHand?.length) {
        drawingUtils.drawConnectors(rightHand, Holistic.HAND_CONNECTIONS, {
          color: "rgba(52, 211, 153, 0.45)",
          lineWidth: 1.5 * dpr,
        });
      }
    }

    ctx.restore();

    // 4. Compact diagnostic HUD strip in screen pixels (bottom-left)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const irisTag =
      debug.irisSource === "blendshape"
        ? `eye:${debug.irisDev.toFixed(2)}`
        : debug.irisSource === "iris"
          ? `iris:${debug.irisDev.toFixed(2)}`
          : "iris:—";
    const hudText = [
      `F:${debug.faceDetected ? "OK" : "LOST"}`,
      `P:${debug.poseDetected ? "OK" : "LOST"}`,
      `yaw:${debug.yaw.toFixed(2)}`,
      `roll:${Math.round(debug.rollDeg)}°`,
      irisTag,
      `tilt:${Math.round(debug.shoulderTiltDeg)}°`,
      debug.postureCue,
    ].join(" · ");

    ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    const textWidth = ctx.measureText(hudText).width;
    const padX = 7;
    const boxW = Math.min(cw - 16, textWidth + padX * 2);
    const boxH = 20;
    const bx = 8;
    const by = ch - boxH - 8;

    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.fillText(hudText, bx + padX, by + 13.5, boxW - padX * 2);

    overlayWasDrawn = true;
  };

  const loop = () => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);

    const video = getVideo();
    if (!video || video.readyState < 2 || video.videoWidth === 0) return;

    const nowPerf = performance.now();
    if (nowPerf - lastPerfTs < 100) return; // ~10 fps
    lastPerfTs = nowPerf;

    let result: HolisticLandmarkerResult;
    try {
      result = lm.detectForVideo(video, nowPerf);
    } catch {
      return;
    }

    const ar = video.videoWidth / Math.max(1, video.videoHeight);
    const paused = options.isPaused?.() ?? false;
    const scoringActive = (options.isScoringActive?.() ?? true) && !paused;
    const pausedMs = options.getPausedMs?.() ?? 0;
    const sessionSec = Math.max(0, (Date.now() - sessionStartMs - pausedMs) / 1000);

    const face = firstSet(result.faceLandmarks);
    const pose = firstSet(result.poseLandmarks);
    const poseWorld = firstSet(result.poseWorldLandmarks);
    const leftHand = firstSet(result.leftHandLandmarks);
    const rightHand = firstSet(result.rightHandLandmarks);

    // -----------------------------------------------------------------------
    // A. GAZE (Roll-corrected 3D head pose + iris/blendshape gaze + lost-face)
    // -----------------------------------------------------------------------
    let frameGaze = 0; // lost face => 0 (never falsely 100)
    let yawMag = 0;
    let dPitch = 0;
    let rollDeg = 0;
    let irisDev = 0;
    let irisSource: FrameDebug["irisSource"] = "none";
    let gazeVec: { nx: number; ny: number; dx: number; dy: number } | null = null;
    let faceDetected = false;

    if (face && face.length > FACE.leftCheek) {
      const rEye = face[FACE.rightEyeOuter];
      const lEye = face[FACE.leftEyeOuter];
      const nose = face[FACE.noseTip];
      const top = face[FACE.forehead];
      const chin = face[FACE.chin];
      const rCheek = face[FACE.rightCheek];
      const lCheek = face[FACE.leftCheek];

      if (rEye && lEye && nose && top && chin && rCheek && lCheek) {
        faceDetected = true;

        // Aspect-corrected isotropic coordinates so roll/yaw/pitch aren't stretched by 16:9
        const rx = rEye.x * ar;
        const ry = rEye.y;
        const lx = lEye.x * ar;
        const ly = lEye.y;
        const eyeMidX = (rx + lx) / 2;
        const eyeMidY = (ry + ly) / 2;
        const eyeDist = Math.hypot(lx - rx, ly - ry) || 0.001;

        const rollRad = Math.atan2(ly - ry, lx - rx);
        rollDeg = Math.abs((rollRad * 180) / Math.PI);

        // Rotate face points by -rollRad into the face's unrolled frame
        const cosR = Math.cos(-rollRad);
        const sinR = Math.sin(-rollRad);
        const rotX = (p: NormalizedLandmark) => (p.x * ar - eyeMidX) * cosR - (p.y - eyeMidY) * sinR;
        const rotY = (p: NormalizedLandmark) => (p.x * ar - eyeMidX) * sinR + (p.y - eyeMidY) * cosR;

        const noseRX = rotX(nose);
        const noseRY = rotY(nose);
        const rCheekRX = rotX(rCheek);
        const lCheekRX = rotX(lCheek);

        // 1) Cheek-asymmetry yaw (invariant to roll and distance)
        const distR = Math.max(0.001, noseRX - rCheekRX);
        const distL = Math.max(0.001, lCheekRX - noseRX);
        const cheekYaw = (distR - distL) / (distR + distL); // signed: -1..+1

        // 2) 3D depth yaw from eye corners (z is scaled like x in MediaPipe)
        const depthYaw = (((lEye.z ?? 0) - (rEye.z ?? 0)) * ar) / eyeDist;
        yawMag = Math.max(Math.abs(cheekYaw), Math.abs(depthYaw) * 0.8);

        // 3) Roll-corrected vertical pitch ratio
        const faceH = Math.max(0.001, rotY(chin) - rotY(top));
        const pitchRatio = noseRY / faceH;

        // Calibrate pitch gently only when head is reasonably centered & upright, clamped to [0.24, 0.38]
        if (pitchCalCount < 10 && yawMag < 0.16 && rollDeg < 14 && pitchRatio > 0.18 && pitchRatio < 0.45) {
          pitchCalCount += 1;
          basePitch += (clamp(pitchRatio, 0.24, 0.38) - basePitch) / pitchCalCount;
        }
        const signedPitch = pitchRatio - basePitch;
        dPitch = Math.abs(signedPitch);

        // 4) Eye / iris gaze
        const bs = readBlendshapeGaze(result.faceBlendshapes);
        let irisPen = 0;
        if (bs.available) {
          irisSource = "blendshape";
          irisDev = bs.blinking ? 0 : bs.deviation;
          irisPen = clamp((irisDev - 0.30) / 0.45, 0, 1);
        } else if (face.length >= 478) {
          const rIris = face[FACE.rightIris];
          const lIris = face[FACE.leftIris];
          const rInner = face[FACE.rightEyeInner];
          const lInner = face[FACE.leftEyeInner];
          const rTop = face[FACE.rightEyeTop];
          const rBot = face[FACE.rightEyeBottom];
          const lTop = face[FACE.leftEyeTop];
          const lBot = face[FACE.leftEyeBottom];

          if (rIris && lIris && rInner && lInner && rTop && rBot && lTop && lBot) {
            irisSource = "iris";
            const rW = Math.max(0.001, Math.abs(rotX(rInner) - rotX(rEye)));
            const lW = Math.max(0.001, Math.abs(rotX(lEye) - rotX(lInner)));
            const rOpen = Math.abs(rotY(rBot) - rotY(rTop)) / rW;
            const lOpen = Math.abs(rotY(lBot) - rotY(lTop)) / lW;
            const blinking = rOpen < 0.14 && lOpen < 0.14;

            if (!blinking) {
              const rT = (rotX(rIris) - rotX(rEye)) / rW;
              const lT = (rotX(lIris) - rotX(lInner)) / lW;
              const horizDev = (Math.abs(rT - 0.5) + Math.abs(lT - 0.5)); // 0 centered, ~0.4-0.7 glancing
              const rVertT = (rotY(rIris) - rotY(rTop)) / Math.max(0.001, rotY(rBot) - rotY(rTop));
              const lVertT = (rotY(lIris) - rotY(lTop)) / Math.max(0.001, rotY(lBot) - rotY(lTop));
              const vertDev = (Math.abs(rVertT - 0.5) + Math.abs(lVertT - 0.5)) * 0.65;
              irisDev = Math.max(horizDev, vertDev);
              irisPen = clamp((irisDev - 0.22) / 0.38, 0, 1);
            }
          }
        }

        // Smooth continuous penalties
        const yawPen = clamp((yawMag - 0.12) / 0.28, 0, 1);
        const pitchPen = clamp((dPitch - 0.065) / 0.135, 0, 1);
        const rollPen = clamp((rollDeg - 13) / 22, 0, 1);

        const combinedDev = clamp(
          Math.max(yawPen, pitchPen, irisPen * 0.85) +
            rollPen * 0.35 +
            0.22 * Math.min(yawPen, pitchPen),
          0,
          1,
        );
        frameGaze = Math.round((1 - combinedDev) * 100);

        const rayCos = Math.cos(rollRad);
        const raySin = Math.sin(rollRad);
        const localDx = clamp(cheekYaw * 1.4, -1, 1);
        const localDy = clamp(signedPitch * 2.6, -1, 1);
        gazeVec = {
          nx: nose.x,
          ny: nose.y,
          dx: localDx * rayCos - localDy * raySin,
          dy: localDx * raySin + localDy * rayCos,
        };
      }
    }

    // -----------------------------------------------------------------------
    // B. POSTURE (Shoulder tilt + head roll + lateral align + slouch + framing)
    // -----------------------------------------------------------------------
    let framePosture = faceDetected ? 68 : 25;
    let frameFidget = 0;
    let shoulderTiltDeg = 0;
    let slouchPen = 0;
    let postureCue = faceDetected ? "No shoulders" : "Out of frame";
    let postureReason = "Off-center posture";
    let poseDetected = false;

    const ls = pose?.[POSE.leftShoulder];
    const rs = pose?.[POSE.rightShoulder];
    const shouldersVisible = Boolean(pose && isVisible(ls) && isVisible(rs));

    if (shouldersVisible && ls && rs) {
      poseDetected = true;
      const shoulderMidX = (ls.x + rs.x) / 2;
      const shoulderMidY = (ls.y + rs.y) / 2;
      const shoulderDx = (ls.x - rs.x) * ar;
      const shoulderDy = ls.y - rs.y;
      const shoulderW = Math.max(0.06, Math.hypot(shoulderDx, shoulderDy));

      // 1) Shoulder roll / unevenness (angle from horizontal, 0..90 deg)
      let rawTilt = Math.abs((Math.atan2(shoulderDy, shoulderDx) * 180) / Math.PI);
      if (rawTilt > 90) rawTilt = 180 - rawTilt;
      shoulderTiltDeg = rawTilt;
      const shoulderTiltPen = clamp((shoulderTiltDeg - 4) / 14, 0, 1);

      // 2) Head roll (from face eye-line, or pose ears if face lost)
      let effectiveHeadRoll = rollDeg;
      if (!faceDetected && pose) {
        const lEar = pose[POSE.leftEar];
        const rEar = pose[POSE.rightEar];
        if (isVisible(lEar) && isVisible(rEar)) {
          let earAngle = Math.abs((Math.atan2(lEar.y - rEar.y, (lEar.x - rEar.x) * ar) * 180) / Math.PI);
          if (earAngle > 90) earAngle = 180 - earAngle;
          effectiveHeadRoll = earAngle;
        }
      }
      const headRollPen = clamp((effectiveHeadRoll - 7) / 18, 0, 1);

      // 3) Head-over-shoulders lateral alignment
      const headRef = face?.[FACE.noseTip] ?? (isVisible(pose[POSE.nose]) ? pose[POSE.nose] : undefined);
      let headAlignPen = 0;
      let neckSlouchPen = 0;
      if (headRef) {
        const lateralOffset = (Math.abs(headRef.x - shoulderMidX) * ar) / shoulderW;
        headAlignPen = clamp((lateralOffset - 0.10) / 0.28, 0, 1);

        // 4a) 2D neck-to-shoulder vertical ratio (absolute guard + personal upright baseline drop)
        const neckRatio = (shoulderMidY - headRef.y) / shoulderW;
        if (
          neckCalCount < 10 &&
          shoulderTiltDeg < 6 &&
          effectiveHeadRoll < 8 &&
          neckRatio >= 0.40 &&
          neckRatio <= 0.85
        ) {
          neckCalCount += 1;
          baseNeckRatio += (neckRatio - baseNeckRatio) / neckCalCount;
        }
        const absNeckPen = clamp((0.40 - neckRatio) / 0.18, 0, 1);
        const relDrop = (baseNeckRatio - neckRatio) / Math.max(0.25, baseNeckRatio);
        const relNeckPen = neckCalCount >= 3 ? clamp((relDrop - 0.10) / 0.22, 0, 1) : 0;
        neckSlouchPen = Math.max(absNeckPen, relNeckPen);
      }

      // 4b) 3D forward head hunch from poseWorldLandmarks (if present)
      let hunch3dPen = 0;
      if (poseWorld && poseWorld.length > POSE.rightShoulder) {
        const wLs = poseWorld[POSE.leftShoulder];
        const wRs = poseWorld[POSE.rightShoulder];
        const wLe = poseWorld[POSE.leftEar];
        const wRe = poseWorld[POSE.rightEar];
        if (wLs && wRs && wLe && wRe) {
          const wShoulderZ = ((wLs.z ?? 0) + (wRs.z ?? 0)) / 2;
          const wEarZ = ((wLe.z ?? 0) + (wRe.z ?? 0)) / 2;
          // Negative z is closer to camera; ears significantly closer than shoulders = forward hunch
          const forwardLeanM = wShoulderZ - wEarZ;
          hunch3dPen = clamp((forwardLeanM - 0.13) / 0.15, 0, 1);
        }
      }
      slouchPen = Math.max(neckSlouchPen, hunch3dPen);

      // 5) Torso framing / centering
      const offCenter = Math.abs(shoulderMidX - 0.5);
      const framingPen = clamp((offCenter - 0.22) / 0.20, 0, 1);

      // 6) Short-window dynamic sway -> fidget (never drifts baseline into slouch)
      shoulderWindow.push({ x: shoulderMidX, y: shoulderMidY });
      if (shoulderWindow.length > 20) shoulderWindow.shift();
      let swayStd = 0;
      if (shoulderWindow.length >= 4) {
        const meanX = shoulderWindow.reduce((s, p) => s + p.x, 0) / shoulderWindow.length;
        const meanY = shoulderWindow.reduce((s, p) => s + p.y, 0) / shoulderWindow.length;
        const variance =
          shoulderWindow.reduce((s, p) => s + (p.x - meanX) ** 2 + (p.y - meanY) ** 2, 0) /
          shoulderWindow.length;
        swayStd = Math.sqrt(variance);
      }
      frameFidget = clamp(Math.round(swayStd * 1100), 0, 100);

      const tiltPts = shoulderTiltPen * 34;
      const headPts = headRollPen * 24 + headAlignPen * 22;
      const slouchPts = slouchPen * 32;
      const framePts = framingPen * 16;
      const penalty = tiltPts + headPts + slouchPts + framePts + (frameFidget / 100) * 12;

      framePosture = clamp(Math.round(100 - penalty), 10, 100);

      if (framePosture >= 75) {
        postureCue = "Upright";
      } else if (slouchPts >= tiltPts && slouchPts >= headPts && slouchPts >= framePts) {
        postureCue = "Slouched";
        postureReason = "Slouched forward";
      } else if (tiltPts >= headPts && tiltPts >= framePts) {
        postureCue = "Tilted";
        postureReason = "Shoulders tilted";
      } else if (headPts >= framePts) {
        postureCue = "Head tilt";
        postureReason = "Head tilted off-axis";
      } else {
        postureCue = "Off-center";
        postureReason = "Off-center framing";
      }
    } else if (faceDetected) {
      // Shoulders out of frame: evaluate head roll & face framing, capped at 70 so missing torso never shows 100%
      const nose = face![FACE.noseTip];
      const headRollPen = clamp((rollDeg - 7) / 18, 0, 1);
      const framingPen = nose ? clamp((Math.abs(nose.x - 0.5) - 0.22) / 0.20, 0, 1) : 0;
      framePosture = clamp(Math.round(70 - headRollPen * 28 - framingPen * 18), 15, 70);
      postureCue = headRollPen > 0.3 ? "Head tilt" : "No shoulders";
      postureReason = headRollPen > 0.3 ? "Head tilted off-axis" : "Shoulders out of frame";
    }

    // -----------------------------------------------------------------------
    // C. SMOOTH LIVE HUD + RESPONSE-ONLY SESSION ACCUMULATION + PINS
    // -----------------------------------------------------------------------
    const alpha = 0.28;
    if (!emaInitialized) {
      emaGaze = frameGaze;
      emaPosture = framePosture;
      emaFidget = frameFidget;
      emaInitialized = true;
    } else {
      emaGaze = emaGaze * (1 - alpha) + frameGaze * alpha;
      emaPosture = emaPosture * (1 - alpha) + framePosture * alpha;
      emaFidget = emaFidget * (1 - alpha) + frameFidget * alpha;
    }

    if (scoringActive) {
      activeSamples += 1;
      sumGaze += frameGaze;
      sumPosture += framePosture;
      sumFidget += frameFidget;

      // "Looked away" timeline pin when gaze stays low for >= 1.5s
      if (frameGaze < 45) {
        if (awayStartSec === 0) awayStartSec = sessionSec;
        const dur = sessionSec - awayStartSec;
        if (!awayLogged && dur >= 1.5 && sessionSec - lastGazePinSec >= 6) {
          awayLogged = true;
          lastGazePinSec = sessionSec;
          onEvent({
            sec: Math.max(1, Math.round(awayStartSec)),
            type: "gaze",
            label: faceDetected
              ? `Looked away from lens (${dur.toFixed(1)}s)`
              : `Face out of frame (${dur.toFixed(1)}s)`,
            durationSec: dur,
            severity: 60,
          });
        }
      } else if (frameGaze >= 60) {
        awayStartSec = 0;
        awayLogged = false;
      }

      // Posture timeline pin when posture stays low for >= 2s
      if (framePosture < 62) {
        if (badPostureStartSec === 0) badPostureStartSec = sessionSec;
        const dur = sessionSec - badPostureStartSec;
        if (!badPostureLogged && dur >= 2 && sessionSec - lastPosturePinSec >= 8) {
          badPostureLogged = true;
          lastPosturePinSec = sessionSec;
          onEvent({
            sec: Math.max(1, Math.round(badPostureStartSec)),
            type: "posture",
            label: `${postureReason} (${dur.toFixed(1)}s)`,
            durationSec: dur,
            severity: 50,
          });
        }
      } else if (framePosture >= 75) {
        badPostureStartSec = 0;
        badPostureLogged = false;
      }

      // Explicit head-tilt pin: separate from general posture so a lean is named.
      if (faceDetected && rollDeg >= 15) {
        if (tiltStartSec === 0) tiltStartSec = sessionSec;
        const dur = sessionSec - tiltStartSec;
        if (!tiltLogged && dur >= 1.5 && sessionSec - lastPosturePinSec >= 8) {
          tiltLogged = true;
          lastPosturePinSec = sessionSec;
          onEvent({
            sec: Math.max(1, Math.round(tiltStartSec)),
            type: "posture",
            label: `Head tilted ${Math.round(rollDeg)}°`,
            durationSec: dur,
            severity: 55,
          });
        }
      } else if (rollDeg < 10) {
        tiltStartSec = 0;
        tiltLogged = false;
      }

      // Open hand gestures
      const hands = Boolean(leftHand?.length || rightHand?.length);
      if (hands && !gestureActive) {
        gestureCount += 1;
        if (gestureCount <= 3) {
          onEvent({
            sec: Math.max(1, Math.round(sessionSec)),
            type: "gesture",
            label: "Open gesture detected",
            good: true,
            severity: 10,
          });
        }
      }
      gestureActive = hands;
    } else if (paused) {
      awayStartSec = 0;
      awayLogged = false;
      badPostureStartSec = 0;
      badPostureLogged = false;
      tiltStartSec = 0;
      tiltLogged = false;
    }

    drawOverlay(
      video,
      face,
      pose,
      leftHand,
      rightHand,
      {
        faceDetected,
        poseDetected,
        irisSource,
        yaw: yawMag,
        pitchDelta: dPitch,
        rollDeg,
        irisDev,
        shoulderTiltDeg,
        slouch: slouchPen,
        postureCue,
        frameGaze,
        framePosture,
      },
      gazeVec,
    );

    onTick({
      eyeContact: Math.round(clamp(emaGaze, 0, 100)),
      posture: Math.round(clamp(emaPosture, 0, 100)),
      gestures: gestureCount,
      fidget: Math.round(clamp(emaFidget, 0, 100)),
    });
  };

  raf = requestAnimationFrame(loop);

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      clearOverlayIfNeeded();
      try {
        lm.close();
      } catch {
        /* already closed */
      }
    },
    resetSession: (nextStartedAt: number) => {
      sessionStartMs = nextStartedAt;
      activeSamples = 0;
      sumGaze = 0;
      sumPosture = 0;
      sumFidget = 0;
      awayStartSec = 0;
      awayLogged = false;
      lastGazePinSec = -99;
      badPostureStartSec = 0;
      badPostureLogged = false;
      lastPosturePinSec = -99;
      tiltStartSec = 0;
      tiltLogged = false;
      gestureActive = false;
      gestureCount = 0;
      shoulderWindow.length = 0;
    },
    getSummary: (): LiveMetrics => {
      if (activeSamples === 0) {
        return {
          eyeContact: Math.round(clamp(emaGaze, 0, 100)),
          posture: Math.round(clamp(emaPosture, 0, 100)),
          gestures: gestureCount,
          fidget: Math.round(clamp(emaFidget, 0, 100)),
        };
      }
      return {
        eyeContact: Math.round(clamp(sumGaze / activeSamples, 0, 100)),
        posture: Math.round(clamp(sumPosture / activeSamples, 0, 100)),
        gestures: gestureCount,
        fidget: Math.round(clamp(sumFidget / activeSamples, 0, 100)),
      };
    },
  };
}
