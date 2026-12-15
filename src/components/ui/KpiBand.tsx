import { Children, type ReactNode } from "react";
import { clsx } from "clsx";

// Banda de cifras clave: una sola superficie con separadores de 1 px, etiqueta
// arriba y cifra de 24 px. Sin íconos ni tarjetas sueltas.

const XL_COLS: Record<number, string> = {
  1: "xl:grid-cols-1",
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
  5: "xl:grid-cols-5",
  6: "xl:grid-cols-6",
  7: "xl:grid-cols-7",
  8: "xl:grid-cols-4",
};

// La última cifra se estira para no dejar un hueco gris en una fila incompleta.
const FILL_LAST_ROW =
  "max-md:[&>*:last-child:nth-child(odd)]:col-span-2 md:max-xl:[&>*:last-child:nth-child(4n+3)]:col-span-2 md:max-xl:[&>*:last-child:nth-child(4n+2)]:col-span-3 md:max-xl:[&>*:last-child:nth-child(4n+1)]:col-span-4";

export const KpiBand = ({ children, className }: { children: ReactNode; className?: string }) => {
  const count = Children.toArray(children).length;
  return (
    <div
      className={clsx(
        "grid grid-cols-2 gap-px overflow-hidden rounded border border-slate-200 bg-slate-200 md:grid-cols-4",
        XL_COLS[count] ?? "xl:grid-cols-4",
        FILL_LAST_ROW,
        className,
      )}
    >
      {children}
    </div>
  );
};

interface KpiProps {
  label: string;
  value: ReactNode;
  /** Línea de contexto bajo la cifra. */
  caption?: ReactNode;
  /** 0 a 1: barra de avance fina bajo la cifra. */
  progress?: number;
}

export const Kpi = ({ label, value, caption, progress }: KpiProps) => {
  const pct = progress === undefined ? null : Math.min(Math.max(progress, 0), 1) * 100;
  return (
    <div className="min-w-0 bg-white px-4 py-3">
      <p className="text-[12px] leading-4 tracking-[0.32px] text-slate-600">{label}</p>
      <p className="mt-1 text-[20px] font-normal leading-7 text-slate-900 tabular-nums [overflow-wrap:anywhere] 2xl:text-[24px] 2xl:leading-8">
        {value}
      </p>
      {pct !== null ? (
        <div className="mt-1.5 h-1 w-full bg-slate-200" aria-hidden>
          <div className="h-1 bg-primary-600" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {caption ? (
        <div className="mt-1 text-[12px] leading-4 tracking-[0.32px] text-slate-500">{caption}</div>
      ) : null}
    </div>
  );
};
