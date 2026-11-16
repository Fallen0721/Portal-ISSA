import { useEffect, useMemo, useState } from "react";
import { differenceInDays, startOfDay } from "date-fns";
import { clsx } from "clsx";
import { ClipboardList, Plus } from "lucide-react";
import { Gestion, StatusGestion } from "../../types/models";
import { DataTable, Column } from "./DataTable";
import { formatDate, toLocalDate } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";
import { RowActions } from "./RowActions";
import { RESULT_LABELS, SIN_PRODUCTO, calcDiasProceso } from "../../utils/commercialWorkflow";

interface GestionTableProps {
  data: Gestion[];
  statuses?: StatusGestion[];
  isLoading?: boolean;
  onEdit?: (item: Gestion) => void;
  onDelete?: (id: string) => void;
  onDetail?: (item: Gestion) => void;
  productArea?: string;
  /** Portal ISSA: fechas prospecto/ingreso/cierre y días desde el ingreso. */
  prospectMode?: boolean;
  /** Cotizar el mismo prospecto con otra compañía. */
  onAddCotizacion?: (item: Gestion) => void;
}

// FIA conserva su cálculo (desde ingreso a compañía o registro).
const calcDias = (item: Gestion): number => {
  const start = startOfDay(
    toLocalDate(item.fechaIngresoCompania ?? item.fechaIngreso),
  );
  const end = item.fechaCierre
    ? startOfDay(toLocalDate(item.fechaCierre))
    : startOfDay(new Date());
  return Math.max(0, differenceInDays(end, start));
};

// Color del badge según la etapa del status (cae a un gris neutro si no aplica).
const ETAPA_COLORS: { match: RegExp; className: string }[] = [
  { match: /cotiz/i, className: "bg-yellow-100 text-yellow-800" },
  { match: /document|inspecc/i, className: "bg-blue-100 text-blue-800" },
  { match: /compañ|compan/i, className: "bg-violet-100 text-violet-800" },
  { match: /emisi/i, className: "bg-emerald-100 text-emerald-800" },
  { match: /final|cierre/i, className: "bg-amber-100 text-amber-900" },
];

