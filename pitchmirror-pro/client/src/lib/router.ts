import { flushSync } from "react-dom";
import { useSyncExternalStore } from "react";

function subscribe(callback: () => void): () => void {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getSnapshot(): string {
  return window.location.pathname;
}

export function navigate(to: string): void {
  if (window.location.pathname === to) return;
  window.history.pushState({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
};

/** Circular reveal from the clicked nav control, matching the reference tab transition. */
export function navigateWithReveal(to: string, origin: { x: number; y: number }): void {
  if (window.location.pathname === to) return;
  const viewTransition = (document as ViewTransitionDocument).startViewTransition;
  if (!viewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    navigate(to);
    return;
  }

  const radius = Math.ceil(
    Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 24,
  );
  const root = document.documentElement;
  root.style.setProperty("--tab-reveal-x", `${Math.round(origin.x)}px`);
  root.style.setProperty("--tab-reveal-y", `${Math.round(origin.y)}px`);
  root.style.setProperty("--tab-reveal-radius", `${radius}px`);

  const transition = viewTransition.call(document, () => {
    flushSync(() => {
      navigate(to);
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  void transition.finished.finally(() => {
    root.style.removeProperty("--tab-reveal-x");
    root.style.removeProperty("--tab-reveal-y");
    root.style.removeProperty("--tab-reveal-radius");
  });
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => "/");
}

export function reportIdFromPath(path: string): string | null {
  const m = path.match(/^\/report\/([^/]+)$/);
  return m ? decodeURIComponent(m[1]) : null;
}
