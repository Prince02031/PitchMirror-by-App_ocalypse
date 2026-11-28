/**
 * Free browser speech recognition (Chrome / Edge). No API key, no account.
 * Falls back silently when the browser does not implement it.
 */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}

interface RecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

export interface SpeechHandle {
  supported: true;
  getText: () => string;
  stop: () => void;
}

export interface SpeechSegment {
  text: string;
  startMs: number;
  endMs: number;
}

export interface SpeechOptions {
  lang?: string;
  /** Fires once per finalised utterance with its wall-clock span. */
  onSegment?: (segment: SpeechSegment) => void;
}

export type SpeechSupport = SpeechHandle | { supported: false };

function getCtor(): RecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function browserSpeechSupported(): boolean {
  return getCtor() !== null;
}

export function startSpeech(
  onUpdate?: (text: string) => void,
  options: SpeechOptions = {},
): SpeechSupport {
  const Ctor = getCtor();
  if (!Ctor) return { supported: false };

  let finalText = "";
  let interimText = "";
  let active = true;
  let utteranceStartMs = 0;
  const recognition = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = options.lang ?? "en-US";
  recognition.maxAlternatives = 1;

  const publish = () => onUpdate?.(`${finalText}${interimText}`.trim());

  recognition.onresult = (event) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const text = result[0]?.transcript ?? "";
      if (text.trim() && utteranceStartMs === 0) utteranceStartMs = Date.now();
      if (result.isFinal) {
        finalText += `${text.trim()} `;
        const endMs = Date.now();
        if (text.trim() && options.onSegment) {
          options.onSegment({
            text: text.trim(),
            startMs: utteranceStartMs || endMs,
            endMs,
          });
        }
        utteranceStartMs = 0;
      } else {
        interim += text;
      }
    }
    interimText = interim;
    publish();
  };

  recognition.onerror = (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      active = false;
    }
  };

  recognition.onend = () => {
    if (!active) return;
    // Chrome stops after short silences; restart while the session is live.
    window.setTimeout(() => {
      if (!active) return;
      try {
        recognition.start();
      } catch {
        /* already starting */
      }
    }, 250);
  };

  try {
    recognition.start();
  } catch {
    return { supported: false };
  }

  return {
    supported: true,
    getText: () => `${finalText}${interimText}`.trim(),
    stop: () => {
      active = false;
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}
