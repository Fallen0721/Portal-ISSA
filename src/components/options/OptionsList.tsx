import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { RowActionButton } from "../tables/RowActions";
import { Section } from "../ui/Section";
import { surface } from "../ui/styles";

/** Encabezado de una sección de Catálogos: nombre, para qué sirve y su acción. */
export const SectionHeader = ({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
    <div className="min-w-0">
      <h2 className="text-[16px] font-semibold leading-[22px] text-slate-900">{title}</h2>
      <p className="mt-0.5 max-w-3xl text-[13px] leading-5 text-slate-600">{description}</p>
    </div>
    {action ? <div className="shrink-0">{action}</div> : null}
  </div>
);

/** Bloque con su lista de elementos. */
export const OptionsBlock = ({
  title,
  count,
  emptyMessage,
  children,
}: {
  title: string;
  count: number;
  emptyMessage: string;
  children: ReactNode;
}) => (
  <Section title={title} count={count} bodyClassName="p-0" className="self-start">
    {count === 0 ? (
      <p className="px-4 py-6 text-center text-[13px] text-slate-500">{emptyMessage}</p>
    ) : (
      <ul>{children}</ul>
    )}
  </Section>
);

export const OptionRow = ({
  children,
  meta,
  onEdit,
  onDelete,
}: {
  children: ReactNode;
  /** Dato secundario a la derecha. */
  meta?: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) => (
  <li className="flex min-h-10 items-center gap-3 border-b border-slate-100 py-1.5 pl-4 pr-2 transition-colors last:border-b-0 hover:bg-slate-50">
    <div className="min-w-0 flex-1">{children}</div>
    {meta ? <span className="hidden shrink-0 text-[12px] text-slate-500 tabular-nums sm:block">{meta}</span> : null}
    <div className="flex shrink-0 items-center gap-0.5">
      <RowActionButton icon={Pencil} onClick={onEdit} title="Editar" />
      <RowActionButton icon={Trash2} onClick={onDelete} title="Eliminar" danger />
    </div>
  </li>
);

export const OptionsSkeleton = () => (
  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-busy="true" aria-label="Cargando">
    {[0, 1].map((index) => (
      <div key={index} className={`${surface} h-56 animate-pulse bg-slate-100`} />
    ))}
  </div>
);
