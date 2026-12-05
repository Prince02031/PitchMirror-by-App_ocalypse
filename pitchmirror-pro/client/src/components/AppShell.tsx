import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { Activity, BarChart3, Home, Smartphone, Video } from "lucide-react";
import { cn } from "../lib/format";
import { navigate, navigateWithReveal, useRoute } from "../lib/router";
import { useStore } from "../lib/store";

const NAV = [
  { path: "/", label: "Home", icon: Home },
  { path: "/report", label: "Report", icon: Activity },
  { path: "/progress", label: "Progress", icon: BarChart3 },
  { path: "/simulator", label: "Simulator", icon: Smartphone },
];

export function AppShell({
  children,
  showNav = true,
}: {
  children: ReactNode;
  showNav?: boolean;
}): ReactNode {
  const path = useRoute();
  const simulatorEnabled = useStore((state) => state.simulatorEnabled);
  const items = simulatorEnabled === true ? NAV : NAV.filter((item) => item.path !== "/simulator");

  const active = (target: string) =>
    target === "/" ? path === "/" : path === target || path.startsWith(target + "/");

  const goToTab = (target: string, event: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    navigateWithReveal(target, { x, y });
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <div className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-96 w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-primary-soft/40 via-accent-soft/25 to-surface-3 blur-3xl" />

      <header
        className={cn(
          "sticky top-0 z-40",
          showNav
            ? "border-b border-line/30 bg-surface/80 backdrop-blur-xl"
            : "border-b-0 bg-transparent",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <button
            className="flex items-center gap-2.5 text-left"
            onClick={() => navigate("/")}
            aria-label="PitchMirror home"
          >
            <span className="brand-mark grid h-11 w-11 place-items-center rounded-2xl bg-primary text-[14px] font-black tracking-tight text-white">
              PM
            </span>
            <span className="leading-tight">
              <span className="block font-sans text-[17px] font-black text-ink">PitchMirror</span>
            </span>
          </button>

          <nav className="no-scrollbar hidden items-center gap-1 overflow-x-auto md:flex">
            {showNav
              ? items.map((item) => {
                  const Icon = item.icon;
                  const isActive = active(item.path);
                  return (
                    <button
                      key={item.path}
                      onClick={(event) => goToTab(item.path, event)}
                      className={cn(
                        "nav-button",
                        isActive
                          ? "nav-button--active"
                          : "text-muted",
                      )}
                    >
                      <Icon size={15} />
                      {item.label}
                    </button>
                  );
                })
              : null}
          </nav>

          <div className="flex items-center gap-3">
            {showNav ? (
              <button
                className="rounded-full bg-primary p-2 text-white shadow md:hidden"
                onClick={() => navigate("/practice")}
                aria-label="Start practice"
              >
                <Video size={17} />
              </button>
            ) : null}
          </div>
        </div>

        {showNav ? (
          <div className="no-scrollbar flex w-full gap-1 border-t border-line/20 px-3 py-2 md:hidden">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={(event) => goToTab(item.path, event)}
                  className={cn(
                    "nav-button nav-button--mobile",
                    active(item.path)
                      ? "nav-button--active"
                      : "text-muted",
                  )}
                >
                  <Icon size={13} />
                  {item.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </header>

      <main className="mx-auto min-w-0 w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>

      <footer className="mt-auto border-t border-line/30 bg-white/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3 px-4 py-6 text-[12px] text-muted lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span>Banglalink CaaS compliant</span>
            <span className="text-line">•</span>
            <span>BDT pricing · STOP anytime</span>
            <span className="text-line">•</span>
            <span className="metric">© 2026 PitchMirror</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
