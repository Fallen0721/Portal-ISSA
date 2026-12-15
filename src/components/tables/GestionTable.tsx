import { useEffect } from "react";
import { differenceInDays, startOfDay } from "date-fns";
import { Gestion } from "../../types/models";
import { calcDiasProceso } from "../../utils/commercialWorkflow";
import { toLocalDate } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";
import { DataTable, Column } from "./DataTable";
import {
  AseguradoCell,
  CierreCell,
  Dash,
  FechaCell,
  GestionActions,
  MontoCell,
  ProductoCell,
  StatusCell,
  TwoLines,
  usePagedRows,
} from "./gestionCells";

interface GestionTableProps {
  data: Gestion[];
  isLoading?: boolean;
  onEdit?: (item: Gestion) => void;
  onDelete?: (id: string) => void;
  onDetail?: (item: Gestion) => void;
  productArea?: string;
  /** Portal ISSA: fechas prospecto/cotización/cierre y días desde la cotización. */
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

const viajeros = (item: Gestion) =>
  item.cantidadViajeros
    ? `${item.cantidadViajeros} viajero${item.cantidadViajeros === 1 ? "" : "s"}`
    : null;

export const GestionTable = ({
  data,
  isLoading,
  onEdit,
  onDelete,
  onDetail,
  productArea,
  prospectMode = false,
  onAddCotizacion,
}: GestionTableProps) => {
  const { rows, footer, resetPage } = usePagedRows(data);
  const isVida = productArea === "vida" || productArea === "fia_vida";

  useEffect(resetPage, [data.length]);

  const columns: Column<Gestion>[] = [
    {
      header: "Asegurado",
      cell: (item) => (
        <AseguradoCell
          nombre={item.asegurado}
          sub={(item.destino
            ? [item.destino, viajeros(item)]
            : [item.no, item.tipoGestion]
          )
            .filter(Boolean)
            .join(" · ")}
        />
      ),
    },
    {
      header: "Producto",
      cell: (item) => (
        <ProductoCell
          producto={item.producto}
          compania={item.compania}
          extra={
            item.deducible != null
              ? `Deducible ${formatCurrency(item.deducible, item.moneda)}`
              : item.tipo
          }
        />
      ),
    },
    { header: "Status", cell: (item) => <StatusCell item={item} /> },
    {
      header: isVida ? "Prima básica anual" : "Prima neta",
      className: "text-right",
      cell: (item) => (
        <MontoCell
          prima={isVida ? (item.primaBasica ?? 0) : (item.primaNeta ?? item.primaPlaneada)}
          suma={item.sumaAsegurada}
          moneda={item.moneda}
        />
      ),
    },
    {
      header: "Vendedor",
      cell: (item) => (
        <TwoLines
          className="min-w-[8rem] max-w-[11rem]"
          main={item.vendedor || <Dash />}
          sub={item.canal}
        />
      ),
    },
    {
      header: prospectMode ? "Prospecto" : "Registro",
      cell: (item) => <FechaCell value={item.fechaIngreso} />,
    },
    { header: "Cotización", cell: (item) => <FechaCell value={item.fechaCotizacion} /> },
    {
      header: "Cierre",
      cell: (item) => (
        <CierreCell
          fechaCierre={item.fechaCierre}
          dias={prospectMode ? calcDiasProceso(item) : calcDias(item)}
        />
      ),
    },
  ];

  if (onEdit || onDelete || onDetail || onAddCotizacion) {
    columns.push({
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (item) => (
        <GestionActions
          abierta={item.resultadoComercial === "pendiente"}
          onAddCotizacion={onAddCotizacion ? () => onAddCotizacion(item) : undefined}
          onDetail={onDetail ? () => onDetail(item) : undefined}
          onEdit={onEdit ? () => onEdit(item) : undefined}
          onDelete={onDelete ? () => onDelete(item.id) : undefined}
        />
      ),
    });
  }

  return (
    <DataTable
      data={rows}
      columns={columns}
      isLoading={isLoading}
      onRowClick={onDetail}
      emptyMessage="No hay gestiones con estos filtros"
      emptyDescription="Prueba con otro periodo o restablece los filtros."
      footer={footer}
    />
  );
};
