import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Account,
  Candidate,
  ChargeTx,
  Cohort,
  Mode,
  SessionReport,
  SmsEvent,
  Subscription,
  WebhookEvent,
} from "./types";
import { seedCandidates, seedCohorts, seedSms, seedWebhooks } from "./seed";
import { uid } from "./format";

interface State {
  account: Account;
  reports: SessionReport[];
  subscription: Subscription;
  sms: SmsEvent[];
  webhooks: WebhookEvent[];
  cohorts: Cohort[];
  candidates: Candidate[];
  charges: ChargeTx[];
  targetAt: number;
  reminderOn: boolean;
  online: boolean;
  simulatorEnabled: boolean | null;
  lastMode: Mode;
  draftPrompt: string;
  activeCohortId: string | null;

  bindStart: (msisdn: string, code: string) => void;
  verifyOtp: (code: string) => boolean;
  signOut: () => void;

  setMode: (mode: Mode) => void;
  setDraftPrompt: (prompt: string) => void;
  addReport: (report: SessionReport) => void;
  upsertReports: (reports: SessionReport[]) => void;
  deleteReport: (id: string) => void;
  unlockReport: (id: string) => void;

  activateSubscription: () => void;
  stopSubscription: () => void;
  syncSubscription: (active: boolean, renewsAt: number | null) => void;

  addSms: (event: Omit<SmsEvent, "id" | "at"> & { at?: number }) => void;
  addWebhook: (event: Omit<WebhookEvent, "id" | "at"> & { at?: number }) => void;

  addCohort: (cohort: Cohort) => void;
  inviteCohort: (id: string, count: number) => void;
  setActiveCohort: (id: string | null) => void;
  clearWebhooks: () => void;

  addCharge: (tx: ChargeTx) => void;
  updateCharge: (id: string, patch: Partial<ChargeTx>) => void;

  setTarget: (ts: number) => void;
  setReminder: (on: boolean) => void;
  setOnline: (online: boolean) => void;
  setSimulatorEnabled: (enabled: boolean | null) => void;
}

const emptyAccount: Account = {
  msisdn: null,
  verified: false,
  otpSentAt: null,
  otpCode: null,
  attempts: 0,
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      account: emptyAccount,
      reports: [],
      subscription: { active: false, since: null, renewsAt: null },
      sms: seedSms,
      webhooks: seedWebhooks,
      cohorts: seedCohorts,
      candidates: seedCandidates,
      charges: [],
      targetAt: Date.now() + 4 * 24 * 60 * 60 * 1000 + 18 * 60 * 60 * 1000,
      reminderOn: true,
      online: false,
      simulatorEnabled: null,
      lastMode: "job",
      draftPrompt: "",
      activeCohortId: "cohort-demo",

      bindStart: (msisdn, code) =>
        set({
          account: {
            msisdn,
            verified: false,
            otpSentAt: Date.now(),
            otpCode: code,
            attempts: 0,
          },
        }),

      verifyOtp: (code) => {
        const { account } = get();
        if (!account.otpSentAt || !account.otpCode) return false;
        if (Date.now() - account.otpSentAt > 5 * 60 * 1000) return false;
        if (account.attempts >= 5) return false;
        if (code.trim() !== account.otpCode) {
          set({ account: { ...account, attempts: account.attempts + 1 } });
          return false;
        }
        set({ account: { ...account, verified: true, attempts: 0 } });
        return true;
      },

      signOut: () => set({ account: emptyAccount }),

      setMode: (mode) => set({ lastMode: mode }),
      setDraftPrompt: (prompt) => set({ draftPrompt: prompt }),

      addReport: (report) => set((s) => ({ reports: [report, ...s.reports.filter((r) => r.id !== report.id)] })),

      upsertReports: (incoming) =>
        set((s) => {
          const merged = new Map(s.reports.map((report) => [report.id, report]));
          for (const remote of incoming) {
            const local = merged.get(remote.id);
            const localRewrite = local?.analysis?.sayThisInstead?.trim();
            const remoteRewrite = remote.analysis?.sayThisInstead?.trim();
            const analysis =
              localRewrite && !remoteRewrite && remote.analysis
                ? { ...remote.analysis, sayThisInstead: localRewrite }
                : remote.analysis;
            merged.set(remote.id, {
              ...local,
              ...remote,
              ...(analysis ? { analysis } : {}),
              videoKey: local?.videoKey ?? remote.videoKey,
            });
          }
          return {
            reports: Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt),
          };
        }),

      deleteReport: (id) =>
        set((s) => ({ reports: s.reports.filter((report) => report.id !== id) })),

      unlockReport: (id) =>
        set((s) => ({
          reports: s.reports.map((r) => (r.id === id ? { ...r, unlocked: true } : r)),
        })),

      activateSubscription: () =>
        set({
          subscription: {
            active: true,
            since: Date.now(),
            renewsAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
          },
        }),
      stopSubscription: () =>
        set((s) => ({
          subscription: { ...s.subscription, active: false, renewsAt: null },
        })),
      syncSubscription: (active, renewsAt) =>
        set((s) => ({
          subscription: {
            active,
            since: active ? s.subscription.since ?? Date.now() : null,
            renewsAt,
          },
        })),

      addSms: (event) =>
        set((s) => ({
          sms: [{ ...event, id: uid("sms-"), at: event.at ?? Date.now() }, ...s.sms],
        })),

      addWebhook: (event) =>
        set((s) => ({
          webhooks: [
            { ...event, id: uid("wh-"), at: event.at ?? Date.now() },
            ...s.webhooks.slice(0, 60),
          ],
        })),

      addCohort: (cohort) => set((s) => ({ cohorts: [cohort, ...s.cohorts] })),
      inviteCohort: (id, count) =>
        set((s) => ({
          cohorts: s.cohorts.map((c) =>
            c.id === id ? { ...c, invited: c.invited + count } : c,
          ),
        })),
      setActiveCohort: (id) => set({ activeCohortId: id }),
      clearWebhooks: () => set({ webhooks: [] }),

      addCharge: (tx) => set((s) => ({ charges: [tx, ...s.charges] })),
      updateCharge: (id, patch) =>
        set((s) => ({
          charges: s.charges.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),

      setTarget: (ts) => set({ targetAt: ts }),
      setReminder: (on) => set({ reminderOn: on }),
      setOnline: (online) => set({ online }),
      setSimulatorEnabled: (simulatorEnabled) => set({ simulatorEnabled }),
    }),
    {
      name: "pitchmirror-state-v1",
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<State>;
        return {
          ...current,
          ...saved,
          simulatorEnabled: null,
          reports: (saved.reports ?? current.reports).filter((report) => String(report.mode) !== "thesis"),
          cohorts: (saved.cohorts ?? current.cohorts).filter((cohort) => String(cohort.track) !== "thesis"),
          candidates: (saved.candidates ?? current.candidates).filter(
            (candidate) => String(candidate.track) !== "thesis",
          ),
          lastMode: String(saved.lastMode) === "thesis" ? "job" : saved.lastMode ?? current.lastMode,
        };
      },
      partialize: (state) => {
        const { online, simulatorEnabled, ...rest } = state;
        void online;
        void simulatorEnabled;
        return rest;
      },
    },
  ),
);
