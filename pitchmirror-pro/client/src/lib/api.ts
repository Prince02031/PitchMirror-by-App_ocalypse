/**
 * API client for the local Express backend (same origin through the Vite proxy).
 * Every call returns null on transport failure so screens can fall back to the
 * clearly-labelled local sandbox.
 */

const TIMEOUT_MS = 16000;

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

  firebaseLogin(idToken: string) {
    return call<ApplinkResponse>("/api/auth/firebase", {
      method: "POST",
      body: JSON.stringify({ idToken }),
    });
  },

  logout() {
    return call<ApplinkResponse>("/api/auth/logout", { method: "POST" });
  },

  me() {
    return call<{
      statusCode: string;
      user?: { id: number; msisdn: string; email: string | null; firebase: boolean };
    }>("/api/auth/me");
  },

  analyze(payload: {
    reportId?: string;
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

  uploadReportVideo(reportId: string, blob: Blob, durationSec?: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    const form = new FormData();
    form.append("video", blob, `report-${reportId}.webm`);
    if (durationSec) form.append("durationSec", String(Math.round(durationSec)));
    return fetch(`/api/reports/${reportId}/video`, {
      method: "POST",
      body: form,
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        const text = await response.text();
        return text ? (JSON.parse(text) as ApplinkResponse & { video?: { url: string } }) : null;
      })
      .catch(() => null)
      .finally(() => clearTimeout(timer));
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

  mentorFeedbackForReport(reportId: string) {
    return call<{
      statusCode: string;
      feedback: Array<{
        id: number;
        report_id: string;
        sender_msisdn: string;
        tip_text: string;
        received_at: string;
      }>;
    }>(`/api/mentor-feedback?reportId=${encodeURIComponent(reportId)}`);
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

  myOrgs() {
    return call<{
      statusCode: string;
      memberships: Array<{ org_id: string; role: string; status: string; name: string }>;
    }>("/api/orgs/mine");
  },

  createOrg(input: { name: string; type?: string; contactEmail?: string }) {
    return call<ApplinkResponse & { org?: { id: string; name: string; role: string } }>("/api/orgs", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  orgCohorts(orgId: string) {
    return call<{ statusCode: string; cohorts: Array<Record<string, unknown>> }>(
      `/api/orgs/${orgId}/cohorts`,
    );
  },

  createOrgCohort(
    orgId: string,
    input: { name: string; track: string; prompt?: string; deadline?: string },
  ) {
    return call<ApplinkResponse & { cohort?: { id: string; name: string; track: string } }>(
      `/api/orgs/${orgId}/cohorts`,
      { method: "POST", body: JSON.stringify(input) },
    );
  },

  addCohortLearner(orgId: string, cohortId: string, msisdn: string) {
    return call<ApplinkResponse>(`/api/orgs/${orgId}/cohorts/${cohortId}/learners`, {
      method: "POST",
      body: JSON.stringify({ msisdn }),
    });
  },

  addCohortMentor(orgId: string, cohortId: string, msisdn: string) {
    return call<ApplinkResponse>(`/api/orgs/${orgId}/cohorts/${cohortId}/mentors`, {
      method: "POST",
      body: JSON.stringify({ msisdn }),
    });
  },

  orgOverview(orgId: string) {
    return call<{
      statusCode: string;
      overview?: {
        members: Array<{ role: string; n: number }>;
        sharedReports: number;
        averageReadiness: number | null;
      };
    }>(`/api/orgs/${orgId}/overview`);
  },

  orgMembers(orgId: string) {
    return call<{
      statusCode: string;
      members: Array<{
        user_id: number;
        role: string;
        status: string;
        created_at: string;
        msisdn: string;
        email: string | null;
        display: string;
        self: boolean;
      }>;
    }>(`/api/orgs/${orgId}/members`);
  },

  removeOrgMember(orgId: string, userId: number) {
    return call<ApplinkResponse>(`/api/orgs/${orgId}/members/${userId}`, {
      method: "DELETE",
    });
  },

  createOrgInvite(
    orgId: string,
    input: { role: string; email?: string; cohortId?: string },
  ) {
    return call<
      ApplinkResponse & {
        invite?: {
          id: string;
          code: string;
          role: string;
          email: string;
          cohortId: string | null;
          expiresAt: string;
        };
      }
    >(`/api/orgs/${orgId}/invites`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  orgInvites(orgId: string) {
    return call<{
      statusCode: string;
      invites: Array<{
        id: string;
        email: string;
        role: string;
        code: string;
        cohort_id: string | null;
        expires_at: string | null;
        accepted_at: string | null;
        created_at: string;
      }>;
    }>(`/api/orgs/${orgId}/invites`);
  },

  revokeOrgInvite(orgId: string, inviteId: string) {
    return call<ApplinkResponse>(`/api/orgs/${orgId}/invites/${inviteId}`, {
      method: "DELETE",
    });
  },

  acceptOrgInvite(code: string) {
    return call<ApplinkResponse & { org?: { id: string; name: string; role: string } }>(
      "/api/orgs/invites/accept",
      { method: "POST", body: JSON.stringify({ code }) },
    );
  },

  cohortDetail(orgId: string, cohortId: string) {
    return call<{
      statusCode: string;
      cohort?: Record<string, unknown>;
      learners?: Array<{
        id: number;
        msisdn: string;
        email: string | null;
        display: string;
        shared_reports: number;
        last_report_at: string | null;
        last_readiness: number | null;
        mentor_views: number;
      }>;
      mentors?: Array<{ id: number; msisdn: string; email: string | null; display: string }>;
      stats?: { sharedReports: number; averageReadiness: number | null };
    }>(`/api/orgs/${orgId}/cohorts/${cohortId}/detail`);
  },

  orgBilling(orgId: string) {
    return call<{
      statusCode: string;
      statusDetail?: string;
      billing?: {
        plan: string;
        seats: number;
        used: number;
        billingEmail: string | null;
        renewalDate: string | null;
      };
    }>(`/api/orgs/${orgId}/billing`);
  },

  updateOrgBilling(
    orgId: string,
    input: { plan?: string; seats?: number; billingEmail?: string; renewalDate?: string },
  ) {
    return call<{
      statusCode: string;
      statusDetail?: string;
      billing?: {
        plan: string;
        seats: number;
        used: number;
        billingEmail: string | null;
        renewalDate: string | null;
      };
    }>(`/api/orgs/${orgId}/billing`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  shareReport(reportId: string, cohortId: string) {
    return call<ApplinkResponse & { share?: Record<string, unknown> }>(
      `/api/reports/${reportId}/share`,
      { method: "POST", body: JSON.stringify({ cohortId }) },
    );
  },

  revokeReportShare(reportId: string) {
    return call<ApplinkResponse>(`/api/reports/${reportId}/share`, { method: "DELETE" });
  },

  mentorReports() {
    return call<{
      statusCode: string;
      reports: Array<{
        id: string;
        user_id: number;
        readiness_score: number | null;
        created_at: string;
        cohort_id: string;
        cohort_name: string;
      }>;
    }>("/api/org/mentor/reports");
  },

  sendMentorFeedback(reportId: string, text: string, questionId?: string) {
    return call<ApplinkResponse>(`/api/org/mentor/reports/${reportId}/feedback`, {
      method: "POST",
      body: JSON.stringify({ text, questionId }),
    });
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
