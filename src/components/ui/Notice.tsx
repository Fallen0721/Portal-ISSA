import type { ReactNode } from "react";
import { AlertCircle, Info } from "lucide-react";
import { clsx } from "clsx";

const TONES = {
  error: "border-red-300 bg-red-50 text-red-800",
  warning: "border-amber-300 bg-amber-50 text-amber-900",
  info: "border-slate-200 bg-slate-50 text-slate-700",
} as const;

/** Aviso en línea, dentro de la vista o del formulario. */
export const Notice = ({
  tone = "info",
  children,
  className,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) => {
  const Icon = tone === "info" ? Info : AlertCircle;
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={clsx(
        "flex items-start gap-2.5 rounded border px-3 py-2.5 text-[13px] leading-5",
        TONES[tone],
        className,
      )}
    >
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
};
