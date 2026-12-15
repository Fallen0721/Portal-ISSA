import type { ReactNode } from "react";
import { textStyles } from "./styles";

interface PageHeaderProps {
  title: ReactNode;
  /** Contexto bajo el título (conteos, periodo). */
  description?: ReactNode;
  /** Acciones de página, a la derecha. */
  actions?: ReactNode;
}

export const PageHeader = ({ title, description, actions }: PageHeaderProps) => (
  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
    <div className="min-w-0">
      <h1 className={textStyles.pageTitle}>{title}</h1>
      {description ? (
        <p className="mt-0.5 text-[14px] leading-[18px] tracking-[0.16px] text-slate-600">
          {description}
        </p>
      ) : null}
    </div>
    {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
  </div>
);
