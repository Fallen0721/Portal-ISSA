import type { ReactNode } from "react";
import { clsx } from "clsx";
import { buttonStyles, fieldStyles, surface } from "./styles";

interface FilterBarProps {
  children: ReactNode;
  /** Conteo a la derecha: "27 resultados". */
  resultLabel?: ReactNode;
  onReset?: () => void;
  canReset?: boolean;
}

export const FilterBar = ({ children, resultLabel, onReset, canReset = false }: FilterBarProps) => (
  <div className={clsx("flex flex-wrap items-end gap-x-3 gap-y-3 px-4 py-3", surface)}>
    {children}
    {resultLabel || onReset ? (
      <div className="ml-auto flex h-8 items-center gap-4">
        {resultLabel ? (
          <span className="whitespace-nowrap text-[12px] leading-4 tracking-[0.32px] text-slate-600 tabular-nums">
            {resultLabel}
          </span>
        ) : null}
        {onReset ? (
          <button type="button" onClick={onReset} disabled={!canReset} className={buttonStyles.link}>
            Restablecer
          </button>
        ) : null}
      </div>
    ) : null}
  </div>
);

/** Campo con etiqueta encima. En celular ocupa la fila completa. */
export const FilterField = ({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) => (
  <label className={clsx("flex min-w-0 flex-col max-sm:w-full", className)}>
    <span className={fieldStyles.label}>{label}</span>
    {children}
  </label>
);
