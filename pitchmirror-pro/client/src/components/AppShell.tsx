import type { ReactNode } from "react";
import { Activity, BarChart3, Home, Layers, ShieldCheck, Smartphone, Video } from "lucide-react";
import { cn, maskMsisdn } from "../lib/format";
import { navigate, useRoute } from "../lib/router";
import { useStore } from "../lib/store";

const NAV = [
  { path: "/", label: "Landing", icon: Home },
  { path: "/practice", label: "Practice", icon: Video },
  { path: "/report", label: "Report", icon: Activity },
  { path: "/progress", label: "Progress", icon: BarChart3 },
  { path: "/cohorts", label: "Cohorts", icon: Layers },
  { path: "/simulator", label: "Simulator", icon: Smartphone },
];

export function AppShell({ children }: { children: ReactNode }): ReactNode {
  const path = useRoute();
  const online = useStore((s) => s.online);
  const account = useStore((s) => s.account);

  const active = (target: string) =>
    target === "/" ? path === "/" : path === target || path.startsWith(target + "/");

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-96 w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-primary-soft/40 via-accent-soft/25 to-surface-3 blur-3xl" />

      <header className="sticky top-0 z-40 border-b border-line/30 bg-surface/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <button
            className="flex items-center gap-2.5 text-left"
            onClick={() => navigate("/")}
            aria-label="PitchMirror Pro home"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-primary-bright text-[13px] font-extrabold tracking-tight text-white shadow-md">
              PM
            </span>
            <span className="leading-tight">
              <span className="block font-serif text-[17px] text-ink">PitchMirror Pro</span>
              <span className="metric block text-[10px] uppercase tracking-widest text-soft">
                Banglalink · BDT
              </span>
            </span>
          </button>

          <nav className="no-scrollbar hidden items-center gap-1 overflow-x-auto md:flex">
            {NAV.map((item) => {
              const Icon = item.icon;
              const isActive = active(item.path);
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition",
                    isActive
                      ? "bg-primary-soft text-primary"
                      : "text-muted hover:bg-surface-3 hover:text-ink",
                  )}
                >
                  <Icon size={15} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:flex",
                online ? "bg-accent-soft/60 text-accent" : "bg-surface-3 text-muted",
              )}
              title={online ? "Connected to local API" : "No backend — local demo mode"}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  online ? "bg-accent" : "bg-primary-bright",
                )}
              />
              {online ? "API connected" : "Demo mode"}
            </span>
            <span className="hidden items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-[12px] font-semibold text-ink shadow-sm sm:flex">
              <ShieldCheck size={14} className="text-accent" />
              {account.verified ? maskMsisdn(account.msisdn) : "SIM not bound"}
            </span>
            <button
              className="rounded-full bg-primary p-2 text-white shadow md:hidden"
              onClick={() => navigate("/practice")}
              aria-label="Start practice"
            >
              <Video size={17} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar flex gap-1 overflow-x-auto border-t border-line/20 px-4 py-2 md:hidden">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold",
                  active(item.path)
                    ? "bg-primary-soft text-primary"
                    : "bg-white/60 text-muted",
                )}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>

      <footer className="mt-10 border-t border-line/30 bg-white/50">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-[12px] text-muted md:flex-row lg:px-8">
          <p className="flex items-center gap-2 text-center md:text-left">
            <ShieldCheck size={15} className="shrink-0 text-accent" />
            Video never leaves this device. Only compact audio and vision telemetry would be sent
            for AI analysis.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span>Banglalink CaaS compliant</span>
            <span className="text-line">•</span>
            <span>BDT pricing · STOP anytime</span>
            <span className="text-line">•</span>
            <span className="metric">© 2026 PitchMirror Pro</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
