import type { ReactNode } from "react";
import { clsx } from "clsx";

// Estado = forma + color + texto: nunca depende solo del color y no usa píldoras.

export type StatusTone = "neutral" | "info" | "positive" | "critical" | "negative";
export type StatusGlyphKind = "empty" | "half" | "full" | "square" | "triangle";

const TONE: Record<StatusTone, string> = {
  neutral: "text-slate-400",
  info: "text-primary-600",
  positive: "text-emerald-700",
  critical: "text-amber-600",
  negative: "text-red-600",
};

export const StatusGlyph = ({
  kind,
  tone,
  className,
}: {
  kind: StatusGlyphKind;
  tone: StatusTone;
  className?: string;
}) => (
  <svg
    width={10}
    height={10}
    viewBox="0 0 10 10"
    aria-hidden
    focusable="false"
    className={clsx("shrink-0", TONE[tone], className)}
  >
    {kind === "full" ? <circle cx="5" cy="5" r="4.5" fill="currentColor" /> : null}
    {kind === "square" ? <rect x="1" y="1" width="8" height="8" fill="currentColor" /> : null}
    {kind === "triangle" ? <path d="M5 0.8 L9.6 9 L0.4 9 Z" fill="currentColor" /> : null}
    {kind === "empty" || kind === "half" ? (
      <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    ) : null}
    {kind === "half" ? <path d="M5 1 A4 4 0 0 1 5 9 Z" fill="currentColor" /> : null}
  </svg>
);

export const StatusText = ({
  kind,
  tone,
  children,
  className,
}: {
  kind: StatusGlyphKind;
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}) => (
  <span className={clsx("inline-flex items-baseline gap-1.5 text-slate-800", className)}>
    <StatusGlyph kind={kind} tone={tone} className="translate-y-px" />
    <span className="min-w-0">{children}</span>
  </span>
);
