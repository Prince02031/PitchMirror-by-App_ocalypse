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

export function LandingScreen() {
  const mode = useStore((s) => s.lastMode);
  const setMode = useStore((s) => s.setMode);

  return (
    <div className="w-full min-w-0 space-y-8 md:space-y-10">
      <section className="landing-hero pt-5 text-center">
        <h1 className="mx-auto w-full max-w-3xl font-sans text-[clamp(2rem,7vw,3.75rem)] font-black leading-[1.02] tracking-tight text-ink md:text-[60px] text-balance">
          Speak with poise.
          <br />
          <span className="landing-hero__accent">Get honest feedback.</span>
        </h1>
        <p className="mx-auto mt-4 w-full max-w-2xl px-2 text-[14px] font-bold leading-relaxed text-muted md:px-0 md:text-base">
          Rehearse interviews and IELTS — feedback billed to your SIM.
        </p>
      </section>

      <section>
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
    </div>
  );
}
