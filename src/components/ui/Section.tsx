import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";
import { surface, textStyles } from "./styles";

interface SectionProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title: ReactNode;
  /** Conteo junto al título: "Gestiones (82)". */
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Clases del cuerpo; `p-0` para tablas a sangre. */
  bodyClassName?: string;
}

export const Section = ({
  title,
  count,
  description,
  actions,
  children,
  className,
  bodyClassName = "p-4",
  ...rest
}: SectionProps) => (
  <section className={clsx("flex min-w-0 flex-col", surface, className)} {...rest}>
    <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 px-4 py-2">
      <div className="min-w-0">
        <h2 className={textStyles.sectionTitle}>
          {title}
          {count !== undefined && count !== null ? (
            <span className="ml-1.5 font-normal text-slate-500">({count})</span>
          ) : null}
        </h2>
        {description ? (
          <p className="mt-0.5 text-[12px] leading-4 tracking-[0.32px] text-slate-500">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
    <div className={clsx("min-h-0 min-w-0 flex-1", bodyClassName)}>{children}</div>
  </section>
);
