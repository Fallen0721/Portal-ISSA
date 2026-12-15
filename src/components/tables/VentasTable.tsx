import { useEffect } from "react";
import { Venta } from "../../types/models";
import { calcDiasProceso } from "../../utils/commercialWorkflow";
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

interface VentasTableProps {
  data: Venta[];
  isLoading?: boolean;
  onEdit?: (venta: Venta) => void;
  onDelete?: (id: string) => void;
  onDetail?: (venta: Venta) => void;
  /** Cotizar el mismo prospecto con otra compañía. */
  onAddCotizacion?: (venta: Venta) => void;
}

export const VentasTable = ({
  data,
  isLoading,
  onEdit,
  onDelete,
  onDetail,
  onAddCotizacion,
}: VentasTableProps) => {
  const { rows, footer, resetPage } = usePagedRows(data);

  useEffect(resetPage, [data.length]);

  const columns: Column<Venta>[] = [
    {
      header: "Asegurado",
      cell: (venta) => (
        <AseguradoCell
          nombre={venta.asegurado}
          sub={[venta.no, venta.tipo].filter(Boolean).join(" · ")}
        />
      ),
    },
    {
      header: "Producto",
      cell: (venta) => <ProductoCell producto={venta.producto} compania={venta.compania} />,
    },
    { header: "Status", cell: (venta) => <StatusCell item={venta} /> },
    {
      header: "Prima neta",
      className: "text-right",
      cell: (venta) => (
        <MontoCell prima={venta.primaNetaAnual} suma={venta.sumaAsegurada} moneda={venta.moneda} />
      ),
    },
    {
      header: "Vendedor",
      cell: (venta) => (
        <TwoLines
          className="min-w-[8rem] max-w-[11rem]"
          main={venta.vendedor || <Dash />}
          sub={venta.canal}
        />
      ),
    },
    { header: "Prospecto", cell: (venta) => <FechaCell value={venta.fechaIngreso} /> },
    { header: "Cotización", cell: (venta) => <FechaCell value={venta.fechaCotizacion} /> },
    {
      header: "Cierre",
      cell: (venta) => <CierreCell fechaCierre={venta.fechaCierre} dias={calcDiasProceso(venta)} />,
    },
  ];

  if (onEdit || onDelete || onDetail || onAddCotizacion) {
    columns.push({
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (venta) => (
        <GestionActions
          abierta={venta.resultadoComercial === "pendiente"}
          onAddCotizacion={onAddCotizacion ? () => onAddCotizacion(venta) : undefined}
          onDetail={onDetail ? () => onDetail(venta) : undefined}
          onEdit={onEdit ? () => onEdit(venta) : undefined}
          onDelete={onDelete ? () => onDelete(venta.id) : undefined}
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
