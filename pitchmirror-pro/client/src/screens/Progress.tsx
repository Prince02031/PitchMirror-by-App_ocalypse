import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Copy,
  Gauge,
  MessageSquare,
  ShieldCheck,
  Timer,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { Card, Chip, Progress, SectionHead, Toast } from "../components/ui";
import { clamp, fmtClock, maskMsisdn, relTime } from "../lib/format";
import { api } from "../lib/api";
import { deleteVideo } from "../lib/recorder";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

function toLocalInput(ts: number): string {
  const date = new Date(ts - new Date().getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 16);
}

const DAY_MS = 86400000;

function localDayNumber(ts: number): number {
  const date = new Date(ts);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

function dayLabel(day: number): string {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, {
    weekday: "narrow",
    timeZone: "UTC",
  });
}

export function ProgressScreen() {
  const reports = useStore((s) => s.reports);
  const upsertReports = useStore((s) => s.upsertReports);
  const deleteReport = useStore((s) => s.deleteReport);
  const subscription = useStore((s) => s.subscription);
  const activateSubscription = useStore((s) => s.activateSubscription);
  const stopSubscription = useStore((s) => s.stopSubscription);
  const syncSubscription = useStore((s) => s.syncSubscription);
  const targetAt = useStore((s) => s.targetAt);
  const setTarget = useStore((s) => s.setTarget);
  const reminderOn = useStore((s) => s.reminderOn);
  const setReminder = useStore((s) => s.setReminder);
  const addSms = useStore((s) => s.addSms);
  const addWebhook = useStore((s) => s.addWebhook);
  const account = useStore((s) => s.account);

  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [mentorTips, setMentorTips] = useState<
    Array<{ id: string; sender: string; text: string; at: number }>
  >([]);
  const subscriptionActionRef = useRef(0);

  const latestStoredReport = useMemo(() => {
    const ordered = reports.slice().sort((a, b) => a.createdAt - b.createdAt);
    return ordered[ordered.length - 1];
  }, [reports]);
  const activeShareCode = latestStoredReport?.shareCode ?? "";
  const shareCode = (
    activeShareCode ||
    (latestStoredReport?.id ?? "pitch-demo").replace(/[^a-z0-9]/gi, "").slice(-12)
  ).toUpperCase();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncStartedAt = Date.now();
    void api.reports().then((response) => {
      if (response?.statusCode === "S1000") {
        upsertReports(response.reports as unknown as typeof reports);
      }
    });
    void api.subStatus().then((response) => {
      if (response?.statusCode === "S1000" && subscriptionActionRef.current < syncStartedAt) {
        const status = String(response.subscriptionStatus ?? "");
        syncSubscription(
          status === "REGISTERED" || status === "TRIAL",
          response.renewsAt ? new Date(String(response.renewsAt)).getTime() : null,
        );
      }
    });
    void api.mentorFeedback(activeShareCode || undefined).then((response) => {
      if (response?.statusCode === "S1000") {
        setMentorTips(
          response.feedback.map((entry) => ({
            id: `fb-${entry.id}`,
            sender: entry.sender_msisdn,
            text: entry.tip_text,
            at: new Date(entry.received_at.replace(" ", "T") + "Z").getTime(),
          })),
        );
      }
    });
  }, [activeShareCode, upsertReports, syncSubscription]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const sorted = useMemo(
    () => reports.slice().sort((a, b) => a.createdAt - b.createdAt),
    [reports],
  );
  const last = sorted[sorted.length - 1];
  const pacedRuns = sorted.filter((report) => report.metrics.wpm > 0);
  const avgWpm = pacedRuns.length
    ? Math.round(pacedRuns.reduce((sum, report) => sum + report.metrics.wpm, 0) / pacedRuns.length)
    : 0;
  const bestScore = sorted.reduce(
    (best, report) => Math.max(best, report.analysis.readinessScore),
    0,
  );
  const latestScore = last?.analysis.readinessScore ?? 0;
  const bestGap = Math.max(0, bestScore - latestScore);
  const paceNote =
    avgWpm === 0
      ? "No speech captured yet"
      : avgWpm < 135
        ? "Below target · aim for 135–155"
        : avgWpm <= 155
          ? "On target · clear pace"
          : avgWpm <= 168
            ? "Slightly fast · aim for 135–155"
            : "Too fast · slow down a little";

  const practice = useMemo(() => {
    const days = new Set(reports.map((report) => localDayNumber(report.createdAt)));
    const today = localDayNumber(Date.now());
    let cursor = days.has(today) ? today : days.has(today - 1) ? today - 1 : null;
    let current = 0;
    while (cursor !== null && days.has(cursor)) {
      current += 1;
      cursor -= 1;
    }

    let best = 0;
    let run = 0;
    let previous: number | null = null;
    for (const day of [...days].sort((a, b) => a - b)) {
      run = previous !== null && day === previous + 1 ? run + 1 : 1;
      best = Math.max(best, run);
      previous = day;
    }

    const week = Array.from({ length: 7 }, (_, index) => {
      const day = today - 6 + index;
      return { day, label: dayLabel(day), active: days.has(day), today: day === today };
    });

    return { current, best, practicedToday: days.has(today), week, hasRuns: days.size > 0 };
  }, [now, reports]);

  const remaining = Math.max(0, targetAt - now);
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const mins = Math.floor((remaining % 3600000) / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);

  const tips = mentorTips;

  const chartData = {
    labels: sorted.map((report) => new Date(report.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })),
    datasets: [
      {
        label: "Readiness",
        data: sorted.map((report) => report.analysis.readinessScore),
        borderColor: "#a33900",
        backgroundColor: "rgba(204,73,0,0.14)",
        fill: true,
        tension: 0.4,
        pointRadius: 5,
        pointBackgroundColor: "#a33900",
        pointBorderColor: "#faf9f7",
        pointBorderWidth: 2,
      },
      {
        label: "Defense cutoff",
        data: sorted.map(() => 70),
        borderColor: "#e2bfb2",
        borderDash: [6, 4],
        pointRadius: 0,
        fill: false,
        tension: 0,
      },
    ],
  };

  const startPass = () => {
    subscriptionActionRef.current = Date.now();
    activateSubscription();
    void api
      .subscribe(
        "BDT 15.00 per week, auto-renewing, charged to the Banglalink balance. Unlimited reports. STOP anytime.",
      )
      .then((response) => {
        if (response?.statusCode === "S1000") {
          const renewsAt = response.renewsAt
            ? new Date(String(response.renewsAt)).getTime()
            : Date.now() + 7 * 24 * 60 * 60 * 1000;
          syncSubscription(true, renewsAt);
        }
      });
    addSms({
      direction: "in",
      peer: "21213",
      text: "[PitchMirror] Weekly Prep Pass active at BDT 15.00/week. Unlimited mocks. Text STOP PM to 21213 to cancel.",
      status: "delivered",
    });
    addWebhook({
      path: "/api/applink/subscription/notify",
      channel: "subscription",
      status: "200 OK · S1000",
      simulated: true,
      payload: {
        timeStamp: new Date().toISOString(),
        version: "1.0",
        applicationId: "APP_XXXXXX",
        password: "***redacted***",
        subscriberId: account.msisdn ?? "tel:8801988****120",
        frequency: "weekly",
        status: "REGISTERED",
      },
    });
    setToast("Weekly Pass active — BDT 15 disclosed, STOP always available.");
  };

  const stopPass = () => {
    subscriptionActionRef.current = Date.now();
    stopSubscription();
    void api.unsubscribe().then((response) => {
      if (response?.statusCode === "S1000") syncSubscription(false, null);
    });
    addSms({
      direction: "in",
      peer: "21213",
      text: "[PitchMirror] Prep Pass cancelled. No further charges. You can re-subscribe anytime.",
      status: "delivered",
    });
    addWebhook({
      path: "/api/applink/subscription/notify",
      channel: "subscription",
      status: "200 OK · S1000",
      simulated: true,
      payload: {
        timeStamp: new Date().toISOString(),
        version: "1.0",
        applicationId: "APP_XXXXXX",
        password: "***redacted***",
        subscriberId: account.msisdn ?? "tel:8801988****120",
        frequency: "weekly",
        status: "UNREGISTERED",
      },
    });
    setToast("Opt-out recorded. Queued messages stopped.");
  };

  return (
    <div className="space-y-5">
      <SectionHead
        title="Progress over time"
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="eyebrow">Readiness trajectory</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-surface-2/70 p-3">
              <p className="text-[11px] text-muted">Best score</p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-serif text-[30px] font-extrabold leading-none text-ink">{bestScore || "-"}</span>
                <span className="text-[11px] font-semibold text-muted">/ 100</span>
              </div>
              <p className="mt-0.5 text-[10px] text-soft">
                {bestScore === 0
                  ? "No runs yet"
                  : latestScore === bestScore
                    ? "Latest run is your best"
                    : `${bestGap} point${bestGap === 1 ? "" : "s"} above latest`}
              </p>
            </div>

            <div className="rounded-lg bg-surface-2/70 p-3">
              <p className="text-[11px] text-muted">Average pace</p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-serif text-[30px] font-extrabold leading-none text-ink">{avgWpm || "-"}</span>
                <span className="text-[11px] font-semibold text-accent">words/min</span>
              </div>
              <p className="mt-0.5 text-[10px] text-soft">{paceNote}</p>
            </div>

            <div className="rounded-lg bg-surface-2/70 p-3">
              <p className="text-[11px] text-muted">Practice streak</p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span
                  className={`font-serif text-[30px] font-extrabold leading-none ${
                    practice.current > 0 ? "text-accent" : "text-ink"
                  }`}
                >
                  {practice.hasRuns ? practice.current : "—"}
                </span>
                <span className="text-[11px] font-semibold text-muted">
                  {practice.hasRuns ? (practice.current === 1 ? "day" : "days") : ""}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-soft">
                {!practice.hasRuns
                  ? "No practice yet"
                  : practice.current === 0
                    ? "Start a new streak today"
                    : practice.practicedToday
                      ? practice.best > practice.current
                        ? `Best: ${practice.best} days`
                        : "Your best streak"
                      : "Practice today to keep it"}
              </p>
              <div className="mt-2 flex items-center justify-between gap-1">
                {practice.week.map((day) => (
                  <div key={day.day} className="flex flex-col items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        day.active
                          ? "bg-accent"
                          : day.today
                            ? "bg-surface-4 ring-2 ring-accent/20"
                            : "bg-surface-4"
                      }`}
                    />
                    <span className="text-[8px] font-bold uppercase text-soft">{day.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 h-64 rounded-xl bg-white p-3 shadow-inner">
            <Line
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: false },
                  tooltip: { intersect: false, mode: "index" },
                },
                scales: {
                  y: {
                    min: 30,
                    max: 100,
                    grid: { color: "rgba(226,191,178,0.25)" },
                    ticks: { stepSize: 10, font: { size: 10 } },
                  },
                  x: { grid: { display: false }, ticks: { font: { size: 10 } } },
                },
              }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-soft">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-accent" /> Evaluated locally · MediaPipe + audio VAD
            </span>
          </div>
        </Card>

        <Card className="flex flex-col self-stretch lg:col-span-4">
          <div className="flex items-center justify-end">
            <Chip tone="good">
              <span className={reminderOn ? "h-1.5 w-1.5 animate-ping rounded-full bg-accent" : "h-1.5 w-1.5 rounded-full bg-soft"} />{" "}
              {reminderOn ? "active" : "paused"}
            </Chip>
          </div>
          <h2 className="mt-1 font-serif text-2xl text-ink">Real interview target</h2>
          <p className="mt-1 text-[12px] text-muted">
            One SMS reminder, 60 minutes before.
          </p>

          <div className="mt-3 flex flex-1 flex-col justify-center gap-3 rounded-xl bg-surface-2/70 p-3">
            <div>
              <label className="field-label" htmlFor="target">
                Date &amp; time
              </label>
              <input
                id="target"
                type="datetime-local"
                value={toLocalInput(targetAt)}
                onChange={(event) => {
                  const value = new Date(event.target.value).getTime();
                  if (!Number.isNaN(value)) setTarget(value);
                }}
                className="input metric mt-1 text-[13px]"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white p-2 shadow-sm">
              {[
                [days, "days"],
                [hours, "hrs"],
                [mins, "mins"],
                [secs, "secs"],
              ].map(([value, label]) => (
                <div key={String(label)} className="flex flex-col items-center">
                  <span className="metric text-xl font-semibold text-primary">
                    {String(value).padStart(2, "0")}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-soft">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-ink">1-hour pre-interview SMS</p>
              <p className="text-[11px] text-muted">
                To {maskMsisdn(account.msisdn)} · {reminderOn ? "active" : "paused"}
              </p>
            </div>
            <label className="relative mt-1 inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={reminderOn}
                onChange={(event) => setReminder(event.target.checked)}
                className="peer sr-only"
              />
              <span className="h-6 w-11 rounded-full bg-surface-4 transition peer-checked:bg-primary" />
              <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
            </label>
          </div>

          <button
            onClick={async () => {
              const latestWithSession = reports.find((report) => report.sessionId);
              if (!latestWithSession?.sessionId) {
                setToast("No server-backed session yet. Run a practice session first.");
                return;
              }
              const response = await api.scheduleSession(
                latestWithSession.sessionId,
                new Date(targetAt).toISOString(),
              );
              setToast(
                response?.statusCode === "S1000"
                  ? "Reminder scheduled on the server."
                  : "Could not schedule the reminder.",
              );
            }}
            className="btn-ghost mt-3 w-full py-2 text-[12px]"
          >
            <Bell size={14} /> Reschedule reminder
          </button>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Crowdsourced intelligence</p>
            <Chip>shortcode 21213</Chip>
          </div>
          <h2 className="mt-1 font-serif text-2xl text-ink">Mentor &amp; peer SMS tips</h2>
          <p className="mt-1 text-[12px] text-muted">
            Advisors text <span className="metric text-ink">PM FEEDBACK [CODE] [MESSAGE]</span>; tips
            appear in this card.
          </p>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-surface-2/70 p-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-soft">Your share code</p>
              <p className="metric text-lg font-semibold tracking-wider text-primary">{shareCode}</p>
            </div>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(shareCode);
                setToast("Share code copied.");
              }}
              className="btn-ghost px-3 py-1.5 text-[11px]"
            >
              <Copy size={13} /> Copy
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {tips.length === 0 ? (
              <p className="rounded-lg bg-surface-2/60 p-3 text-[12px] text-muted">
                No tips yet. Text PM FEEDBACK from a mentor handset.
              </p>
            ) : (
              tips.slice(0, 3).map((tip) => (
                <div key={tip.id} className="rounded-lg bg-surface-2/60 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                      <MessageSquare size={13} className="text-primary" /> {maskMsisdn(tip.sender)}
                    </span>
                    <Chip>{relTime(tip.at)}</Chip>
                  </div>
                  <p className="mt-1 text-[12px] italic leading-relaxed text-muted">{tip.text}</p>
                </div>
              ))
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] text-soft">
            <span>Synced from carrier inbound webhook · tips unverified</span>
            <button onClick={() => navigate("/simulator")} className="flex items-center gap-0.5 text-primary hover:underline">
              Manage <ChevronRight size={12} />
            </button>
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Direct carrier billing</p>
            <Chip tone={subscription.active ? "good" : "neutral"}>
              {subscription.active ? "active" : "not subscribed"}
            </Chip>
          </div>
          <h2 className="mt-1 font-serif text-2xl text-ink">Banglalink Prep Pass</h2>
          <p className="mt-1 text-[12px] text-muted">
            Direct-to-SIM charging. No debit card, no bKash manual pin, no hidden fees.
          </p>

          <div className="mt-3 rounded-xl bg-gradient-to-br from-surface-2 via-surface-3 to-surface-4 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className={subscription.active ? "h-2.5 w-2.5 rounded-full bg-accent" : "h-2.5 w-2.5 rounded-full bg-line"} />
                {subscription.active ? "Active Prep Pass" : "No active pass"}
              </span>
              <span className="metric text-xl font-semibold text-primary">BDT 15 <span className="text-[11px] font-normal text-muted">/ 7 days</span></span>
            </div>
            {subscription.active ? (
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded bg-white/80 p-2">
                  <p className="text-soft">Next renewal</p>
                  <p className="metric font-semibold text-ink">
                    {subscription.renewsAt ? new Date(subscription.renewsAt).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div className="rounded bg-white/80 p-2">
                  <p className="text-soft">Charged SIM</p>
                  <p className="metric font-semibold text-ink">{maskMsisdn(account.msisdn)}</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[12px] text-muted">
                Unlock every report and trendline for the price of a cup of tea per week.
              </p>
            )}
            <div className="mt-3 flex items-center gap-2">
              {subscription.active ? (
                <button onClick={stopPass} className="btn-danger flex-1 py-2 text-[12px]">
                  STOP subscription
                </button>
              ) : (
                <button onClick={startPass} className="btn-primary flex-1 py-2 text-[12px]">
                  Start BDT 15/week
                </button>
              )}
              <span className="metric rounded-full bg-white px-3 py-2 text-[10px] text-muted">
                STOP PM
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="rounded-lg bg-surface-2/60 p-3 text-[12px] text-muted">
              <p className="flex items-center gap-1.5 font-semibold text-ink">
                <Timer size={13} className="text-primary" /> Honest zero-lock-in
              </p>
              <p className="mt-1">
                SMS STOP or the dashboard button stops renewal. No retention survey, no penalty fee.
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] text-soft">
              <span>Compliant with BTRC VAS guidance</span>
              <span className="flex items-center gap-1">
                <Gauge size={12} /> BDT only
              </span>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Session history</p>
            <h2 className="mt-1 font-serif text-2xl text-ink">All runs</h2>
          </div>
          <Chip>
            <TrendingUp size={13} /> {sorted.length} evaluated
          </Chip>
        </div>
          <div className="mt-3 max-h-[360px] divide-y divide-line/20 overflow-y-auto pr-2">
          {reports.map((report) => (
            <div
              key={report.id}
              className="flex items-center gap-2 py-2.5 transition hover:bg-surface-2/50"
            >
              <button
                onClick={() => navigate(`/report/${report.id}`)}
                className="flex flex-1 flex-wrap items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={15} className={report.unlocked ? "text-accent" : "text-line"} />
                  <span className="text-[13px] font-semibold text-ink">
                    {new Date(report.createdAt).toLocaleDateString()}
                  </span>
                  <Chip>{report.mode}</Chip>
                </div>
                <div className="flex items-center gap-3">
                  <span className="metric text-[11px] text-muted">{report.metrics.wpm} WPM</span>
                  <span className="metric text-[11px] text-muted">{fmtClock(report.metrics.durationSec)}</span>
                  <span className="metric text-sm font-semibold text-primary">
                    {report.analysis.readinessScore}/100
                  </span>
                  <ChevronRight size={14} className="text-soft" />
                </div>
              </button>
              <button
                onClick={() => {
                  if (!window.confirm("Delete this session and its local video? This cannot be undone.")) {
                    return;
                  }
                  if (report.videoKey) void deleteVideo(report.videoKey);
                  void api.deleteReport(report.id);
                  deleteReport(report.id);
                  setToast("Session deleted.");
                }}
                className="shrink-0 rounded-full p-1.5 text-soft transition hover:bg-danger-soft hover:text-danger"
                aria-label={`Delete session from ${new Date(report.createdAt).toLocaleDateString()}`}
                title="Delete session"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3">
          <Progress value={clamp(last?.analysis.readinessScore ?? 0, 0, 100)} />
        </div>
      </Card>

      <Toast message={toast} />
    </div>
  );
}
