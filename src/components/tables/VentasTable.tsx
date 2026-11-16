import { useEffect, useMemo, useState } from "react";
import { Venta, VentaStatus } from "../../types/models";
import { DataTable, Column } from "./DataTable";
import { formatDate } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";
import { RowActions } from "./RowActions";
import { clsx } from "clsx";
import { ClipboardList, Plus } from "lucide-react";
import { RESULT_LABELS, SIN_PRODUCTO, calcDiasProceso } from "../../utils/commercialWorkflow";

interface VentasTableProps {
  data: Venta[];
  isLoading?: boolean;
  onEdit?: (venta: Venta) => void;
  onDelete?: (id: string) => void;
  onDetail?: (venta: Venta) => void;
  /** Cotizar el mismo prospecto con otra compañía. */
  onAddCotizacion?: (venta: Venta) => void;
}

const statusColors: Record<string, string> = {
  [VentaStatus.PRIMER_CONTACTO_REALIZADO]: "bg-yellow-100 text-yellow-800",
  [VentaStatus.NO_CONTACTADO]: "bg-yellow-100 text-yellow-800",
  [VentaStatus.NO_INTERESADO]: "bg-rose-100 text-rose-800",
  [VentaStatus.CITA_PROGRAMADA]: "bg-blue-100 text-blue-800",
  [VentaStatus.COTIZACION_ENVIADA]: "bg-blue-100 text-blue-800",
  [VentaStatus.SEGUIMIENTO_COTIZACION]: "bg-blue-100 text-blue-800",
  [VentaStatus.AJUSTES_COTIZACION]: "bg-blue-100 text-blue-800",
  [VentaStatus.INTERESADO_PENDIENTE_DECISION]: "bg-violet-100 text-violet-800",
  [VentaStatus.NO_TOMADO_POR_CLIENTE]: "bg-rose-100 text-rose-800",
  [VentaStatus.SOLICITUD_EN_LLENADO]: "bg-emerald-100 text-emerald-800",
  [VentaStatus.DOCUMENTOS_PENDIENTES]: "bg-emerald-100 text-emerald-800",
  [VentaStatus.EN_REVISION_INTERNA]: "bg-emerald-100 text-emerald-800",
  [VentaStatus.INGRESADO_A_COMPANIA]: "bg-emerald-100 text-emerald-800",
  [VentaStatus.REQUERIMIENTOS_ADICIONALES]: "bg-orange-100 text-orange-800",
  [VentaStatus.APROBADO_POR_COMPANIA]: "bg-orange-100 text-orange-800",
  [VentaStatus.PAGO_PENDIENTE]: "bg-orange-100 text-orange-800",
  [VentaStatus.POLIZA_EMITIDA]: "bg-amber-100 text-amber-900",
  [VentaStatus.POLIZA_ENTREGADA]: "bg-amber-100 text-amber-900",
  [VentaStatus.NUEVO]: "bg-amber-100 text-amber-900",
  [VentaStatus.TRAMITE_CANCELADO_POR_COMPANIA]: "bg-rose-100 text-rose-800",
};

export const VentasTable = ({
  data,
  isLoading,
  onEdit,
  onDelete,
  onDetail,
  onAddCotizacion,
}: VentasTableProps) => {
  const pageSize = 10;
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [data.length]);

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

  const columns: Column<Venta>[] = [
    {
      header: "Fecha",
      cell: (venta) => {
        const dias = calcDiasProceso(venta);
        return (
          <div className="min-w-[10.5rem] space-y-0.5 whitespace-nowrap text-sm">
            <div className="font-medium text-slate-900">
              Prospecto: {formatDate(venta.fechaIngreso)}
            </div>
            <div className="text-[11px] text-slate-500">Ingreso: {venta.fechaCotizacion ? formatDate(venta.fechaCotizacion) : "—"}</div>
            <div className="text-[11px] text-slate-500">Compañía: {venta.fechaIngresoCompania ? formatDate(venta.fechaIngresoCompania) : "—"}</div>
            {venta.fechaCierre ? (
              <div className="text-xs text-emerald-600 font-medium">
                Cierre: {formatDate(venta.fechaCierre)}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">Sin cierre</div>
            )}
            <div className="text-[11px] text-slate-400">
              {dias === null
                ? "Prospecto (sin ingreso)"
                : `${dias} ${dias === 1 ? "día" : "días"} en proceso`}
            </div>
          </div>
        );
      },
    },
    {
      header: "Vendedor",
      cell: (venta) => (
        <span className="block min-w-[7rem] max-w-[11rem] [overflow-wrap:anywhere]">
          {venta.vendedor || "—"}
        </span>
      ),
    },
    {
      header: "Asegurado",
      cell: (venta) => (
        <div className="min-w-[10rem] max-w-[16rem] space-y-1 [overflow-wrap:anywhere]">
          <div className="line-clamp-3 font-medium text-slate-800" title={venta.asegurado}>
            {venta.asegurado}
          </div>
          {venta.canal ? (
            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {venta.canal}
            </span>
          ) : null}
          <div className={clsx("text-xs", venta.producto ? "text-slate-500" : "italic text-slate-400")}>
            {venta.producto || SIN_PRODUCTO}
          </div>
        </div>
      ),
    },
    {
      header: "Compañía",
      cell: (venta) => (
        <span className="block min-w-[8rem] max-w-[12rem] [overflow-wrap:anywhere]">
          {venta.compania || <span className="text-slate-400">—</span>}
        </span>
      ),
    },
    {
      header: "Prima Neta",
      className: "text-right",
      cell: (venta) => (
        <div className="text-right">
          <div className="font-medium text-slate-900">
            {formatCurrency(venta.primaNetaAnual, venta.moneda)}
          </div>
          <div className="text-[11px] text-slate-500">
            {formatCurrency(venta.sumaAsegurada, venta.moneda)}
          </div>
        </div>
      ),
    },
    {
      header: "Status",
      cell: (venta) => (
        <div className="space-y-1">
          <span
            className={clsx(
              "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
              statusColors[venta.status] ?? "bg-slate-100 text-slate-700",
            )}
          >
            {venta.status}
          </span>
          <div className="text-[11px] text-slate-500">
            {RESULT_LABELS[venta.resultadoComercial]}
          </div>
        </div>
      ),
    },
    {
      header: "Motivo",
      cell: (venta) => venta.motivoPerdida ?? venta.motivoCancelacion ?? "—",
    },
  ];

  if (onEdit || onDelete || onDetail || onAddCotizacion) {
    columns.push({
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (venta) => (
        <div className="flex items-center justify-end gap-1">
          {/* Solo gestiones abiertas: una ganada/perdida/cancelada ya no se cotiza. */}
          {onAddCotizacion && venta.resultadoComercial === "pendiente" && (
            <button
              onClick={() => onAddCotizacion(venta)}
              title="Cotizar con otra compañía"
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary"
            >
              <Plus size={15} />
            </button>
          )}
          {onDetail && (
            <button
              onClick={() => onDetail(venta)}
              title="Ver actividad"
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary"
            >
              <ClipboardList size={15} />
            </button>
          )}
          <RowActions
            onEdit={onEdit ? () => onEdit(venta) : undefined}
            onDelete={onDelete ? () => onDelete(venta.id) : undefined}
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
