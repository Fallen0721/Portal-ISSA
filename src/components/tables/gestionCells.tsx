import { useState, type ReactNode } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { ResultadoComercial } from "../../types/models";
import { RESULT_LABELS, SIN_PRODUCTO, isProspecto } from "../../utils/commercialWorkflow";
import { formatDate } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";
import { gestionMark } from "../../utils/statusTone";
import { Pagination } from "../ui/Pagination";
import { StatusText } from "../ui/StatusText";
import { RowActionButton, RowActions } from "./RowActions";

// Celdas compartidas por Gestión Comercial, Personas, Daños y FIA: dato
// principal arriba y su contexto debajo, en 12 px.

export const Dash = () => <span className="text-slate-400">—</span>;

export const TwoLines = ({
  main,
  sub,
  title,
  className = "",
}: {
  main: ReactNode;
  sub?: ReactNode;
  title?: string;
  className?: string;
}) => (
  <div className={`[overflow-wrap:anywhere] ${className}`}>
    <div className="line-clamp-2" title={title}>
      {main}
    </div>
    {sub ? <div className="mt-0.5 line-clamp-2 text-[12px] leading-4 text-slate-500">{sub}</div> : null}
  </div>
);

export const AseguradoCell = ({ nombre, sub }: { nombre: string; sub?: ReactNode }) => (
  <TwoLines
    className="min-w-[11rem] max-w-[17rem]"
    title={nombre}
    main={<span className="font-medium text-slate-900">{nombre}</span>}
    sub={sub}
  />
);

export const ProductoCell = ({
  producto,
  compania,
  extra,
}: {
  producto: string;
  compania: string;
  extra?: ReactNode;
}) => (
  <TwoLines
    className="min-w-[10rem] max-w-[15rem]"
    title={producto || undefined}
    main={producto || <span className="text-slate-400">{SIN_PRODUCTO}</span>}
    sub={
      <>
        {compania || "Sin compañía"}
        {extra ? <> · {extra}</> : null}
      </>
    }
  />
);

export const StatusCell = ({
  item,
}: {
  item: {
    status: string;
    resultadoComercial: ResultadoComercial;
    fechaCotizacion?: string | null;
    motivoPerdida?: string | null;
    motivoCancelacion?: string | null;
  };
}) => {
  const mark = gestionMark({
    resultadoComercial: item.resultadoComercial,
    prospecto: isProspecto(item),
  });
  const motivo = item.motivoPerdida ?? item.motivoCancelacion;
  return (
    <div className="min-w-[10rem] max-w-[15rem] [overflow-wrap:anywhere]">
      <StatusText {...mark}>{item.status}</StatusText>
      <div className="mt-0.5 pl-4 text-[12px] leading-4 text-slate-500">
        {RESULT_LABELS[item.resultadoComercial]}
        {motivo ? ` · ${motivo}` : ""}
      </div>
    </div>
  );
};

export const MontoCell = ({
  prima,
  suma,
  moneda,
}: {
  prima: number;
  suma?: number;
  moneda: "L" | "$";
}) => (
  <div className="whitespace-nowrap text-right tabular-nums">
    <div className="text-slate-900">{formatCurrency(prima, moneda)}</div>
    {suma ? (
      <div className="mt-0.5 text-[12px] leading-4 text-slate-500" title="Suma asegurada">
        {formatCurrency(suma, moneda)}
      </div>
    ) : null}
  </div>
);

export const FechaCell = ({ value }: { value?: string | null }) => (
  <span className="whitespace-nowrap">{value ? formatDate(value) : <Dash />}</span>
);

/** Fecha de cierre o, si sigue abierta, los días que lleva en proceso. */
export const CierreCell = ({
  fechaCierre,
  dias,
}: {
  fechaCierre?: string | null;
  dias: number | null;
}) => {
  const diasLabel = dias === null ? null : `${dias} ${dias === 1 ? "día" : "días"}`;
  if (!fechaCierre) {
    return diasLabel ? (
      <span className="whitespace-nowrap text-slate-500">{diasLabel} en proceso</span>
    ) : (
      <Dash />
    );
  }
  return (
    <div className="whitespace-nowrap">
      {formatDate(fechaCierre)}
      {diasLabel ? <div className="mt-0.5 text-[12px] leading-4 text-slate-500">{diasLabel}</div> : null}
    </div>
  );
};

interface GestionActionsProps {
  abierta: boolean;
  onAddCotizacion?: () => void;
  onDetail?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export const GestionActions = ({
  abierta,
  onAddCotizacion,
  onDetail,
  onEdit,
  onDelete,
}: GestionActionsProps) => (
  <div className="flex items-center justify-end gap-0.5">
    {/* Solo gestiones abiertas: una ganada/perdida/cancelada ya no se cotiza. */}
    {onAddCotizacion && abierta && (
      <RowActionButton icon={Plus} onClick={onAddCotizacion} title="Cotizar con otra compañía" />
    )}
    {onDetail && <RowActionButton icon={ClipboardList} onClick={onDetail} title="Ver historial" />}
    <RowActions onEdit={onEdit} onDelete={onDelete} />
  </div>
);

/** Paginación en memoria, igual para todas las tablas. */
export const usePagedRows = <T,>(data: T[], initialSize = 25) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  // Al filtrar, la lista se acorta: no dejar la tabla en una página inexistente.
  const pages = Math.max(1, Math.ceil(data.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;

  return {
    rows: data.slice(start, start + pageSize),
    resetPage: () => setPage(1),
    footer:
      data.length > 10 ? (
        <Pagination
          page={current}
          pageSize={pageSize}
          total={data.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null,
  };
};
