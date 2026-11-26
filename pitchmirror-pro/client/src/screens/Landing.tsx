import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Bolt,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Focus,
  Lock,
  Mic,
  Rocket,
  School,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
} from "lucide-react";
import { Card, Chip, Modal, SectionHead, Toast } from "../components/ui";
import {
  MODE_META,
  bdt,
  cn,
  generateOtp,
  maskMsisdn,
  normaliseMsisdn,
} from "../lib/format";
import { navigate } from "../lib/router";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import type { Mode } from "../lib/types";

const ORDER: Mode[] = ["thesis", "job", "ielts", "pitch"];

const ICONS: Record<Mode, typeof School> = {
  thesis: School,
  job: Briefcase,
  ielts: Mic,
  pitch: Rocket,
  custom: Sparkles,
};

const PERSONAS: Record<Mode, string> = {
  thesis: "ID: VIVA-ACAD-01",
  job: "ID: HR-CORP-MTO",
  ielts: "BAND 8.5 TARGET",
  pitch: "SERIES SEED",
  custom: "CUSTOM RUBRIC",
};

const TEMPLATES = [
  {
    label: "BUET AI thesis",
    text: "Deep Learning for Bangla ASR & low-resource dialects: defend the transformer attention bottleneck critique in your methodology.",
  },
  {
    label: "bKash MTO case",
    text: "bKash Management Trainee Officer 2025: regulatory fintech escrow, AML-CFT compliance, and customer acquisition in rural unions.",
  },
  {
    label: "IELTS cue: difficult tech",
    text: "Describe a piece of technology you find difficult to use. Say what it is, when you got it, why it is difficult, and how you feel about it.",
  },
];

