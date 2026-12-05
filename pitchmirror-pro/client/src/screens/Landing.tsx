import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Mic,
  UserRound,
} from "lucide-react";
import { Chip } from "../components/ui";
import { ARENAS, arenaForMode } from "../lib/arenas";
import { MODE_META, cn } from "../lib/format";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import type { Mode } from "../lib/types";
import { OrgScreen } from "./OrgScreen";

const CARDS: { key: Mode; icon: typeof Briefcase }[] = [
  { key: "job", icon: Briefcase },
  { key: "ielts", icon: Mic },
];

type Audience = "self" | "org";

const CHOICES: Array<{
  key: Audience;
  label: string;
  cta: string;
}> = [
  {
    key: "self",
    label: "For myself",
    cta: "Start practising",
  },
  {
    key: "org",
    label: "For institution",
    cta: "Open institution workspace",
  },
];

export function LandingScreen({
  onStageChange,
}: {
  onStageChange?: (stage: "choose" | Audience) => void;
}) {
  const mode = useStore((s) => s.lastMode);
  const setMode = useStore((s) => s.setMode);
  const [choice, setChoice] = useState<Audience>("self");
  const [entered, setEntered] = useState(false);
  const bootedRef = useRef(false);
  const selected = CHOICES.find((item) => item.key === choice) ?? CHOICES[0];

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const replaceQuery = () => {
      const query = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}`,
      );
    };
    const invite = params.get("invite")?.trim().toUpperCase();
    if (invite) {
      window.localStorage.setItem("pm.invite.code", invite);
      setChoice("org");
      setEntered(true);
      onStageChange?.("org");
      params.delete("invite");
      replaceQuery();
      return;
    }
    const workspace = params.get("workspace");
    if (workspace === "self" || workspace === "org") {
      setChoice(workspace);
      setEntered(true);
      onStageChange?.(workspace);
      params.delete("workspace");
      replaceQuery();
      return;
    }
    onStageChange?.("choose");
  }, [onStageChange]);

  if (!entered) {
    return (
      <section className="workspace-chooser">
        <span className="workspace-spark workspace-spark--one" aria-hidden="true" />
        <span className="workspace-spark workspace-spark--two" aria-hidden="true" />
        <span className="workspace-spark workspace-spark--three" aria-hidden="true" />
        <div className="workspace-panel">
          <p className="workspace-eyebrow">Your space</p>
          <h1 className="workspace-title">
            Choose your{" "}
            <span className="workspace-highlight">
              workspace
              <svg viewBox="0 0 240 12" fill="none" aria-hidden="true">
                <path
                  d="M3 8.5C51 3.5 112 2.5 237 6.5"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>
          <p className="workspace-subtitle">For yourself, or for your institution.</p>

          <div className="workspace-choices" role="group" aria-label="Choose a workspace">
            <button
              type="button"
              onClick={() => setChoice("self")}
              aria-pressed={choice === "self"}
              className={cn("workspace-circle", choice === "self" && "is-active")}
            >
              <span className="workspace-circle__icon" aria-hidden="true">
                <UserRound />
              </span>
              <span className="workspace-circle__label">For myself</span>
            </button>

            <span className="workspace-connector" aria-hidden="true">
              <span className="workspace-connector__line" />
              <span className="workspace-connector__dot" />
              <span className="workspace-connector__line" />
            </span>

            <button
              type="button"
              onClick={() => setChoice("org")}
              aria-pressed={choice === "org"}
              className={cn("workspace-circle", choice === "org" && "is-active")}
            >
              <span className="workspace-circle__icon" aria-hidden="true">
                <Building2 />
              </span>
              <span className="workspace-circle__label">For institution</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEntered(true);
              onStageChange?.(choice);
            }}
            className="workspace-cta"
          >
            <span>{selected.cta}</span>
            <span className="workspace-cta__arrow" aria-hidden="true">
              <ArrowRight />
            </span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 md:space-y-8">
      <div>
        <button
          onClick={() => {
            setEntered(false);
            onStageChange?.("choose");
          }}
          className="btn-ghost px-2 py-1 text-[11px]"
        >
          <ArrowLeft size={12} /> Change workspace
        </button>
      </div>

      {choice === "self" ? (
        <>
          <section className="landing-hero pt-1 text-center">
            <h1 className="mx-auto w-full max-w-3xl font-sans text-[clamp(2rem,7vw,3.75rem)] font-black leading-[1.02] tracking-tight text-ink md:text-[60px] text-balance">
              Speak with poise.
              <br />
              <span className="landing-hero__accent">Get honest feedback.</span>
            </h1>
            <p className="mx-auto mt-4 w-full max-w-2xl px-2 text-[14px] font-bold leading-relaxed text-muted md:px-0 md:text-base">
              Rehearse interviews and IELTS — feedback billed to your SIM.
            </p>
          </section>

          <section id="arenas">
            <div className="grid w-full min-w-0 gap-5 md:grid-cols-2">
              {CARDS.map(({ key, icon: Icon }) => {
                const meta = MODE_META[key];
                const activeCard = mode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={activeCard}
                    onClick={() => {
                      setMode(key);
                      navigate(`/arena/${ARENAS[arenaForMode(key)].id}`);
                    }}
                    className={cn(
                      "arena-card group relative flex h-full min-h-[300px] w-full min-w-0 flex-col overflow-hidden p-5 text-left md:p-6",
                      key === "job" ? "arena-card--job" : "arena-card--ielts",
                      activeCard && "is-selected",
                    )}
                  >
                    <div className="relative z-10 flex items-start justify-between gap-3">
                      <Chip className="arena-card__tag">{meta.short}</Chip>
                      <span className="arena-card__icon grid h-16 w-16 shrink-0 place-items-center rounded-full">
                        <Icon size={22} />
                      </span>
                    </div>
                    <h3 className="relative z-10 mt-5 min-w-0 max-w-full break-words font-sans text-[clamp(1.25rem,5.8vw,1.55rem)] font-black leading-tight text-ink md:text-[25px]">
                      {meta.label}
                    </h3>
                    <p className="relative z-10 mt-2 min-w-0 flex-1 break-words text-[14px] font-bold leading-relaxed text-muted md:text-[15px]">
                      {meta.blurb}
                    </p>
                    <div className="arena-card__footer relative z-10 mt-5 flex items-center justify-between gap-2">
                      <span className="arena-cta">
                        Enter arena <ArrowRight size={15} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <section>
          <OrgScreen
            onStartPractice={() => {
              setChoice("self");
              onStageChange?.("self");
            }}
          />
        </section>
      )}
    </div>
  );
}
