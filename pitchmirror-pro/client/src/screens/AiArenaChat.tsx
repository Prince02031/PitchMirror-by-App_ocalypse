import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { Chip } from "../components/ui";
import type { ArenaStage } from "../lib/arenas";
import { api, type IeltsBand } from "../lib/api";
import { cn } from "../lib/format";

type Mode = "interview" | "ielts";

interface Props {
  mode: Mode;
  onUse: (stages: ArenaStage[], meta: { model: string; context: string }) => void;
  onPredefined: () => void;
  onCancel: () => void;
}

type Message = { role: "assistant" | "user"; text: string };

const COPY = {
  interview: {
    heading: "Plan your interview with a free model",
    scope: "Job interview",
    label: "Context or topics",
    placeholder:
      "e.g. bKash Management Trainee 2026 — teamwork, conflict, failure, rural fintech. Strict panel.",
    submit: "Generate 3 questions",
    result: "Generated questions",
    useButton: "Use these questions",
    toneQuestion: "Panel tone",
    contextHint: "Give at least one sentence of context — role, company or topics.",
    done: (model: string) => `Here are 3 questions from ${model}. Review them, then start the arena.`,
  },
  ielts: {
    heading: "Plan your IELTS speaking test with a free model",
    scope: "IELTS Parts 1–3",
    label: "Topics or test focus",
    placeholder:
      "e.g. Band 7 test on technology, city life and education. Part 2 should be a recent object.",
    submit: "Generate IELTS set",
    result: "Generated IELTS set",
    useButton: "Use this test",
    toneQuestion: "Target band",
    contextHint: "Give at least one sentence — topics, test focus or the part you find hard.",
    done: (model: string) =>
      `Here is your IELTS set from ${model}: Part 1, cue card and Part 3. Review, then start.`,
  },
} as const;

const TONES = [
  { value: "supportive", label: "supportive" },
  { value: "standard", label: "standard" },
  { value: "strict", label: "strict" },
] as const;

const IELTS_BANDS: IeltsBand[] = ["5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5", "9"];