export function LandingScreen() {
  const mode = useStore((s) => s.lastMode);
  const setMode = useStore((s) => s.setMode);
  const draftPrompt = useStore((s) => s.draftPrompt);
  const setDraftPrompt = useStore((s) => s.setDraftPrompt);
  const account = useStore((s) => s.account);
  const bindStart = useStore((s) => s.bindStart);
  const verifyOtp = useStore((s) => s.verifyOtp);
  const addSms = useStore((s) => s.addSms);
  const reports = useStore((s) => s.reports);

  const [custom, setCustom] = useState(draftPrompt);
  const [msisdn, setMsisdn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);

  const latest = reports[0];
  const chosen = MODE_META[mode];

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!otpOpen || !account.otpSentAt) return;
    const tick = () => {
      const left = 300 - Math.floor((Date.now() - account.otpSentAt!) / 1000);
      setSecondsLeft(Math.max(0, left));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [otpOpen, account.otpSentAt]);

  const headline = useMemo(() => {
    if (!latest) return null;
    return latest.analysis.readinessScore;
  }, [latest]);

  const sendOtp = async () => {
    setError(null);
    const normalised = normaliseMsisdn(msisdn);
    if (!normalised) {
      setError("Enter a valid Banglalink number: 01X XXXX XXXX (019/014).");
      return;
    }
    const response = await api.requestOtp(normalised);
    if (response && response.statusCode !== "S1000") {
      setError(String(response.statusDetail ?? "OTP request failed. Try again."));
      return;
    }
    const code = String(response?.demoOtp ?? generateOtp());
    setDemoCode(code);
    bindStart(normalised, code);
    addSms({
      direction: "in",
      peer: "21213",
      text: `[PitchMirror] Your verification code is ${code} for SIM binding. Valid for 5 minutes. Never share your OTP.`,
      status: "delivered",
    });
    setOtp("");
    setOtpError(null);
    setOtpOpen(true);
    setSecondsLeft(300);
  };

  const submitOtp = async () => {
    const localOk = verifyOtp(otp);
    const response = await api.verifyOtp(account.msisdn ?? "", otp);
    if (localOk || response?.statusCode === "S1000") {
      setOtpOpen(false);
      setToast("SIM bound. Verified scorecards unlocked.");
      navigate("/practice");
    } else {
      setOtpError(
        String(response?.statusDetail ?? "Wrong code, expired, or too many attempts. Request a fresh OTP."),
      );
    }
  };

  const start = () => {
    const prompt = custom.trim() || chosen.cue;
    setDraftPrompt(prompt);
    setMode(custom.trim() ? (mode === "custom" ? "custom" : mode) : mode);
    if (account.verified) {
      navigate("/practice");
      return;
    }
    document.getElementById("carrier-dock")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="space-y-10">
      <section className="pt-4 text-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/70 p-1.5 shadow-sm backdrop-blur-xl">
          <Chip tone="good">
            <ShieldCheck size={13} /> Zero cloud video
          </Chip>
          <Chip tone="primary">
            <Bolt size={13} /> Banglalink CaaS · BDT 5 / run
          </Chip>
          <Chip>
            <Focus size={13} className="text-accent" /> Gaze, filler &amp; cadence AI
          </Chip>
        </div>

        <h1 className="mx-auto mt-6 max-w-3xl font-serif text-[42px] leading-[1.05] tracking-tight text-ink md:text-[58px] text-balance">
          Speak with poise.
          <br />
          <span className="italic text-primary">Get honest feedback.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-muted md:text-base">
          Bangladesh&apos;s privacy-first AI mirror for thesis defenses, corporate interviews and
          IELTS monologues. Processed in your browser, unlocked with instant Banglalink cardless
          micro-passes.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[12px] text-muted">
          <span className="metric flex items-center gap-1.5">
            <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
            <strong className="text-ink">On-device</strong> MediaPipe Holistic
          </span>
          <span className="hidden h-3 w-px bg-line sm:block" />
          <span className="metric flex items-center gap-1.5">
            <Timer size={14} className="text-primary" />
            <strong className="text-ink">60s</strong> timed run
          </span>
          <span className="hidden h-3 w-px bg-line sm:block" />
          <span className="metric flex items-center gap-1.5">
            <Activity size={14} className="text-accent" /> Instant local report
          </span>
        </div>

        {latest ? (
          <button
            onClick={() => navigate(`/report/${latest.id}`)}
            className="mx-auto mt-5 flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-[12px] font-semibold text-ink shadow-sm transition hover:shadow"
          >
            Last run readiness <span className="metric text-primary">{headline}/100</span>
            <ChevronRight size={14} />
          </button>
        ) : null}
      </section>

      <section>
        <SectionHead
          eyebrow="Select mode"
          title="Architected for high-stakes oral exams"
          desc="Each mode loads its own rubric, expected pacing band and follow-up style."
          right={
            <Chip>
              <Focus size={13} className="text-primary" /> Customizable rubrics
            </Chip>
          }
        />

        <div className="grid gap-4 md:grid-cols-2">
          {ORDER.map((key) => {
            const meta = MODE_META[key];
            const Icon = ICONS[key];
            const activeCard = mode === key;
            return (
              <button
                key={key}
                onClick={() => {
                  setMode(key);
                  setCustom("");
                  setDraftPrompt("");
                }}
                className={cn(
                  "group relative overflow-hidden rounded-2xl p-5 text-left transition-all duration-300",
                  "bg-white/75 backdrop-blur-xl",
                  activeCard
                    ? "ring-2 ring-primary shadow-[0_18px_44px_-16px_rgba(163,57,0,0.35)]"
                    : "shadow-sm hover:-translate-y-0.5 hover:shadow-md",
                )}
              >
                <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-gradient-to-bl from-primary-soft/50 to-transparent blur-2xl transition-transform duration-500 group-hover:scale-125" />
                <div className="flex items-start justify-between gap-3">
                  <Chip className="bg-surface-3 text-muted">{meta.short}</Chip>
                  <span
                    className={cn(
                      "grid h-11 w-11 place-items-center rounded-xl shadow-inner transition",
                      activeCard
                        ? "bg-primary text-white"
                        : "bg-primary-soft text-primary group-hover:bg-primary group-hover:text-white",
                    )}
                  >
                    <Icon size={22} />
                  </span>
                </div>
                <h3 className="mt-4 font-serif text-[22px] leading-tight text-ink">{meta.label}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{meta.blurb}</p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line/30 pt-3">
                  <span className="flex items-center gap-1 text-[13px] font-semibold text-primary">
                    Load rubric <ArrowRight size={15} />
                  </span>
                  <span className="metric text-[11px] text-soft">{PERSONAS[key]}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <Card>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
                <Sparkles size={18} />
              </span>
              <div>
                <h3 className="font-serif text-xl text-ink">Custom abstract or job spec</h3>
                <p className="text-[13px] text-muted">
                  Paste a thesis excerpt, job description or IELTS topic to synthesise questions.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-soft">
                Quick inject
              </span>
              {TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  onClick={() => {
                    setCustom(t.text);
                    setDraftPrompt(t.text);
                  }}
                  className="rounded-full bg-surface-3 px-3 py-1 text-[11px] font-semibold text-ink transition hover:bg-surface-4"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setDraftPrompt(event.target.value);
            }}
            rows={2}
            placeholder="Paste thesis abstract, JD bullets or a custom exam topic here..."
            className="input mt-4 resize-none"
          />
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-1.5 text-[12px] text-muted">
              <CheckCircle2 size={14} className="text-accent" />
              Local parser ready · nothing leaves this page
            </span>
            <button onClick={start} className="btn-primary px-5 py-2.5 text-sm">
              Synthesize custom viva <ArrowRight size={15} />
            </button>
          </div>
        </Card>
      </section>

      <section id="carrier-dock">
        <Card className="border-primary/20">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-[13px] font-extrabold text-white shadow">
                BL
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-semibold text-ink">
                    Banglalink direct carrier billing
                  </h3>
                  <Chip tone="good">Cardless pass</Chip>
                </div>
                <p className="mt-1 text-[13px] text-muted">
                  {bdt(5)} per evaluated run, or {bdt(15)} per week unlimited. Two-step CaaS:
                  debit sends the OTP, verification moves the money.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center rounded-xl bg-surface-2 px-3 py-2 shadow-inner">
                <span className="metric pr-1 text-[13px] font-medium text-muted">+880</span>
                <span className="mx-1 h-4 w-px bg-line" />
                <input
                  value={msisdn}
                  onChange={(event) => setMsisdn(event.target.value)}
                  inputMode="tel"
                  maxLength={14}
                  placeholder="1988 123456"
                  className="metric w-32 bg-transparent text-sm text-ink outline-none placeholder:text-soft sm:w-36"
                  aria-label="Banglalink MSISDN"
                />
              </div>
              <button
                onClick={account.verified ? () => navigate("/practice") : sendOtp}                className="btn-primary px-5 py-2.5 text-sm"
              >
                {account.verified ? "Start practice session" : "Send OTP & start"}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-line/20 pt-3 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-1.5">
              <Lock size={13} className="text-accent" />
              Zero card required · AppLink compliant · OTP is one-time
            </span>
            <span className="metric flex items-center gap-2">
              {account.verified ? (
                <>
                  Bound to {maskMsisdn(account.msisdn)}
                  <Send size={12} />
                </>
              ) : (
                <>
                  Mode: {chosen.short} <span className="text-line">|</span> BDT 5 unlock after free
                  preview
                </>
              )}
            </span>
          </div>
          {error ? <p className="mt-2 text-[12px] font-semibold text-danger">{error}</p> : null}
        </Card>
      </section>

      <Modal
        open={otpOpen}
        onClose={() => setOtpOpen(false)}
        title="Bind this SIM"
        badge={
          <Chip tone="primary">
            <ShieldCheck size={13} /> /otp/request → /otp/verify
          </Chip>
        }
      >
        <p className="text-sm text-muted">
          We sent a 6-digit code to <strong className="text-ink">{maskMsisdn(account.msisdn)}</strong>.
          It expires in <span className="metric font-semibold text-primary">{secondsLeft}s</span>.
        </p>
        {demoCode ? (
          <div className="mt-3 rounded-xl bg-surface-2 p-3 text-[12px] text-muted">
            Demo mode — no SMS gateway connected. Your code is{" "}
            <span className="metric text-base font-bold text-primary">{demoCode}</span>.
          </div>
        ) : null}
        <input
          value={otp}
          onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(event) => {
            if (event.key === "Enter") submitOtp();
          }}
          inputMode="numeric"
          autoFocus
          placeholder="• • • • • •"
          className="input metric mt-4 text-center text-xl tracking-[0.4em]"
          aria-label="One-time password"
        />
        {otpError ? <p className="mt-2 text-[12px] font-semibold text-danger">{otpError}</p> : null}
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            className="text-[12px] font-semibold text-muted underline-offset-2 hover:underline"
            onClick={sendOtp}
          >
            Resend code
          </button>
          <button onClick={submitOtp} disabled={otp.length !== 6} className="btn-primary px-5 py-2 text-sm">
            Verify &amp; continue <ArrowRight size={15} />
          </button>
        </div>
      </Modal>

      <Toast message={toast} />
    </div>
  );
}
