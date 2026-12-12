import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  RotateCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Unlock,
  X,
} from "lucide-react";
import { Card, Chip, Modal, Progress, Stat, Toast } from "../components/ui";
import {
  MODE_META,
  bdt,
  clamp,
  cn,
  fmtClock,
  fmtDuration,
  generateCorrelator,
  generateOtp,
  normaliseMsisdn,
  poisha,
  uid,
} from "../lib/format";
import { api } from "../lib/api";
import { buildCheatSheetPreview } from "../lib/cheatSheet";
import { banglaLabel } from "../lib/fillers";
import { getVideoBlob, getVideoUrl } from "../lib/recorder";
import { navigate, reportIdFromPath, useRoute } from "../lib/router";
import { useStore } from "../lib/store";
import type { PinType, SessionReport } from "../lib/types";
import { GOOD_COLOR, GOOD_SOFT, PIN_META } from "../lib/pins";

type UnlockStage = "closed" | "choose" | "bind" | "caas-otp" | "caas-done" | "sub";

function scoreTone(score: number): "good" | "primary" | "bad" {
  if (score >= 75) return "good";
  if (score >= 55) return "primary";
  return "bad";
}

function tipDate(value: string): string {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

export function ReportScreen() {
  const path = useRoute();
  const routeId = reportIdFromPath(path);
  const reports = useStore((s) => s.reports);
  const upsertReports = useStore((s) => s.upsertReports);
  const subscription = useStore((s) => s.subscription);
  const unlockReport = useStore((s) => s.unlockReport);
  const addCharge = useStore((s) => s.addCharge);
  const updateCharge = useStore((s) => s.updateCharge);
  const addWebhook = useStore((s) => s.addWebhook);
  const addSms = useStore((s) => s.addSms);
  const activateSubscription = useStore((s) => s.activateSubscription);
  const account = useStore((s) => s.account);
  const bindStart = useStore((s) => s.bindStart);
  const verifyOtp = useStore((s) => s.verifyOtp);
  const setDraftPrompt = useStore((s) => s.setDraftPrompt);
  const setMode = useStore((s) => s.setMode);

  const report: SessionReport | undefined = useMemo(() => {
    if (!routeId) return undefined;
    return reports.find((r) => r.id === routeId);
  }, [reports, routeId]);

  const [remoteChecked, setRemoteChecked] = useState(false);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [loopPin, setLoopPin] = useState<number | null>(null);
  const [pinFilter, setPinFilter] = useState<PinType | "all">("all");
  const [stage, setStage] = useState<UnlockStage>("closed");
  const [consent, setConsent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [charge, setCharge] = useState<{
    txId: string;
    reportId: string;
    correlator: string;
    demoOtp: string | null;
    fromServer: boolean;
    amount: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [bindMsisdn, setBindMsisdn] = useState("");
  const [bindOtp, setBindOtp] = useState("");
  const [bindCode, setBindCode] = useState<string | null>(null);
  const [bindSent, setBindSent] = useState(false);
  const [bindAlreadyReg, setBindAlreadyReg] = useState(false);
  const [bindError, setBindError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"caas" | "sub" | null>(null);
  const [mentorNote, setMentorNote] = useState("");
  const [mentorSending, setMentorSending] = useState(false);
  const [mentorSaved, setMentorSaved] = useState(false);
  const [learnerOrgId, setLearnerOrgId] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareActive, setShareActive] = useState(false);
  const [rewriteLoading, setRewriteLoading] = useState(false);
  const [mentorTips, setMentorTips] = useState<
    Array<{ id: number; tip_text: string; sender_msisdn: string; received_at: string }>
  >([]);
  const mentorMode = useMemo(
    () => new URLSearchParams(window.location.search).get("mentor") === "1",
    [],
  );
  const videoRef = useRef<HTMLVideoElement>(null);

  const unlocked = Boolean(report && (report.unlocked || subscription.active));

  useEffect(() => {
    let cancelled = false;
    setVideoDuration(0);
    setTime(0);
    setPlaying(false);
    setLoopPin(null);
    if (report?.videoUrl) {
      setVideoUrl(report.videoUrl);
      return;
    }
    if (!report?.videoKey) {
      setVideoUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    void getVideoUrl(report.videoKey).then((url) => {
      objectUrl = url;
      if (!cancelled) setVideoUrl(url);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [report?.videoKey, report?.videoUrl]);

  useEffect(() => {
    void api.reports().then((response) => {
      if (response?.statusCode === "S1000") {
        upsertReports(response.reports as unknown as SessionReport[]);
      }
    });
  }, [upsertReports]);

  useEffect(() => {
    if (!routeId) {
      setRemoteChecked(true);
      return;
    }
    const local = reports.some((item) => item.id === routeId);
    if (local) {
      setRemoteChecked(true);
      return;
    }
    let cancelled = false;
    void api.report(routeId).then((response) => {
      if (cancelled) return;
      if (response?.statusCode === "S1000" && response.report) {
        upsertReports([response.report as unknown as SessionReport]);
      }
      setRemoteChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [routeId, reports, upsertReports]);

  useEffect(() => {
    if (!report) return;
    if (!report.sessionId && !report.shareCode) return;
    void api.report(report.id).then((response) => {
      if (response?.statusCode === "S1000" && response.report?.unlocked) {
        upsertReports([response.report as unknown as SessionReport]);
        if (!report.unlocked) unlockReport(report.id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id, report?.sessionId, report?.shareCode, unlockReport, upsertReports]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!report) {
    if (routeId && !remoteChecked) {
      return (
        <Card className="py-16 text-center">
          <h2 className="font-serif text-3xl text-ink">Loading report…</h2>
          <p className="mt-2 text-sm text-muted">Fetching it from the server ledger.</p>
        </Card>
      );
    }
    return (
      <Card className="py-16 text-center">
        <h2 className="font-serif text-3xl text-ink">Report not found</h2>
        <button
          onClick={() => navigate("/report/all")}
          className="btn-primary mt-5 px-5 py-2.5 text-sm"
        >
          Back to reports <ArrowRight size={15} />
        </button>
      </Card>
    );
  }

  const { analysis, metrics } = report;
  const meta = MODE_META[report.mode];
  const highestPinSec = analysis.timelinePins.reduce((max, p) => Math.max(max, p.sec), 0);
  const replayDuration = Math.max(
    1,
    videoDuration || 0,
    metrics.recordingDurationSec ?? 0,
    metrics.durationSec || 0,
    highestPinSec,
    time,
  );
  const pinCounts = analysis.timelinePins.reduce<Record<string, number>>((acc, pin) => {
    acc[pin.type] = (acc[pin.type] ?? 0) + 1;
    return acc;
  }, {});
  const presentTypes = (Object.keys(PIN_META) as PinType[]).filter(
    (type) => (pinCounts[type] ?? 0) > 0,
  );
  const visiblePins = analysis.timelinePins.filter(
    (item) => pinFilter === "all" || item.type === pinFilter,
  );
  const activePins = visiblePins
    .filter((p) => time >= p.sec - 0.4 && time <= p.sec + 3.2)
    .sort((a, b) => Math.abs(time - a.sec) - Math.abs(time - b.sec));

  const syncVideoDuration = (video: HTMLVideoElement) => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setVideoDuration((prev) => (Math.abs(prev - video.duration) > 0.1 ? video.duration : prev));
    }
  };

  const pin = (sec: number) => {
    const video = videoRef.current;
    if (!video) {
      setToast("No local recording for this run — pins need the in-browser video.");
      return;
    }
    video.currentTime = clamp(sec, 0, replayDuration);
    void video.play();
    setPlaying(true);
  };

  const seek = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const cap =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : replayDuration;
    video.currentTime = clamp(video.currentTime + delta, 0, cap);
  };

  const ensureServerReport = async (): Promise<string> => {
    if (report.sessionId || report.shareCode) return report.id;
    const synced = await api.analyze({
      reportId: report.id,
      mode: report.mode,
      prompt: report.prompt,
      metrics: report.metrics,
      pins: report.analysis.timelinePins,
      analysis: report.analysis,
    });
    if (synced?.statusCode === "S1000" && synced.report) {
      const serverReport = {
        ...(synced.report as unknown as SessionReport),
        videoKey: report.videoKey,
      };
      upsertReports([serverReport]);
      if (serverReport.id !== report.id) navigate(`/report/${serverReport.id}`);
      return serverReport.id;
    }
    return report.id;
  };

  const startCaas = async () => {
    const fallbackTx = uid("trx-");
    const fallbackCorrelator = generateCorrelator();
    const fallbackOtp = generateOtp();
    const targetReportId = await ensureServerReport();
    const server = await api.startCharge(targetReportId, 5);

    if (server?.alreadyUnlocked) {
      const fresh = await api.report(targetReportId);
      if (fresh?.statusCode === "S1000" && fresh.report) {
        upsertReports([fresh.report as unknown as SessionReport]);
      }
      unlockReport(targetReportId);
      setToast("This report is already unlocked.");
      return;
    }

    const fromServer = server?.statusCode === "P1003";
    const txId = String(fromServer ? server.externalTrxId : fallbackTx);
    const correlator = String(fromServer ? server.requestCorrelator : fallbackCorrelator);
    const demoOtp = fromServer
      ? typeof server.demoOtp === "string"
        ? server.demoOtp
        : null
      : fallbackOtp;

    setCharge({ txId, reportId: targetReportId, correlator, demoOtp, fromServer, amount: 5 });
    setOtp("");
    setOtpError(null);
    addCharge({
      id: txId,
      reportId: targetReportId,
      amountPoisha: poisha(5),
      status: "PENDING",
      correlator: null,
      createdAt: Date.now(),
    });
    updateCharge(txId, { status: "OTP_SENT", correlator });
    addWebhook({
      path: "/api/billing/caas/initiate → P1003",
      channel: "caas",
      status: "P1003 · OTP SENT",
      simulated: !fromServer,
      payload: {
        statusCode: "P1003",
        statusDetail: "Request successfully proceed. OTP will send to user.",
        externalTrxId: txId,
        requestCorrelator: correlator,
        internalTrxId: `911${Date.now().toString().slice(-10)}`,
      },
    });
    setStage("caas-otp");
    setToast(
      fromServer
        ? "Server returned P1003 — OTP dispatched, nothing charged yet."
        : "Local sandbox charge started. OTP shown below.",
    );
  };

  const confirmCaas = async () => {
    if (!charge) return;
    if (!charge.fromServer && charge.demoOtp && otp.trim() !== charge.demoOtp) {
      setOtpError("Wrong OTP. Re-prompt against the same correlator — do not restart the charge.");
      return;
    }
    const server = await api.verifyCharge(charge.txId, otp.trim());
    const ok = charge.fromServer
      ? server?.statusCode === "S1000"
      : server?.statusCode === "S1000" || otp.trim() === charge.demoOtp;
    if (!ok) {
      setOtpError(String(server?.statusDetail ?? "Wrong OTP. Re-prompt against the same correlator — do not restart the charge."));
      return;
    }
    updateCharge(charge.txId, { status: "VERIFIED" });

    // In live mode, chargingNotification settles asynchronously — poll until settled.
    if (charge.fromServer && server?.settled === false) {
      setToast("OTP verified — waiting for Banglalink charging notification to settle…");
      let settledReport: SessionReport | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise((r) => setTimeout(r, 1500));
        const polled = await api.report(charge.reportId);
        if (polled?.statusCode === "S1000" && polled.report?.unlocked) {
          settledReport = polled.report as unknown as SessionReport;
          break;
        }
      }
      if (!settledReport) {
        setStage("closed");
        setToast("OTP verified. Waiting on carrier notification — refresh shortly to unlock.");
        return;
      }
      updateCharge(charge.txId, { status: "SETTLED" });
      upsertReports([settledReport]);
      unlockReport(charge.reportId);
      setStage("caas-done");
      setToast("S1000 charging notification settled the ledger. Report unlocked.");
      return;
    }

    const internalTrxId = `911${Date.now().toString().slice(-10)}`;
    addWebhook({
      path: "/api/applink/caas/charging-notification",
      channel: "caas",
      status: "200 OK · S1000",
      simulated: !charge.fromServer,
      payload: {
        timeStamp: new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) + " " + new Date().toTimeString().slice(0, 5),
        TotalAmount: "5.00",
        externalTrxId: charge.txId,
        balanceDue: "0",
        statusDetail: "Request was Successfully processed, Due amount fully paid.",
        currency: "BDT",
        version: "1.0",
        internalTrxId,
        paidAmount: "5.00",
        referenceId: charge.correlator,
        statusCode: "S1000",
      },
    });
    updateCharge(charge.txId, { status: "SETTLED" });
    addSms({
      direction: "in",
      peer: "21213",
      text: `[Banglalink CaaS] Charged ${bdt(5)} for PitchMirror evaluation. Balance updated. Reply STOP to opt out of weekly passes.`,
      status: "delivered",
    });
    const fresh = await api.report(charge.reportId);
    if (fresh?.statusCode === "S1000" && fresh.report) {
      upsertReports([fresh.report as unknown as SessionReport]);
    }
    unlockReport(charge.reportId);
    setStage("caas-done");
    setToast("S1000 charging notification settled the ledger. Report unlocked.");
  };

  const beginBind = (action: "caas" | "sub") => {
    setPendingAction(action);
    setBindError(null);
    setBindOtp("");
    setBindCode(null);
    setBindSent(false);
    setBindAlreadyReg(false);
    setStage("bind");
  };

  const sendBindOtp = async () => {
    const tel = normaliseMsisdn(bindMsisdn);
    if (!tel) {
      setBindError("Enter a valid Banglalink number: 019/014 XXXXXXXX.");
      return;
    }
    const response = await api.requestOtp(tel);
    if (response && response.statusCode !== "S1000") {
      setBindError(String(response.statusDetail ?? "OTP request failed."));
      return;
    }
    if (!response) {
      // Offline / local sandbox fallback
      const code = generateOtp();
      bindStart(tel, code);
      setBindCode(code);
      setBindSent(true);
      setBindAlreadyReg(false);
      setBindError(null);
      setToast("Local sandbox OTP generated below.");
      return;
    }
    const demo = typeof response.demoOtp === "string" ? response.demoOtp : null;
    const alreadyReg = response.alreadyRegistered === true;
    bindStart(tel, demo ?? "LIVE-SMS");
    setBindCode(demo);
    setBindSent(true);
    setBindAlreadyReg(alreadyReg);
    setBindError(null);
    setToast(
      demo
        ? "Demo OTP shown below."
        : alreadyReg
          ? "Already registered — sign-in code sent via Banglalink SMS."
          : "Verification PIN sent by Banglalink SMS.",
    );
  };

  const confirmBind = async () => {
    const tel = normaliseMsisdn(bindMsisdn);
    if (!tel) {
      setBindError("Enter a valid Banglalink number.");
      return;
    }
    const trimmedOtp = bindOtp.trim();
    const response = await api.verifyOtp(tel, trimmedOtp);
    if (response) {
      if (response.statusCode !== "S1000") {
        setBindError(String(response.statusDetail ?? "Wrong code, expired, or too many attempts."));
        return;
      }
      verifyOtp(bindCode ?? trimmedOtp);
      const subStatus = String(response.subscriptionStatus ?? "").toUpperCase();
      if (subStatus.startsWith("REGISTERED") || subStatus.startsWith("TRIAL")) {
        activateSubscription();
        const syncedId = await ensureServerReport();
        unlockReport(syncedId);
        setStage("closed");
        setToast("Already registered on Banglalink — signed in and unlocked!");
        return;
      }
    } else if (!verifyOtp(trimmedOtp)) {
      setBindError("Wrong code, expired, or too many attempts.");
      return;
    }
    if (pendingAction === "sub") {
      setStage("sub");
    } else {
      setStage("choose");
      void startCaas();
    }
  };

  const startSubscription = async () => {
    if (!consent) return;
    if (!account.verified) {
      beginBind("sub");
      return;
    }
    await api.subscribe(
      "BDT 15.00 per week, auto-renewing, charged to the Banglalink balance. Unlimited practice reports. STOP anytime.",
    );
    activateSubscription();
    addSms({
      direction: "in",
      peer: "21213",
      text: `[PitchMirror] Weekly Prep Pass active at ${bdt(15)}/week. Unlimited mocks for 7 days. Text STOP PM to 21213 to cancel.`,
      status: "delivered",
    });
    addWebhook({
      path: "/api/applink/subscription/notify",
      channel: "subscription",
      status: "200 OK · S1000",
      simulated: true,
      payload: {
        timeStamp: new Date().toISOString().slice(0, 10).replace(/-/g, "") + "1200",
        version: "1.0",
        applicationId: "APP_XXXXXX",
        password: "***redacted***",
        subscriberId: account.msisdn ?? "tel:8801988****120",
        frequency: "weekly",
        status: "REGISTERED",
      },
    });
    const targetReportId = await ensureServerReport();
    const fresh = await api.report(targetReportId);
    if (fresh?.statusCode === "S1000" && fresh.report) {
      upsertReports([fresh.report as unknown as SessionReport]);
    }
    unlockReport(targetReportId);
    setStage("closed");
    setToast("Weekly Pass active. Unlimited reports unlocked.");
  };

  const cheatSheetPreview = buildCheatSheetPreview(
    analysis,
    metrics,
    report.mode,
    report.unlocked,
  );

  const resendSms = async () => {
    const targetReportId = await ensureServerReport();
    const response = await api.cheatSheet(targetReportId);
    if (response?.statusCode === "E1313") {
      setToast("Verify your Banglalink SIM first to send a live SMS.");
      beginBind("sub");
      return;
    }
    const delivered = response?.statusCode === "S1000";
    const sent =
      typeof response?.message === "string" && response.message.trim()
        ? response.message
        : cheatSheetPreview;
    addSms({
      direction: "in",
      peer: "21213",
      text: sent,
      status: delivered ? "delivered" : "sent",
    });
    setToast(
      delivered
        ? "Pocket cheat-sheet sent through /sms/send."
        : response?.statusDetail
          ? `${String(response.statusDetail)} (${String(response.statusCode ?? "ERR")})`
          : "SMS endpoint unavailable — local preview only.",
    );
  };

  useEffect(() => {
    void api.myOrgs().then((response) => {
      const membership = response?.memberships?.find((item) => item.role === "org_learner");
      setLearnerOrgId(membership?.org_id ?? null);
    });
  }, []);

  useEffect(() => {
    if (!routeId) return;
    let cancelled = false;
    const request = mentorMode
      ? api.mentorFeedbackForReport(routeId)
      : api.mentorFeedback();
    void request.then((response) => {
      if (cancelled || !response?.feedback) return;
      setMentorTips(
        response.feedback
          .filter((tip) => tip.report_id === routeId)
          .map((tip) => ({
            id: tip.id,
            tip_text: tip.tip_text,
            sender_msisdn: tip.sender_msisdn,
            received_at: tip.received_at,
          })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [routeId, mentorMode]);

  useEffect(() => {
    setShareActive(Boolean(report?.sharedCohortId));
  }, [report?.id, report?.sharedCohortId]);

  // Older reports and runs where the AI rewrite failed still get a cleaned rewrite.
  useEffect(() => {
    if (!report || !unlocked) return;
    if (report.analysis.sayThisInstead?.trim()) return;
    const words = report.analysis.transcript.trim().split(/\s+/).filter(Boolean).length;
    if (words < 8) return;
    let cancelled = false;
    setRewriteLoading(true);
    void api
      .polishTranscript({
        transcript: report.analysis.transcript,
        mode: report.mode,
        prompt: report.prompt,
      })
      .then((response) => {
        if (cancelled) return;
        if (response?.statusCode === "S1000" && response.polished?.trim()) {
          upsertReports([
            {
              ...report,
              analysis: {
                ...report.analysis,
                sayThisInstead: response.polished.trim(),
              },
            },
          ]);
        }
      })
      .finally(() => {
        if (!cancelled) setRewriteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    report?.id,
    report?.analysis.transcript,
    report?.analysis.sayThisInstead,
    report?.mode,
    report?.prompt,
    unlocked,
    upsertReports,
  ]);

  const shareWithMentor = async () => {
    if (!report || !learnerOrgId) return;
    setShareBusy(true);
    const shared = await api.shareReport(report.id, "");
    if (shared?.statusCode !== "S1000") {
      setShareBusy(false);
      setToast(shared?.statusDetail ?? "Could not share report.");
      return;
    }
    if (report.videoKey) {
      const blob = await getVideoBlob(report.videoKey);
      if (blob) {
        const uploaded = await api.uploadReportVideo(
          report.id,
          blob,
          report.metrics.recordingDurationSec ?? report.metrics.durationSec,
        );
        if (uploaded?.statusCode !== "S1000") {
          setToast("Report shared. Video upload failed.");
        }
      }
    }
    setShareBusy(false);
    setShareActive(true);
    setToast("Report shared with your mentor.");
  };

  const revokeShare = async () => {
    if (!report) return;
    setShareBusy(true);
    const response = await api.revokeReportShare(report.id);
    setShareBusy(false);
    if (response?.statusCode === "S1000") {
      setShareActive(false);
      setToast("Sharing stopped. Mentor access removed.");
    } else {
      setToast(response?.statusDetail ?? "Could not stop sharing.");
    }
  };

  const sendMentorNote = async () => {
    if (!report || !mentorNote.trim()) return;
    const text = mentorNote.trim();
    setMentorSending(true);
    const response = await api.sendMentorFeedback(report.id, text);
    setMentorSending(false);
    if (response?.statusCode === "S1000") {
      setMentorTips((current) => [
        {
          id: Date.now(),
          tip_text: text,
          sender_msisdn: "",
          received_at: new Date().toISOString(),
        },
        ...current,
      ]);
      setMentorNote("");
      setMentorSaved(true);
      setToast("Mentor feedback saved.");
    } else {
      setToast(response?.statusDetail ?? "Could not save mentor feedback.");
    }
  };

  const dial = 2 * Math.PI * 50;
  const subScores = [
    ...(metrics.visionAvailable !== false
      ? [{ label: "Gaze poise", value: metrics.eyeContact }]
      : []),
    { label: "Pacing & clarity", value: clamp(Math.round(100 - Math.abs(metrics.wpm - 152)), 20, 100) },
    { label: "Content depth", value: clamp(Math.round((analysis.starScore.action + analysis.starScore.result) * 6), 30, 100) },
    { label: "Filler control", value: clamp(Math.round(100 - metrics.fillers * 11), 15, 100) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setMode(report.mode);
              setDraftPrompt(report.prompt);
              navigate("/practice");
            }}
            className="btn-primary px-4 py-2 text-[13px]"
          >
            <RefreshCw size={15} /> Retake module
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-[26px] text-ink">Readiness score</h2>
              <Chip tone={scoreTone(analysis.readinessScore) === "good" ? "good" : "primary"}>
                {analysis.readinessScore >= 75
                  ? "Strong contender"
                  : analysis.readinessScore >= 55
                    ? "Contender"
                    : "Needs polish"}
              </Chip>
            </div>
            <Star className="text-line" size={26} />
          </div>

          <div className="my-4 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative grid h-36 w-36 shrink-0 place-items-center">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle cx="60" cy="60" r="50" fill="none" stroke="#efeeec" strokeWidth="9" />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#a33900"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={dial}
                  strokeDashoffset={dial * (1 - analysis.readinessScore / 100)}
                />
              </svg>
              <div className="absolute text-center">
                <div className="font-serif text-[44px] font-extrabold leading-none text-ink">{analysis.readinessScore}</div>
                <div className="metric text-[11px] text-soft">/ 100</div>
              </div>
            </div>
            <div className="grid w-full grid-cols-2 gap-2">
              {subScores.map((score) => (
                <div key={score.label} className="rounded-lg bg-surface-2/70 p-2.5">
                  <p className="text-[11px] text-muted">{score.label}</p>
                  <p className="metric mt-0.5 text-lg font-semibold text-ink">{score.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-surface-2/60 p-3 text-[13px] leading-relaxed text-ink">
            <span className="font-semibold text-accent">Diagnostic note:</span> {analysis.headlineStat}.
            {metrics.visionAvailable === false
              ? " Camera was off. Gaze and posture were not scored."
              : ` Eye contact averaged ${metrics.eyeContact}% and posture ${metrics.posture}%, measured entirely on-device.`}
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-[26px] text-ink">Delivery metrics</h2>
            <Sparkles className="text-line" size={24} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Stat label="Pacing" value={`${metrics.wpm}`} foot="WPM" tone="primary" />
            <Stat label="Fillers" value={`${metrics.fillers}`} foot="estimated" tone={metrics.fillers > 4 ? "bad" : "good"} />
            <Stat label="Length" value={fmtDuration(metrics.durationSec)} foot={`target ${fmtClock(meta.target)}`} />
          </div>

          {analysis.fillerBreakdown && analysis.fillerBreakdown.terms.length > 0 ? (
            <div className="mt-3 rounded-xl bg-surface-2/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-ink">Filler split</p>
                <Chip tone={analysis.fillerBreakdown.banglish > 0 ? "primary" : "neutral"}>
                  {analysis.fillerBreakdown.banglish} Banglish
                </Chip>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-soft">English</p>
                  <p className="metric text-lg font-semibold text-ink">{analysis.fillerBreakdown.english}</p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-soft">Banglish</p>
                  <p className="metric text-lg font-semibold text-primary">{analysis.fillerBreakdown.banglish}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analysis.fillerBreakdown.terms.slice(0, 6).map((entry) => (
                  <span
                    key={`${entry.category}-${entry.term}`}
                    className="rounded-full bg-white px-2 py-1 text-[10px] text-muted"
                  >
                    {entry.term}
                    {banglaLabel(entry.term) ? ` · ${banglaLabel(entry.term)}` : ""} ×{entry.count}
                  </span>
                ))}
              </div>
              {analysis.fillerBreakdown.banglish > 0 ? (
                <p className="mt-2 text-[10px] leading-relaxed text-soft">
                  Code-switching is scored under delivery, not grammar. Replace these with a short pause
                  or an English connector.
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>

      {analysis.rubricScores?.length ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-12">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Rubric breakdown</p>
                <h3 className="mt-1 font-serif text-xl text-ink">How this arena scored</h3>
              </div>
              <Chip tone={analysis.confidence === "measured" ? "good" : "neutral"}>
                {analysis.confidence === "measured" ? "measured" : "estimated"}
              </Chip>
            </div>
            <div className="mt-3 space-y-2.5">
              {analysis.rubricScores.map((dimension) => (
                <div key={dimension.id}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-ink">
                      {dimension.label} <span className="text-soft">· {dimension.weight}%</span>
                    </span>
                    <span className="metric font-semibold text-ink">{dimension.score}</span>
                  </div>
                  <div className="mt-1">
                    <Progress
                      value={dimension.score}
                      tone={dimension.score >= 70 ? "good" : dimension.score >= 50 ? "primary" : "bad"}
                    />
                  </div>
                  <p className="mt-0.5 text-[10px] text-soft">{dimension.note}</p>
                </div>
              ))}
            </div>
            {report.mode === "job" ? (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {(["situation", "task", "action", "result"] as const).map((beat) => (
                  <div key={beat} className="rounded-lg bg-surface-2/70 p-2 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-soft">{beat}</p>
                    <p className="metric text-sm font-semibold text-ink">{analysis.starScore[beat]}/9</p>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {report.mode === "job" && analysis.stageResults?.length ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow">Per-question STAR</p>
                <h3 className="mt-1 font-serif text-xl text-ink">Answer by answer</h3>
              </div>
              <Chip tone={analysis.starEvaluatedBy === "ai" ? "good" : "neutral"}>
                {analysis.starEvaluatedBy === "ai" ? "AI scored" : "keyword estimate"}
              </Chip>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {analysis.stageResults.map((stage) => (
                <div key={stage.stageId} className="rounded-xl border border-line/40 bg-surface-2/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-bold leading-snug text-ink">{stage.title}</p>
                    <span className="metric shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-ink">
                      {stage.score}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted">{stage.prompt}</p>
                  {stage.star ? (
                    <>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {(["situation", "task", "action", "result"] as const).map((beat) => (
                          <div
                            key={beat}
                            title={stage.star?.[beat].evidence || undefined}
                            className="flex items-center justify-between rounded-lg bg-white px-2 py-1.5"
                          >
                            <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-soft">
                              {stage.star?.[beat].present ? (
                                <Check size={10} className="text-accent" />
                              ) : (
                                <X size={10} className="text-danger" />
                              )}
                              {beat.slice(0, 1)}
                            </span>
                            <span className="metric text-[10px] font-semibold text-ink">
                              {stage.star?.[beat].score}/9
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[10px] leading-relaxed text-muted">
                        {stage.star.starComplete
                          ? "All four beats present."
                          : `Missing: ${stage.star.missing.join(", ")}.`}
                      </p>
                      {stage.star.rewrite ? (
                        <p className="mt-1.5 rounded-lg bg-white/70 p-2 text-[10px] italic leading-relaxed text-muted">
                          {stage.star.rewrite}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-2 text-[10px] text-muted">No STAR detail for this answer.</p>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-soft">
              Each answer is scored on its own transcript. Overall STAR = average beat score plus the
              share of answers with all four beats.
            </p>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-serif text-xl text-ink">
              <Play size={18} className="text-primary" />{" "}
              {report?.videoUrl ? "Shared video replay" : "Local video replay"}
            </h3>
            <Chip>
              {Math.round(replayDuration)}s · {report?.videoUrl ? "server copy" : "zero cloud"}
            </Chip>
          </div>

          <div className="group relative mt-3 aspect-video overflow-hidden rounded-xl bg-surface-4 shadow-inner">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                className="h-full w-full object-cover"
                onLoadedMetadata={(event) => syncVideoDuration(event.currentTarget)}
                onDurationChange={(event) => syncVideoDuration(event.currentTarget)}
                onTimeUpdate={(event) => {
                  const video = event.currentTarget;
                  syncVideoDuration(video);
                  if (loopPin !== null && video.currentTime > loopPin + 3) {
                    video.currentTime = loopPin;
                  }
                  setTime(video.currentTime);
                }}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={(event) => {
                  const video = event.currentTarget;
                  setPlaying(false);
                  if (video.currentTime > videoDuration) {
                    setVideoDuration(video.currentTime);
                  }
                }}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-surface-3 to-surface-2 p-6 text-center">
                <ShieldCheck size={26} className="text-accent" />
                <p className="text-sm font-semibold text-ink">No local recording for this run</p>
                <p className="max-w-xs text-[12px] text-muted">
                  Seeded demo reports have no video. Your next live run stores one in IndexedDB.
                </p>
              </div>
            )}
            {videoUrl ? (
              <button
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  if (video.paused) {
                    void video.play();
                  } else {
                    video.pause();
                  }
                }}
                className={cn(
                  "absolute inset-0 m-auto grid h-14 w-14 place-items-center rounded-full bg-primary/90 text-white shadow-lg transition hover:scale-105",
                  playing ? "opacity-0 group-hover:opacity-100" : "opacity-100",
                )}
                aria-label={playing ? "Pause video" : "Play video"}
              >
                {playing ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
              </button>
            ) : null}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-2">
              <span className="metric rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium text-ink">
                REPLAY {fmtClock(time)} / {fmtClock(replayDuration)}
              </span>
              <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] text-accent">
                Gaze mesh on-device
              </span>
            </div>
            {activePins.length > 0 ? (
              <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap gap-1.5">
                {activePins.slice(0, 2).map((active, idx) => (
                  <div
                    key={`${active.sec}-${active.type}-${idx}`}
                    style={{
                      backgroundColor: active.good ? GOOD_COLOR : PIN_META[active.type].color,
                    }}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow-md backdrop-blur-sm"
                  >
                    <span className="metric rounded bg-black/20 px-1 py-0.5 text-[9px] uppercase tracking-wider">
                      {active.type}
                    </span>
                    <span className="metric text-[10px] opacity-90">{fmtClock(active.sec)}</span>
                    <span>{active.label}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span className="font-semibold uppercase tracking-wider">Timeline pins</span>
              <span className="metric">
                {analysis.timelinePins.length === 0
                  ? "0 keypoints"
                  : `${visiblePins.length} of ${analysis.timelinePins.length} keypoints`}
              </span>
            </div>

            {presentTypes.length > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPinFilter("all")}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-semibold transition",
                    pinFilter === "all"
                      ? "border-ink/30 bg-ink text-white"
                      : "border-line/50 bg-white/70 text-muted hover:text-ink",
                  )}
                >
                  All {analysis.timelinePins.length}
                </button>
                {presentTypes.map((type) => {
                  const meta = PIN_META[type];
                  const active = pinFilter === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setPinFilter(active ? "all" : type)}
                      style={{
                        borderColor: active ? meta.color : `${meta.color}55`,
                        backgroundColor: active ? meta.color : meta.soft,
                        color: active ? "#fff" : meta.color,
                      }}
                      className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: active ? "#fff" : meta.color }}
                      />
                      {meta.label} {pinCounts[type]}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="relative mt-2 h-9">
              <div
                onClick={(event) => {
                  const video = videoRef.current;
                  if (!video) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  const ratio = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
                  const nextTime = ratio * replayDuration;
                  video.currentTime = nextTime;
                  setTime(nextTime);
                }}
                className="absolute inset-x-0 top-3 h-2 cursor-pointer overflow-hidden rounded-full bg-surface-4"
              >
                <div
                  className="h-full rounded-full bg-primary/50"
                  style={{ width: `${clamp((time / replayDuration) * 100, 0, 100)}%` }}
                />
              </div>
              {visiblePins.map((p, index) => {
                const isActive = time >= p.sec - 0.4 && time <= p.sec + 3.2;
                const color = p.good ? GOOD_COLOR : PIN_META[p.type].color;
                return (
                  <button
                    key={`${p.sec}-${index}`}
                    onClick={() => pin(p.sec)}
                    title={`${fmtClock(p.sec)} — ${p.label}`}
                    className={cn(
                      "absolute -top-0.5 flex -translate-x-1/2 flex-col items-center transition-transform",
                      isActive && "scale-110",
                    )}
                    style={{ left: `${clamp((p.sec / replayDuration) * 100, 2, 98)}%`, color }}
                  >
                    <span
                      className={cn(
                        "grid h-3.5 w-3.5 place-items-center rounded-full text-white shadow",
                        isActive && "ring-2 ring-white",
                      )}
                      style={{ backgroundColor: color }}
                    >
                      {p.good ? <Check size={8} /> : <span className="h-1 w-1 rounded-full bg-white" />}
                    </span>
                    <span className="metric mt-0.5 text-[9px]">{fmtClock(p.sec)}</span>
                  </button>
                );
              })}
            </div>

            {analysis.timelinePins.length === 0 ? (
              <p className="mt-2 rounded-lg bg-surface-2/60 px-3 py-2 text-[11px] text-muted">
                No flagged moments in this run.
              </p>
            ) : visiblePins.length === 0 ? (
              <p className="mt-2 rounded-lg bg-surface-2/60 px-3 py-2 text-[11px] text-muted">
                No {PIN_META[pinFilter === "all" ? "gaze" : pinFilter].label.toLowerCase()} pins in this run.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {visiblePins.map((p, index) => {
                  const isActive = time >= p.sec - 0.4 && time <= p.sec + 3.2;
                  const color = p.good ? GOOD_COLOR : PIN_META[p.type].color;
                  const soft = p.good ? GOOD_SOFT : PIN_META[p.type].soft;
                  return (
                    <button
                      key={`chip-${p.sec}-${p.type}-${index}`}
                      type="button"
                      onClick={() => pin(p.sec)}
                      style={{
                        borderColor: isActive ? color : `${color}55`,
                        backgroundColor: isActive ? color : soft,
                        color: isActive ? "#fff" : undefined,
                      }}
                      className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-[11px] text-ink transition"
                    >
                      <span
                        className="metric text-[10px] font-semibold"
                        style={{ color: isActive ? "#fff" : color }}
                      >
                        {fmtClock(p.sec)}
                      </span>
                      <span className="truncate">{p.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2/60 p-2">
              <div className="flex items-center gap-1">
                <button onClick={() => seek(-5)} className="btn-ghost h-8 w-8 p-0" aria-label="Back 5 seconds">
                  <RotateCcw size={15} />
                </button>
                <button
                  onClick={() => {
                    const video = videoRef.current;
                    if (!video) return;
                    if (video.paused) void video.play();
                    else video.pause();
                  }}
                  className="btn-primary h-8 w-8 p-0"
                  aria-label="Play or pause"
                >
                  {playing ? <Pause size={14} /> : <Play size={14} />}
                </button>
                <button onClick={() => seek(5)} className="btn-ghost h-8 w-8 p-0" aria-label="Forward 5 seconds">
                  <RotateCw size={15} />
                </button>
              </div>
              <div className="flex items-center gap-1">
                {[1, 1.25, 1.5].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => {
                      setSpeed(rate);
                      if (videoRef.current) videoRef.current.playbackRate = rate;
                    }}
                    className={cn(
                      "metric rounded px-2 py-1 text-[11px]",
                      speed === rate ? "bg-primary/10 font-semibold text-primary" : "bg-white text-muted",
                    )}
                  >
                    {rate}x
                  </button>
                ))}
                <button
                  onClick={() => setLoopPin(loopPin === null ? Math.round(time) : null)}
                  className={cn(
                    "flex items-center gap-1 rounded px-2 py-1 text-[11px]",
                    loopPin !== null ? "bg-accent-soft text-accent" : "bg-white text-muted",
                  )}
                >
                  <Repeat size={12} /> {loopPin !== null ? `loop ${fmtClock(loopPin)}` : "loop pin"}
                </button>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-6">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-serif text-xl text-ink">
                <Sparkles size={18} className="text-primary" /> Say this instead
              </h3>
              <Chip tone={!unlocked ? "neutral" : "good"}>
                {!unlocked ? "locked" : "rewrite"}
              </Chip>
            </div>
            <div className="mt-3 space-y-2">
              <div className="rounded-lg bg-danger-soft/40 p-3">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-danger">
                  <X size={12} /> Original spoken delivery
                </p>
                {!unlocked ? (
                  <p className="mt-1 text-[12px] font-semibold leading-relaxed text-muted">
                    Unlock to reveal the original transcript.
                  </p>
                ) : (
                  <p
                    className={cn(
                      "mt-1 text-[13px] leading-relaxed text-ink",
                      !analysis.transcript?.trim() && "italic text-muted",
                    )}
                  >
                    {analysis.transcript?.trim() || "No transcript captured for this run."}
                  </p>
                )}
              </div>
              {unlocked ? (
                <div className="rounded-lg bg-accent-soft/35 p-3">
                  <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent">
                    <Check size={12} /> Polished rewrite
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[13px] font-semibold leading-relaxed text-ink",
                      !analysis.sayThisInstead?.trim() && "italic text-muted",
                    )}
                  >
                    {analysis.sayThisInstead?.trim() ||
                      (rewriteLoading
                        ? "Generating rewrite…"
                        : "No rewrite generated for this run. Try a longer answer.")}
                  </p>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-soft">
                    {report?.smsAvailable === false
                      ? "Rewrite saved in this report"
                      : "Full pocket sheet available by SMS"}
                  </p>
                </div>
              ) : null}
            </div>
            {!unlocked ? (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-surface-2 p-2.5">
                <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <Lock size={14} className="text-primary" /> Full rewrite locked
                </span>
                <button onClick={() => setStage("choose")} className="btn-primary px-3 py-1.5 text-[12px]">
                  Unlock <ArrowRight size={13} />
                </button>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent-soft/30 px-3 py-2.5">
                <span className="flex items-center gap-2 text-[12px] font-semibold text-accent">
                  <Unlock size={14} /> Full report unlocked
                  {subscription.active ? " via Weekly Pass" : " via one-time CaaS charge"}
                </span>
                {report?.smsAvailable === false ? null : (
                  <button onClick={resendSms} className="btn-ghost px-3 py-1.5 text-[12px]">
                    <Send size={13} /> Text me the pocket sheet
                  </button>
                )}
              </div>
            )}
          </Card>

          {learnerOrgId && unlocked && !mentorMode ? (
            <Card>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-xl text-ink">Share with mentor</h3>
                <Chip tone={shareActive ? "good" : "neutral"}>
                  {shareActive ? "shared" : "optional"}
                </Chip>
              </div>
              <p className="mt-1 text-[12px] font-semibold text-muted">
                Your assigned mentors can view this report, transcript and video.
              </p>
              <button
                onClick={() => void shareWithMentor()}
                disabled={shareBusy}
                className="btn-primary mt-3 w-full py-2 text-[12px]"
              >
                {shareBusy ? "Sharing…" : shareActive ? "Share again" : "Share report and video"}
              </button>
              {shareActive ? (
                <button
                  onClick={() => void revokeShare()}
                  disabled={shareBusy}
                  className="btn-ghost mt-2 w-full py-2 text-[12px]"
                >
                  Stop sharing with mentors
                </button>
              ) : null}
            </Card>
          ) : null}

          {mentorTips.length > 0 ? (
            <Card>
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-serif text-xl text-ink">
                  <MessageSquare size={18} className="text-primary" /> Mentor tips
                </h3>
                <Chip tone="primary">{mentorTips.length}</Chip>
              </div>
              <div className="mt-3 space-y-2">
                {mentorTips.map((tip) => (
                  <div key={tip.id} className="rounded-lg bg-surface-2/70 p-3">
                    <p className="text-[13px] font-semibold leading-relaxed text-ink">
                      {tip.tip_text}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-soft">
                      Assigned mentor
                      {tipDate(tip.received_at) ? ` · ${tipDate(tip.received_at)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {mentorMode ? (
            <Card>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-xl text-ink">Mentor note</h3>
                <Chip tone={mentorSaved ? "good" : "neutral"}>
                  {mentorSaved ? "saved" : "private to learner"}
                </Chip>
              </div>
              <p className="mt-1 text-[12px] font-semibold text-muted">
                Visible on this learner’s report.
              </p>
              <textarea
                value={mentorNote}
                onChange={(event) => setMentorNote(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder="One specific change for the next run…"
                className="input mt-3 resize-none text-[13px]"
              />
              <button
                onClick={() => void sendMentorNote()}
                disabled={mentorSending || !mentorNote.trim()}
                className="btn-primary mt-2 w-full py-2 text-[12px]"
              >
                {mentorSending ? "Saving…" : "Send feedback"}
              </button>
            </Card>
          ) : null}

          {analysis.ieltsBand ? (
            <Card>
              <div className="flex items-start justify-between">
                <div>
                  <p className="eyebrow">Estimated band equivalent</p>
                  <h3 className="mt-0.5 font-serif text-xl text-ink">IELTS speaking diagnostic</h3>
                </div>
                <div className="text-right">
                  <p className="metric text-2xl font-semibold text-primary">
                    Band {analysis.ieltsBand.overall.toFixed(1)}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-soft">estimated, not official</p>
                </div>
              </div>
              {analysis.answerQuality && !analysis.answerQuality.valid ? (
                <div className="mt-3 rounded-lg bg-danger-soft/40 p-2.5 text-[11px] font-semibold leading-relaxed text-danger">
                  Insufficient answer — band capped at 4.0. {analysis.answerQuality.reasons.join("; ")}.
                </div>
              ) : analysis.ieltsReview && (!analysis.ieltsReview.onTopic || analysis.ieltsReview.relevance < 3) ? (
                <div className="mt-3 rounded-lg bg-danger-soft/40 p-2.5 text-[11px] font-semibold leading-relaxed text-danger">
                  Did not address the question — band capped. Content relevance{" "}
                  {analysis.ieltsReview.relevance}/9.
                  {analysis.ieltsReview.reason ? ` ${analysis.ieltsReview.reason}` : ""}
                </div>
              ) : analysis.ieltsReview ? (
                <p className="mt-3 rounded-lg bg-surface-2/70 p-2.5 text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">Content relevance {analysis.ieltsReview.relevance}/9.</span>{" "}
                  {analysis.ieltsReview.reason}
                </p>
              ) : null}
              <div className="mt-3 space-y-2.5">
                {[
                  ["Fluency & coherence", analysis.ieltsBand.fluencyCoherence],
                  ["Lexical resource", analysis.ieltsBand.lexicalResource],
                  ["Grammatical range", analysis.ieltsBand.grammarAccuracy],
                  ["Pronunciation & delivery", analysis.ieltsBand.deliveryPronunciation],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-ink">{label}</span>
                      <span className="metric font-semibold text-ink">{Number(value).toFixed(1)}</span>
                    </div>
                    <div className="mt-1">
                      <Progress value={(Number(value) / 9) * 100} tone={Number(value) >= 7 ? "good" : "primary"} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {!unlocked ? (
        <Card className="relative overflow-hidden border-primary/25">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative flex flex-col items-center gap-3 text-center">
            <h2 className="font-serif text-2xl text-ink md:text-3xl">
              Unlock full replay, rewrite and follow-up drills
            </h2>
            <p className="max-w-xl text-sm text-muted">
              No card needed. The charge is authorized from your Banglalink airtime balance. Nothing
              settles until you verify the OTP; the charging notification closes the ledger.
            </p>
            <div className="mt-1 grid w-full max-w-2xl gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-surface-2/80 p-4 text-left">
                <p className="text-sm font-semibold text-ink">Pay per mock</p>
                <p className="metric mt-1 text-2xl font-bold text-ink">
                  {bdt(5)} <span className="text-[12px] font-normal text-muted">/ report</span>
                </p>
                <button onClick={() => setStage("choose")} className="btn-ghost mt-3 w-full py-2 text-[13px]">
                  Charge {bdt(5)} via Banglalink
                </button>
              </div>
              <div className="relative rounded-xl bg-white p-4 text-left ring-2 ring-primary/20">
                <span className="absolute right-0 top-0 rounded-bl-lg bg-primary px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  recommended
                </span>
                <p className="text-sm font-semibold text-ink">Weekly Prep Pass</p>
                <p className="metric mt-1 text-2xl font-bold text-primary">
                  {bdt(15)} <span className="text-[12px] font-normal text-muted">/ 7 days</span>
                </p>
                <button
                  onClick={() => (account.verified ? setStage("sub") : beginBind("sub"))}
                  className="btn-primary mt-3 w-full py-2 text-[13px]"
                >
                  Subscribe &amp; unlock all
                </button>
              </div>
            </div>
            <p className="text-[11px] text-soft">
              STOP anytime: SMS “STOP PM” to 21213 or the dashboard button. No penalty.
            </p>
          </div>
        </Card>
      ) : null}

      <Modal
        open={stage !== "closed"}
        onClose={() => setStage("closed")}
        title={
          stage === "bind"
            ? "Bind your SIM"
            : stage === "sub"
              ? "Weekly Prep Pass"
              : stage === "caas-otp"
                ? "Verify the CaaS OTP"
                : stage === "caas-done"
                  ? "Charge settled"
                  : "Unlock this report"
        }
        badge={
          <Chip tone={stage === "caas-done" ? "good" : "primary"}>
            {stage === "bind"
              ? "one-time /otp/request → /otp/verify"
              : stage === "caas-otp"
                ? "P1003 → nothing charged yet"
                : "Banglalink AppLink"}
          </Chip>
        }
      >
        {stage === "bind" ? (
          <div className="space-y-3">
            <p className="text-[12px] leading-relaxed text-muted">
              Charge and subscription need a subscriber number. Bind it once with an OTP; every
              later payment uses this number without asking again.
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
              <span className="metric text-[13px] text-muted">+880</span>
              <input
                value={bindMsisdn}
                onChange={(event) => setBindMsisdn(event.target.value)}
                placeholder="1988 123456"
                inputMode="tel"
                className="metric w-full bg-transparent text-sm text-ink outline-none placeholder:text-soft"
                aria-label="Banglalink number"
              />
            </div>
            {bindSent ? (
              <>
                <div className="rounded-xl bg-surface-2 p-3 text-[12px] text-muted">
                  {bindCode ? (
                    <>
                      Demo mode: your binding OTP is{" "}
                      <span className="metric text-base font-bold text-primary">{bindCode}</span>. In
                      production it arrives by SMS.
                    </>
                  ) : bindAlreadyReg ? (
                    "This Banglalink number is already registered. Enter the 6-digit sign-in code sent via SMS to unlock."
                  ) : (
                    "Enter the verification PIN sent to your phone from Banglalink (21213)."
                  )}
                </div>
                <input
                  value={bindOtp}
                  onChange={(event) => setBindOtp(event.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder="Enter SMS PIN / OTP"
                  inputMode="numeric"
                  className="input metric text-center text-lg tracking-[0.35em]"
                  aria-label="Binding OTP"
                />
                <button
                  onClick={() => void confirmBind()}
                  disabled={bindOtp.length < 4 || bindOtp.length > 8}
                  className="btn-primary w-full py-2.5 text-sm"
                >
                  Verify SIM &amp; continue <ArrowRight size={15} />
                </button>
              </>
            ) : (
              <button onClick={() => void sendBindOtp()} className="btn-primary w-full py-2.5 text-sm">
                Send OTP
              </button>
            )}
            {bindError ? <p className="text-[12px] font-semibold text-danger">{bindError}</p> : null}
            <p className="text-center text-[11px] text-soft">
              One number per account. OTP expires in 5 minutes.
            </p>
          </div>
        ) : null}

        {stage === "choose" ? (
          <div className="space-y-3">
            <button
              onClick={() => (account.verified ? void startCaas() : beginBind("caas"))}
              className="w-full rounded-xl bg-surface-2 p-4 text-left transition hover:bg-surface-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">Pay per mock · {bdt(5)}</span>
                <ArrowRight size={15} className="text-primary" />
              </div>
              <p className="mt-1 text-[12px] text-muted">
                Step 1 of 2: /caas/direct/debit sends the OTP. You verify it against the same
                requestCorrelator.
              </p>
            </button>
            <button
              onClick={() => (account.verified ? setStage("sub") : beginBind("sub"))}
              className="w-full rounded-xl bg-primary-soft/40 p-4 text-left transition hover:bg-primary-soft/60"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">Weekly Pass · {bdt(15)}</span>
                <ArrowRight size={15} className="text-primary" />
              </div>
              <p className="mt-1 text-[12px] text-muted">
                Unlimited mocks for 7 days. One-step STOP opt-out; disclosure recorded.
              </p>
            </button>
          </div>
        ) : null}

        {stage === "caas-otp" && charge ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-surface-2 p-3 text-[12px] text-muted">
              <p className="flex items-center justify-between">
                <span>externalTrxId</span>
                <span className="metric text-ink">{charge.txId}</span>
              </p>
              <p className="mt-1 flex items-center justify-between">
                <span>requestCorrelator</span>
                <span className="metric text-ink">{charge.correlator.slice(0, 10)}…</span>
              </p>
              <p className="mt-1 flex items-center justify-between">
                <span>statusCode</span>
                <span className="metric font-semibold text-primary">P1003</span>
              </p>
            </div>
            <p className="text-[12px] text-muted">
              {charge.demoOtp ? (
                <>
                  Demo mode: the carrier OTP is{" "}
                  <span className="metric text-base font-bold text-primary">{charge.demoOtp}</span>.
                  In production this arrives by SMS from Banglalink; the app never stores it.
                </>
              ) : (
                "Enter the 6-digit OTP sent by Banglalink SMS to confirm this charge."
              )}
            </p>
            <input
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit OTP"
              inputMode="numeric"
              className="input metric text-center text-lg tracking-[0.35em]"
            />
            {otpError ? <p className="text-[12px] font-semibold text-danger">{otpError}</p> : null}
            <button onClick={confirmCaas} disabled={otp.length !== 6} className="btn-primary w-full py-2.5 text-sm">
              Verify · {bdt(charge.amount)} <ArrowRight size={15} />
            </button>
            <p className="text-center text-[11px] text-soft">
              A failed verification re-prompts the same correlator. Never restart generation.
            </p>
          </div>
        ) : null}

        {stage === "caas-done" ? (
          <div className="space-y-3 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-accent">
              <CheckCircle2 size={28} />
            </span>
            <p className="text-sm text-ink">
              S1000 charging notification received. <strong>{bdt(5)}</strong> settled and the report
              is unlocked.
            </p>
            <div className="rounded-xl bg-surface-2 p-3 text-left text-[11px] text-muted">
              <p className="metric">paidAmount 5.00 · balanceDue 0.00 · currency BDT</p>
              <p className="metric mt-1">dedupe key: externalTrxId + statusCode</p>
            </div>
            <button onClick={() => setStage("closed")} className="btn-primary w-full py-2.5 text-sm">
              Open full report <ArrowRight size={15} />
            </button>
          </div>
        ) : null}

        {stage === "sub" ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-surface-2 p-3 text-[12px] leading-relaxed text-muted">
              <p className="font-semibold text-ink">Disclosure</p>
              <p className="mt-1">
                BDT 15.00 per week, auto-renewing, charged to your Banglalink prepaid or postpaid
                balance. Unlimited practice reports while active. Cancel anytime with SMS “STOP PM”
                to 21213 or the dashboard button.
              </p>
            </div>
            <label className="flex items-start gap-2 text-[12px] text-ink">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#a33900]"
              />
              I agree to the weekly BDT 15 charge and understand how to stop it.
            </label>
            <button
              onClick={startSubscription}
              disabled={!consent}
              className="btn-primary w-full py-2.5 text-sm"
            >
              <Star size={15} /> Subscribe &amp; unlock
            </button>
            <button onClick={() => setStage("choose")} className="btn-ghost w-full py-2 text-[12px]">
              Back to one-time charge
            </button>
          </div>
        ) : null}
      </Modal>

      <Toast message={toast} />
    </div>
  );
}
