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

export function useRoute(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => "/");
}

export function reportIdFromPath(path: string): string | null {
  const m = path.match(/^\/report\/([^/]+)$/);
  return m ? decodeURIComponent(m[1]) : null;
}
