export type Mode = "job" | "ielts" | "pitch" | "custom";

export type PinType = "gaze" | "pause" | "gesture" | "filler" | "posture";

export interface TimelinePin {
  sec: number;
  type: PinType;
  label: string;
  good?: boolean;
  durationSec?: number;
  severity?: number;
}

export interface VisionMetrics {
  eyeContact: number;
  posture: number;
  gestures: number;
  fidget: number;
  wpm: number;
  fillers: number;
  durationSec: number;
  recordingDurationSec?: number;
  speechRatio: number;
  pauses: { sec: number; len: number }[];
  visionAvailable?: boolean;
}

export interface IeltsBand {
  overall: number;
  fluencyCoherence: number;
  lexicalResource: number;
  grammarAccuracy: number;
  deliveryPronunciation: number;
}

export interface StarScore {
  situation: number;
  task: number;
  action: number;
  result: number;
}

export interface RubricScore {
  id: string;
  label: string;
  score: number;
  weight: number;
  note: string;
}

export type StarBeat = "situation" | "task" | "action" | "result";

export interface StarBeatResult {
  present: boolean;
  score: number;
  evidence: string;
}

export interface StarEvaluation {
  situation: StarBeatResult;
  task: StarBeatResult;
  action: StarBeatResult;
  result: StarBeatResult;
  starComplete: boolean;
  missing: string[];
  rewrite: string;
  source: "ai" | "rules";
}

export type FillerCategory = "english" | "banglish";

export interface FillerTermCount {
  term: string;
  matched: string;
  category: FillerCategory;
  count: number;
}

export interface FillerBreakdown {
  english: number;
  banglish: number;
  terms: FillerTermCount[];
}

export interface StageResult {
  stageId: string;
  title: string;
  prompt: string;
  score: number;
  note: string;
  star?: StarEvaluation;
}

export interface IeltsReview {
  onTopic: boolean;
  relevance: number;
  coherence: number;
  lexical: number;
  grammar: number;
  reason: string;
}

export interface AnswerQuality {
  valid: boolean;
  reasons: string[];
  wordCount: number;
  fillerRate: number;
  uniqueRatio: number;
}

export interface ReportAnalysis {
  readinessScore: number;
  headlineStat: string;
  transcript: string;
  wpm: number;
  starScore: StarScore;
  ieltsBand?: IeltsBand;
  timelinePins: TimelinePin[];
  sayThisInstead: string;
  topFixes: string[];
  followUpQuestions: string[];
  engine: "on-device" | "gemini";
  arena?: string;
  rubricScores?: RubricScore[];
  stageResults?: StageResult[];
  transcriptSource?: "browser" | "none";
  confidence?: "measured" | "estimated";
  fillerCount?: number;
  fillerBreakdown?: FillerBreakdown;
  starEvaluatedBy?: "ai" | "rules";
  answerQuality?: AnswerQuality;
  ieltsReview?: IeltsReview;
}

export interface SessionReport {
  id: string;
  sessionId?: string;
  shareCode?: string;
  mode: Mode;
  prompt: string;
  createdAt: number;
  unlocked: boolean;
  videoKey?: string;
  videoUrl?: string;
  smsAvailable?: boolean;
  sharedCohortId?: string | null;
  metrics: VisionMetrics;
  analysis: ReportAnalysis;
}

export interface Account {
  msisdn: string | null;
  verified: boolean;
  otpSentAt: number | null;
  otpCode: string | null;
  attempts: number;
}

export interface Subscription {
  active: boolean;
  since: number | null;
  renewsAt: number | null;
}

export interface SmsEvent {
  id: string;
  direction: "in" | "out";
  peer: string;
  text: string;
  at: number;
  status: "delivered" | "sent" | "failed";
}

export type WebhookChannel = "caas" | "sms" | "mo" | "subscription";

export interface WebhookEvent {
  id: string;
  path: string;
  channel: WebhookChannel;
  at: number;
  status: string;
  payload: Record<string, unknown>;
  simulated: boolean;
}

export interface Cohort {
  id: string;
  org: string;
  track: Mode;
  prompt: string;
  inviteCode: string;
  invited: number;
  completed: number;
  createdAt: number;
}

export interface Candidate {
  id: string;
  msisdn: string;
  track: Mode;
  readiness: number;
  wpm: number;
  fillers: number;
  ielts: number;
  gaze: number;
  carrierVerified: boolean;
  cohortId?: string;
}

export interface ChargeTx {
  id: string;
  reportId: string;
  amountPoisha: number;
  status: "PENDING" | "OTP_SENT" | "VERIFIED" | "SETTLED" | "FAILED";
  correlator: string | null;
  createdAt: number;
}
