import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useEffect } from "react";
import { CheckCircle2, X } from "lucide-react";
import { cn } from "../lib/format";

type Variant = "primary" | "ghost" | "outline" | "danger";

export function Button({
  variant = "primary",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }): ReactNode {
  const styles: Record<Variant, string> = {
    primary: "btn-primary",
    ghost: "btn-ghost",
    outline: "btn-outline",
    danger: "btn-danger",
  };
  return (
    <button className={cn(styles[variant], "px-5 py-2.5 text-sm", className)} {...rest}>
      {children}
    </button>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }): ReactNode {
  return <div className={cn("card", className)}>{children}</div>;
}

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "bad" | "primary";
  className?: string;
}): ReactNode {
  const tones = {
    neutral: "bg-surface-3 text-muted",
    good: "bg-accent-soft text-accent",
    bad: "bg-danger-soft text-danger",
    primary: "bg-primary-soft text-primary",
  };
  return <span className={cn("chip", tones[tone], className)}>{children}</span>;
}

export function Stat({
  label,
  value,
  foot,
  tone = "ink",
}: {
  label: string;
  value: ReactNode;
  foot?: string;
  tone?: "ink" | "primary" | "good" | "bad";
}): ReactNode {
  const tones = {
    ink: "text-ink",
    primary: "text-primary",
    good: "text-accent",
    bad: "text-danger",
  };
  return (
    <div className="flex flex-col">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-soft">{label}</span>
      <span className={cn("font-serif text-[28px] font-extrabold leading-none", tones[tone])}>{value}</span>
      {foot ? <span className="mt-0.5 text-[11px] text-muted">{foot}</span> : null}
    </div>
  );
}

export function Progress({
  value,
  tone = "primary",
}: {
  value: number;
  tone?: "primary" | "good" | "bad";
}): ReactNode {
  const tones = { primary: "bg-primary", good: "bg-accent", bad: "bg-danger" };
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-4">
      <div
        className={cn("h-full rounded-full transition-all", tones[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  badge,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}): ReactNode {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        aria-label="Close"
        className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={cn(
          "relative z-10 max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl animate-rise",
          wide ? "max-w-3xl" : "max-w-md",
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="font-serif text-2xl text-ink">{title}</h3>
            {badge ? <div className="mt-2">{badge}</div> : null}
          </div>
          <button
            className="rounded-full p-1.5 text-soft transition hover:bg-surface-3 hover:text-ink"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }): ReactNode {
  if (!message) return null;
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm text-white shadow-xl animate-rise">
      <CheckCircle2 size={16} className="text-accent-soft" />
      <span>{message}</span>
    </div>
  );
}

export function SectionHead({
  eyebrow,
  title,
  desc,
  right,
}: {
  eyebrow?: string;
  title: string;
  desc?: string;
  right?: ReactNode;
}): ReactNode {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 className="mt-1 font-serif text-[26px] leading-tight text-ink md:text-[30px]">{title}</h2>
        {desc ? <p className="mt-1 max-w-2xl text-sm text-muted">{desc}</p> : null}
      </div>
      {right}
    </div>
  );
}
