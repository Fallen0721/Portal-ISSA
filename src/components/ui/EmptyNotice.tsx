import type { ReactNode } from "react";
import { clsx } from "clsx";

interface EmptyNoticeProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}

/** Estado vacío sobrio: qué pasa y qué hacer. */
export const EmptyNotice = ({ title, description, action, compact = false }: EmptyNoticeProps) => (
  <div className={clsx("text-center", compact ? "px-4 py-6" : "px-6 py-12")}>
    <p className="text-[14px] font-semibold leading-[18px] tracking-[0.16px] text-slate-800">{title}</p>
    {description ? (
      <p className="mx-auto mt-1 max-w-md text-[13px] leading-5 text-slate-500">{description}</p>
    ) : null}
    {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
  </div>
);