export function AiArenaChat({ mode, onUse, onPredefined, onCancel }: Props) {
  const copy = COPY[mode];
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [context, setContext] = useState("");
  const [tone, setTone] = useState<string>(mode === "interview" ? "standard" : "7");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ stages: ArenaStage[]; model: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api.aiStatus().then((response) => {
      if (!response) {
        setEnabled(false);
        return;
      }
      setEnabled(Boolean(response.enabled));
    });
  }, []);

  const generate = async () => {
    const text = context.trim();
    if (text.length < 10) {
      setError(copy.contextHint);
      return;
    }
    setBusy(true);
    setError(null);
    setPlan(null);
    setMessages((current) => [...current, { role: "user", text }]);
    const response =
      mode === "interview"
        ? await api.generateInterviewPlan(
            text,
            tone as "standard" | "strict" | "supportive",
          )
        : await api.generateIeltsPlan(text, tone as IeltsBand);
    setBusy(false);
    if (response?.statusCode === "S1000" && response.plan) {
      const stages = response.plan.stages as unknown as ArenaStage[];
      setPlan({ stages, model: response.plan.model });
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: copy.done(response.plan?.model ?? "a free model"),
        },
      ]);
      return;
    }
    setError(
      String(
        response?.statusDetail ??
          "Free AI models are unavailable right now. Use the predefined set.",
      ),
    );
  };

  if (enabled === false) {
    return (
      <div className="space-y-4">
        <button onClick={onCancel} className="btn-ghost h-8 w-8 p-0" aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="card text-center">
          <Bot size={26} className="mx-auto text-primary" />
          <h2 className="mt-2 font-serif text-2xl text-ink">AI questions are not configured</h2>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">
            Add <code className="metric">OPENROUTER_API_KEY</code> to{" "}
            <code className="metric">server/.env</code> to enable free AI question generation, or
            use the predefined set.
          </p>
          <button onClick={onPredefined} className="btn-primary mt-4 px-5 py-2.5 text-sm">
            Use predefined set
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={onCancel} className="btn-ghost h-8 w-8 p-0" aria-label="Back to source choice">
            <ArrowLeft size={16} />
          </button>
          <Chip tone="primary">
            <Sparkles size={13} /> AI-generated questions
          </Chip>
          <Chip>{copy.scope}</Chip>
        </div>
        <button onClick={onPredefined} className="text-[12px] font-semibold text-muted hover:text-ink">
          Use predefined instead
        </button>
      </div>

      <div className="rounded-3xl bg-gradient-to-br from-white via-white to-surface-2 p-5 shadow-sm md:p-6">
        <div className="mb-4 flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-white">
            <Bot size={18} />
          </span>
          <div>
            <h1 className="font-serif text-2xl text-ink">{copy.heading}</h1>
          </div>
        </div>

        {messages.length > 0 || busy || error ? (
          <div className="max-h-[320px] space-y-3 overflow-y-auto rounded-xl bg-surface-2/60 p-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={cn("flex items-start gap-2", message.role === "user" && "flex-row-reverse")}
              >
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full",
                    message.role === "assistant"
                      ? "bg-primary text-white"
                      : "bg-surface-3 text-muted",
                  )}
                >
                  {message.role === "assistant" ? <Bot size={14} /> : <User size={14} />}
                </span>
                <p
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed",
                    message.role === "assistant"
                      ? "bg-white text-ink shadow-sm"
                      : "bg-primary text-white",
                  )}
                >
                  {message.text}
                </p>
              </div>
            ))}
            {busy ? (
              <div className="flex items-center gap-2 text-[12px] text-muted">
                <Loader2 size={14} className="animate-spin text-primary" />
                Trying free models in order…
              </div>
            ) : null}
            {error ? (
              <div className="rounded-xl bg-danger-soft/50 p-3 text-[12px] text-danger">
                {error}
              </div>
            ) : null}
          </div>
        ) : null}

        {plan ? (
          <div className="mt-4 rounded-xl border border-accent/30 bg-accent-soft/20 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-accent">
              <Check size={14} /> {copy.result}
            </p>
            <div className="mt-2 max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {plan.stages
                .filter((stage) => stage.kind === "response")
                .map((stage, index) => (
                  <div key={stage.id} className="rounded-lg bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                        {mode === "interview"
                          ? `Q${index + 1} · ${stage.competency ?? "Competency"}`
                          : stage.title}
                      </span>
                      <span className="metric shrink-0 text-[10px] text-soft">
                        {stage.durationSec}s
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] font-medium text-ink">{stage.prompt}</p>
                  </div>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => onUse(plan.stages, { model: plan.model, context: context.trim() })}
                className="btn-primary px-4 py-2 text-[12px]"
              >
                {copy.useButton}
              </button>
              <button onClick={() => void generate()} className="btn-ghost px-3 py-2 text-[12px]">
                <RefreshCw size={13} /> Regenerate
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          <label className="field-label" htmlFor="ai-context">
            {copy.label}
          </label>
          <textarea
            id="ai-context"
            value={context}
            onChange={(event) => setContext(event.target.value.slice(0, 2000))}
            rows={3}
            placeholder={copy.placeholder}
            className="input resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-soft">
                {copy.toneQuestion}
              </span>
              {mode === "interview" ? (
                TONES.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => setTone(option.value)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[10px] font-semibold transition",
                      tone === option.value
                        ? "bg-primary text-white"
                        : "bg-surface-3 text-muted hover:text-ink",
                    )}
                  >
                    {option.label}
                  </button>
                ))
              ) : (
                <span className="relative inline-flex items-center">
                  <select
                    value={tone}
                    onChange={(event) => setTone(event.target.value)}
                    aria-label="Target IELTS band"
                    className="appearance-none rounded-full bg-surface-3 py-1 pl-3 pr-7 text-[11px] font-bold text-ink outline-none transition focus:ring-2 focus:ring-primary/30"
                  >
                    {IELTS_BANDS.map((band) => (
                      <option key={band} value={band}>
                        Band {band}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={12} className="pointer-events-none absolute right-2 text-muted" />
                </span>
              )}
            </div>
            <button
              onClick={() => void generate()}
              disabled={busy || enabled === null}
              className="btn-primary px-5 py-2.5 text-[13px]"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {copy.submit}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
