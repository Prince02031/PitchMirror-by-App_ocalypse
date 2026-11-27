import { ArrowRight, Briefcase, Mic } from "lucide-react";
import { Chip } from "../components/ui";
import { ARENAS, arenaForMode } from "../lib/arenas";
import { MODE_META, cn } from "../lib/format";
import { navigate } from "../lib/router";
import { useStore } from "../lib/store";
import type { Mode } from "../lib/types";

const CARDS: { key: Mode; icon: typeof Briefcase }[] = [
  { key: "job", icon: Briefcase },
  { key: "ielts", icon: Mic },
];

const PERSONAS: Record<string, string> = {
  job: "ID: HR-CORP-MTO",
  ielts: "BAND 8.5 TARGET",
};

export function LandingScreen() {
  const mode = useStore((s) => s.lastMode);
  const setMode = useStore((s) => s.setMode);

  return (
    <div className="space-y-10">
      <section className="pt-6 text-center">
        <h1 className="mx-auto max-w-3xl font-serif text-[42px] leading-[1.05] tracking-tight text-ink md:text-[58px] text-balance">
          Speak with poise.
          <br />
          <span className="italic text-primary">Get honest feedback.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-muted md:text-base">
          Rehearse vivas, interviews and IELTS in your browser — honest feedback, billed to your SIM.
        </p>
      </section>

      <section>
        <div className="grid gap-4 md:grid-cols-2">
          {CARDS.map(({ key, icon: Icon }) => {
            const meta = MODE_META[key];
            const activeCard = mode === key;
            return (
              <button
                key={key}
                onClick={() => {
                  setMode(key);
                  navigate(`/arena/${ARENAS[arenaForMode(key)].id}`);
                }}
                className={cn(
                  "group relative flex h-full min-h-[300px] flex-col overflow-hidden rounded-2xl p-5 text-left transition-all duration-300",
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
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{meta.blurb}</p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line/30 pt-3">
                  <span className="flex items-center gap-1 text-[13px] font-semibold text-primary">
                    Enter arena <ArrowRight size={15} />
                  </span>
                  <span className="metric text-[11px] text-soft">{PERSONAS[key]}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
