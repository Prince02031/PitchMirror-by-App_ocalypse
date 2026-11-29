/**
 * Free browser speech recognition (Chrome / Edge). No API key, no account.
 * Falls back silently when the browser does not implement it.
 */

import { localizeBanglish } from "./fillers";

interface RecognitionResult {
  isFinal: boolean;
  length: number;
  0: { transcript: string };
  [index: number]: { transcript: string };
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
  start: (track?: MediaStreamTrack) => void;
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
  alternatives?: string[];
}

export interface SpeechOptions {
  lang?: string;
  /** Audio track already captured by the app; lets two recognisers share one mic. */
  audioTrack?: MediaStreamTrack;
  /** Bangla-only recogniser results, used for filler detection. */
  onBanglish?: (text: string) => void;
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

/** Collapse recogniser loops such as "mane mane mane" into one token. */
function sanitizeTranscript(value: string): string {
  return value
    .replace(/\b([\p{L}\p{N}']+)\b(?:\s+\1\b){2,}/giu, "$1")
    .replace(/\s+/g, " ")
    .trim();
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
  let lastFinal = { text: "", at: 0 };
  const recognition = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = options.lang ?? "en-IN";
  recognition.maxAlternatives = 3;

  const publish = () =>
    onUpdate?.(sanitizeTranscript(localizeBanglish(`${finalText}${interimText}`)));

  recognition.onresult = (event) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const alternatives = Array.from(
        { length: Number(result.length) || 1 },
        (_, alternativeIndex) => result[alternativeIndex]?.transcript?.trim() ?? "",
      ).filter(Boolean);
      const text = alternatives[0] ?? "";
      const display = localizeBanglish(text.trim());
      if (display && utteranceStartMs === 0) utteranceStartMs = Date.now();
      if (result.isFinal) {
        const now = Date.now();
        const repeated =
          display.length > 0 && display === lastFinal.text && now - lastFinal.at < 2500;
        if (!repeated) {
          finalText += `${display} `;
          const endMs = now;
          if (display && options.onSegment) {
            options.onSegment({
              text: display,
              alternatives: alternatives.slice(1),
              startMs: utteranceStartMs || endMs,
              endMs,
            });
          }
          lastFinal = { text: display, at: now };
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
      const track = options.audioTrack;
      if (track && track.readyState !== "live") return;
      try {
        if (track) recognition.start(track);
        else recognition.start();
      } catch {
        /* already starting */
      }
    }, 250);
  };

  let banglaRecognition: RecognitionLike | null = null;
  let banglaTrack: MediaStreamTrack | null = null;
  if (options.audioTrack && options.onBanglish) {
    try {
      banglaTrack = options.audioTrack.clone();
    } catch {
      banglaTrack = null;
    }
  }
  if (options.audioTrack && banglaTrack && options.onBanglish) {
    const bangla = new Ctor();
    bangla.continuous = true;
    bangla.interimResults = false;
    bangla.lang = "bn-BD";
    bangla.maxAlternatives = 3;
    bangla.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result.isFinal) continue;
        const text = result[0]?.transcript?.trim() ?? "";
        if (text) options.onBanglish?.(text);
      }
    };
    bangla.onerror = () => {
      banglaRecognition = null;
    };
    bangla.onend = () => {
      if (!active) return;
      window.setTimeout(() => {
        if (!active || !banglaTrack || banglaTrack.readyState !== "live") return;
        try {
          bangla.start(banglaTrack);
        } catch {
          /* second recogniser is optional */
        }
      }, 250);
    };
    try {
      bangla.start(banglaTrack);
      banglaRecognition = bangla;
    } catch {
      banglaRecognition = null;
    }
  }

  try {
    if (options.audioTrack) recognition.start(options.audioTrack);
    else recognition.start();
  } catch {
    try {
      recognition.start();
    } catch {
      try {
        banglaRecognition?.stop();
        banglaTrack?.stop();
      } catch {
        /* optional recogniser */
      }
      return { supported: false };
    }
  }

  return {
    supported: true,
    getText: () => sanitizeTranscript(localizeBanglish(`${finalText}${interimText}`)),
    stop: () => {
      active = false;
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
      try {
        banglaRecognition?.stop();
      } catch {
        /* already stopped */
      }
      try {
        banglaTrack?.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}
