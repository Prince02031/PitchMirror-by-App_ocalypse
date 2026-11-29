/**
 * API client for the local Express backend (same origin through the Vite proxy).
 * Every call returns null on transport failure so screens can fall back to the
 * clearly-labelled local sandbox.
 */

const TIMEOUT_MS = 6000;

interface CallOptions {
  /** Override the default timeout for slow endpoints such as AI generation. */
  timeoutMs?: number;
}

async function call<T>(
  path: string,
  init?: RequestInit,
  options?: CallOptions,
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? TIMEOUT_MS);
  try {
    const res = await fetch(path, {
      ...init,
      credentials: "same-origin",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ApplinkResponse {
  statusCode?: string;
  statusDetail?: string;
  [key: string]: unknown;
}

interface ServerReport {
  id: string;
  mode: string;
  prompt: string;
  createdAt: number;
  unlocked: boolean;
  metrics: unknown;
  analysis: unknown;
}

export type IeltsBand = "5" | "5.5" | "6" | "6.5" | "7" | "7.5" | "8" | "8.5" | "9";

export const api = {
  async online(): Promise<boolean> {
    const res = await call<{ ok?: boolean }>("/api/health");
    return Boolean(res?.ok);
  },

  async health(): Promise<{ mode: string; simulatorEnabled: boolean } | null> {
    const res = await call<{ ok?: boolean; mode?: string; simulatorEnabled?: boolean }>("/api/health");
    if (!res?.ok) return null;
    return {
      mode: String(res.mode ?? ""),
      simulatorEnabled: res.simulatorEnabled === true,
    };
  },

  requestOtp(msisdn: string) {
    return call<ApplinkResponse>("/api/auth/otp/request", {
      method: "POST",
      body: JSON.stringify({ msisdn }),
    });
  },

  verifyOtp(msisdn: string, otp: string) {
    return call<ApplinkResponse>("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ msisdn, otp }),
    });
  },

  analyze(payload: {
    mode: string;
    prompt: string;
    metrics: unknown;
    pins: unknown;
    analysis?: unknown;
    stages?: unknown;
  }) {
    return call<ApplinkResponse & { report?: ServerReport }>("/api/sessions/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  evaluateInterview(
    answers: Array<{
      questionId: string;
      question: string;
      transcript: string;
      durationSec?: number;
    }>,
  ) {
    return call<
      ApplinkResponse & {
        model?: string;
        evaluation?: {
          answers: Array<{
            questionId: string;
            situation: { present: boolean; score: number; evidence: string };
            task: { present: boolean; score: number; evidence: string };
            action: { present: boolean; score: number; evidence: string };
            result: { present: boolean; score: number; evidence: string };
            rewrite?: string;
            polished?: string;
          }>;
        };
      }
    >(
      "/api/ai/interview/evaluate",
      {
        method: "POST",
        body: JSON.stringify({ answers }),
      },
      { timeoutMs: 22000 },
    );
  },

  polishTranscript(payload: { transcript: string; mode: string; prompt: string }) {
    return call<
      ApplinkResponse & {
        polished?: string;
        model?: string;
        assessment?: {
          onTopic: boolean;
          relevance: number;
          coherence: number;
          lexical: number;
          grammar: number;
          reason: string;
        };
      }
    >(
      "/api/ai/polish",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { timeoutMs: 22000 },
    );
  },

  reports() {
    return call<{ statusCode: string; reports: ServerReport[] }>("/api/reports");
  },

  report(id: string) {
    return call<{ statusCode: string; report: ServerReport }>(`/api/reports/${id}`);
  },

  deleteReport(id: string) {
    return call<ApplinkResponse>(`/api/reports/${id}`, { method: "DELETE" });
  },

  startCharge(reportId: string, amountBdt = 5) {
    return call<ApplinkResponse>("/api/billing/caas/initiate", {
      method: "POST",
      body: JSON.stringify({ reportId, amountBdt }),
    });
  },

  verifyCharge(externalTrxId: string, otp: string) {
    return call<ApplinkResponse>("/api/billing/caas/verify", {
      method: "POST",
      body: JSON.stringify({ externalTrxId, otp }),
    });
  },

  subscribe(consentWording?: string) {
    return call<ApplinkResponse>("/api/billing/sub/start", {
      method: "POST",
      body: JSON.stringify({ consentWording }),
    });
  },

  subStatus() {
    return call<ApplinkResponse>("/api/billing/sub/status");
  },

  unsubscribe() {
    return call<ApplinkResponse>("/api/billing/sub/stop", { method: "POST" });
  },

  mentorFeedback(shareCode?: string) {
    const query = shareCode ? `?code=${encodeURIComponent(shareCode)}` : "";
    return call<{
      statusCode: string;
      feedback: Array<{
        id: number;
        report_id: string;
        sender_msisdn: string;
        tip_text: string;
        received_at: string;
      }>;
    }>(`/api/mentor-feedback${query}`);
  },

  scheduleSession(sessionId: string, scheduledInterviewAt: string) {
    return call<ApplinkResponse>(`/api/sessions/${sessionId}/schedule`, {
      method: "POST",
      body: JSON.stringify({ scheduledInterviewAt }),
    });
  },

  sendSms(to: string, message: string) {
    return call<ApplinkResponse>("/api/sms/send", {
      method: "POST",
      body: JSON.stringify({ to, message }),
    });
  },

  /** Replay a carrier-shaped MO SMS into the real inbound webhook. */
  simulateMoSms(payload: {
    applicationId: string;
    requestId: string;
    sourceAddress: string;
    message: string;
  }) {
    return call<ApplinkResponse>("/api/applink/sms/receive", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  cheatSheet(reportId: string) {
    return call<ApplinkResponse>("/api/sms/cheat-sheet", {
      method: "POST",
      body: JSON.stringify({ reportId }),
    });
  },

  createCohort(input: { org: string; track: string; prompt: string }) {
    return call<ApplinkResponse & { cohort?: Record<string, unknown> }>("/api/cohorts", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  cohorts() {
    return call<{ statusCode: string; cohorts: Array<Record<string, unknown>> }>("/api/cohorts");
  },

  inviteCohort(id: string, count: number, consent: boolean) {
    return call<ApplinkResponse & { cohort?: Record<string, unknown> }>(
      `/api/cohorts/${id}/invite`,
      { method: "POST", body: JSON.stringify({ count, consent }) },
    );
  },

  leaderboard(id: string) {
    return call<{ statusCode: string; candidates: Array<Record<string, unknown>> }>(
      `/api/cohorts/${id}/leaderboard`,
    );
  },

  simulatorCharge(amountBdt: number) {
    return call<ApplinkResponse>("/api/simulator/charge", {
      method: "POST",
      body: JSON.stringify({ amountBdt }),
    });
  },

  aiStatus() {
    return call<{
      statusCode: string;
      enabled: boolean;
      evaluationEnabled: boolean;
      models: string[];
      scope: string;
    }>("/api/ai/status");
  },

  generateInterviewPlan(context: string, difficulty: "standard" | "strict" | "supportive") {
    return call<
      ApplinkResponse & {
        plan?: {
          mode: string;
          context: string;
          difficulty: string;
          model: string;
          stages: Array<Record<string, unknown>>;
        };
        fallback?: boolean;
      }
    >("/api/ai/interview/plan", {
      method: "POST",
      body: JSON.stringify({ context, difficulty }),
    }, { timeoutMs: 90000 });
  },

  generateIeltsPlan(context: string, band: IeltsBand) {
    return call<
      ApplinkResponse & {
        plan?: {
          mode: string;
          context: string;
          band: string;
          model: string;
          stages: Array<Record<string, unknown>>;
        };
        fallback?: boolean;
      }
    >("/api/ai/ielts/plan", {
      method: "POST",
      body: JSON.stringify({ context, band }),
    }, { timeoutMs: 90000 });
  },
};
