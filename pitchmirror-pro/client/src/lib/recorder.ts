import { openDB } from "idb";

const DB_NAME = "pitchmirror-db";
const STORE = "videos";
const memory = new Map<string, Blob>();

async function videoDb() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    },
  });
}

export async function saveVideo(key: string, blob: Blob): Promise<void> {
  memory.set(key, blob);
  try {
    const db = await videoDb();
    await db.put(STORE, blob, key);
  } catch {
    /* IndexedDB unavailable — memory copy remains for this tab */
  }
}

export async function getVideoBlob(key: string): Promise<Blob | undefined> {
  if (memory.has(key)) return memory.get(key);
  try {
    const db = await videoDb();
    return (await db.get(STORE, key)) as Blob | undefined;
  } catch {
    return undefined;
  }
}

export async function getVideoUrl(key: string): Promise<string | null> {
  const blob = await getVideoBlob(key);
  return blob ? URL.createObjectURL(blob) : null;
}

export async function deleteVideo(key: string): Promise<void> {
  memory.delete(key);
  try {
    const db = await videoDb();
    await db.delete(STORE, key);
  } catch {
    /* IndexedDB unavailable */
  }
}

export function pickMimeType(): string {
  const options = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const type of options) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

export interface RecorderHandle {
  mimeType: string;
  pause: () => void;
  resume: () => void;
  stop: () => Promise<Blob>;
}

export function createRecorder(stream: MediaStream): RecorderHandle | null {
  if (typeof MediaRecorder === "undefined") return null;
  const mimeType = pickMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined,
    );
  } catch {
    return null;
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start(1000);

  return {
    mimeType: recorder.mimeType || mimeType || "video/webm",
    pause: () => {
      if (recorder.state === "recording") recorder.pause();
    },
    resume: () => {
      if (recorder.state === "paused") recorder.resume();
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        const finish = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" }));
        };
        if (recorder.state === "inactive") {
          finish();
          return;
        }
        recorder.onstop = finish;
        recorder.stop();
      }),
  };
}