export const GestionTable = ({
  data,
  statuses = [],
  isLoading,
  onEdit,
  onDelete,
  onDetail,
  productArea,
  prospectMode = false,
  onAddCotizacion,
}: GestionTableProps) => {
  const pageSize = 10;
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [data.length]);

  const etapaByStatus = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of statuses) map.set(s.nombre, s.etapa ?? "");
    return map;
  }, [statuses]);

  const statusClassName = (statusName: string) => {
    const etapa = etapaByStatus.get(statusName) ?? statusName;
    return (
      ETAPA_COLORS.find((c) => c.match.test(etapa))?.className ??
      "bg-slate-100 text-slate-700"
    );
  };

  const totalItems = data.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageData = useMemo(
    () => data.slice(startIndex, startIndex + pageSize),
    [data, startIndex],
  );

  const startItem = totalItems === 0 ? 0 : startIndex + 1;
  const endItem = Math.min(startIndex + pageSize, totalItems);
  const showPagination = totalItems > pageSize && !isLoading;

  const isVida = productArea === "vida" || productArea === "fia_vida";

  const columns: Column<Gestion>[] = [
    {
      header: "Fechas",
      cell: (item) => {
        const dias = prospectMode ? calcDiasProceso(item) : calcDias(item);
        return (
          <div className="min-w-[10.5rem] space-y-0.5 whitespace-nowrap text-sm">
            <div className="font-medium text-slate-900">
              {prospectMode ? "Prospecto" : "Fecha de Registro"}: {formatDate(item.fechaIngreso)}
            </div>
            <div className="text-[11px] text-slate-500">
              {prospectMode ? "Ingreso" : "Cotizado"}:{" "}
              {item.fechaCotizacion ? formatDate(item.fechaCotizacion) : "—"}
            </div>
            <div className="text-[11px] text-slate-500">
              Compañía:{" "}
              {item.fechaIngresoCompania
                ? formatDate(item.fechaIngresoCompania)
                : "—"}
            </div>
            {item.fechaCierre ? (
              <div className="text-xs font-medium text-amber-700">
                Cierre: {formatDate(item.fechaCierre)}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">En proceso</div>
            )}
            {item.fechaRenovacion && (
              <div className="text-[11px] text-slate-500">
                Renovación: {formatDate(item.fechaRenovacion)}
              </div>
            )}
            <div className="text-[11px] text-slate-400">
              {dias === null
                ? "Prospecto (sin ingreso)"
                : `${dias} ${dias === 1 ? "día" : "días"}${prospectMode ? " en proceso" : ""}`}
            </div>
          </div>
        );
      },
    },
    {
      header: "Vendedor",
      cell: (item) => (
        <div className="min-w-[8rem] max-w-[10rem] [overflow-wrap:anywhere]">
          <div className="font-medium text-slate-800">
            {item.vendedor || <span className="text-slate-400">—</span>}
          </div>
          <div className="text-xs text-slate-500">{item.canal}</div>
        </div>
      ),
    },
    {
      header: "Asegurado",
      cell: (item) => (
        <div className="min-w-[10rem] max-w-[16rem] [overflow-wrap:anywhere]">
          <div className="line-clamp-3 font-medium text-slate-800" title={item.asegurado}>
            {item.asegurado}
          </div>
          {item.destino && (
            <div className="line-clamp-2 text-[11px] text-slate-500" title={item.destino}>
              {item.destino}
              {item.cantidadViajeros ? ` · ${item.cantidadViajeros} viajero${item.cantidadViajeros === 1 ? "" : "s"}` : ""}
            </div>
          )}
        </div>
      ),
    },
    {
      header: "Producto",
      accessorKey: "compania",
      cell: (item) => (
        <div className="min-w-[9rem] max-w-[13rem] [overflow-wrap:anywhere]">
          <div className="text-xs text-slate-500">
            {item.producto || <span className="italic text-slate-400">{SIN_PRODUCTO}</span>}
            {item.tipo ? ` · ${item.tipo}` : ""}
            {item.compania ? (
              ` · ${item.compania}`
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
          {item.deducible != null && (
            <div className="text-[11px] text-slate-400">
              Deducible: {formatCurrency(item.deducible, item.moneda)}
            </div>
          )}
        </div>
      ),
    },
    {
      header: isVida ? "Prima Básica Anual" : "Prima Neta",
      className: "text-right",
      cell: (item) => (
        <div className="whitespace-nowrap text-right">
          <div className="font-medium text-slate-900">
            {formatCurrency(
              isVida
                ? (item.primaBasica ?? 0)
                : (item.primaNeta ?? item.primaPlaneada),
              item.moneda,
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            {formatCurrency(item.sumaAsegurada, item.moneda)}
          </div>
        </div>
      ),
    },

    {
      header: "Status",
      cell: (item) => (
        <div className="min-w-[8rem] max-w-[12rem] space-y-1">
          <span
            className={clsx(
              "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
              statusClassName(item.status),
            )}
          >
            {item.status}
          </span>
          <div className="text-[11px] font-medium text-slate-500">
            {RESULT_LABELS[item.resultadoComercial]}
          </div>
        </div>
      ),
    },
    {
      header: "Motivo",
      cell: (item) => (
        <span className="block max-w-[10rem] [overflow-wrap:anywhere]">
          {item.motivoPerdida ?? item.motivoCancelacion ?? "—"}
        </span>
      ),
    },
    {
      header: "Tipo de Gestión",
      cell: (item) => (
        <span className="block min-w-[7rem] max-w-[11rem] text-sm text-slate-700 [overflow-wrap:anywhere]">
          {item.tipoGestion}
        </span>
      ),
    },
  ];

  if (onEdit || onDelete || onDetail || onAddCotizacion) {
    columns.push({
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (item) => (
        <div className="flex items-center justify-end gap-1">
          {/* Solo gestiones abiertas: una ganada/perdida/cancelada ya no se cotiza. */}
          {onAddCotizacion && item.resultadoComercial === "pendiente" && (
            <button
              onClick={() => onAddCotizacion(item)}
              title="Cotizar con otra compañía"
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary"
            >
              <Plus size={15} />
            </button>
          )}
          {onDetail && (
            <button
              onClick={() => onDetail(item)}
              title="Ver actividad"
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary"
            >
              <ClipboardList size={15} />
            </button>
          )}
          <RowActions
            onEdit={onEdit ? () => onEdit(item) : undefined}
            onDelete={onDelete ? () => onDelete(item.id) : undefined}
          />
        </div>
      ),
    });
  }

  const footer = showPagination ? (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-slate-500">
        Mostrando {startItem}-{endItem} de {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          disabled={currentPage === 1}
          className={clsx(
            "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
            currentPage === 1
              ? "cursor-not-allowed border-slate-200 text-slate-300"
              : "border-slate-200 text-slate-600 hover:bg-slate-50",
          )}
        >
          Anterior
        </button>
        <span className="text-xs text-slate-500">
          Página {currentPage} de {totalPages}
        </span>
        <button
          type="button"
          onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
          disabled={currentPage === totalPages}
          className={clsx(
            "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
            currentPage === totalPages
              ? "cursor-not-allowed border-slate-200 text-slate-300"
              : "border-slate-200 text-slate-600 hover:bg-slate-50",
          )}
        >
          Siguiente
        </button>
      </div>
    </div>
  ) : null;

  return (
    <DataTable
      data={pageData}
      columns={columns}
      isLoading={isLoading}
      footer={footer}
    />
  );
};
