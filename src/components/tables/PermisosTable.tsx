import {
  PERMISO_STATUS_LABELS,
  PERMISO_TIPO_LABELS,
  PermisoLaboral,
  PermisoStatus,
} from "../../types/models";
import { DataTable, Column } from "./DataTable";
import { formatDate } from "../../utils/dates";
import { RowActions } from "./RowActions";
import { TwoLines } from "./gestionCells";
import { StatusText, type StatusGlyphKind, type StatusTone } from "../ui/StatusText";

const STATUS_MARK: Record<PermisoStatus, { kind: StatusGlyphKind; tone: StatusTone }> = {
  [PermisoStatus.SOLICITADO]: { kind: "half", tone: "info" },
  [PermisoStatus.APROBADO]: { kind: "full", tone: "positive" },
  [PermisoStatus.RECHAZADO]: { kind: "square", tone: "negative" },
  [PermisoStatus.CANCELADO]: { kind: "triangle", tone: "critical" },
};

interface PermisosTableProps {
  data: PermisoLaboral[];
  isLoading?: boolean;
  onEdit?: (permiso: PermisoLaboral) => void;
  onDelete?: (id: string) => void;
}

export const PermisosTable = ({
  data,
  isLoading,
  onEdit,
  onDelete,
}: PermisosTableProps) => {
  const columns: Column<PermisoLaboral>[] = [
    {
      header: "Empleado",
      cell: (permiso) => (
        <TwoLines
          main={permiso.empleado}
          sub={permiso.departamento || undefined}
        />
      ),
    },
    { header: "Tipo", cell: (permiso) => PERMISO_TIPO_LABELS[permiso.tipo] ?? permiso.tipo },
    {
      header: "Fechas",
      className: "whitespace-nowrap",
      cell: (permiso) =>
        permiso.fechaInicio === permiso.fechaFin
          ? formatDate(permiso.fechaInicio)
          : `${formatDate(permiso.fechaInicio)} – ${formatDate(permiso.fechaFin)}`,
    },
    {
      header: "Días",
      className: "text-right tabular-nums",
      cell: (permiso) => permiso.dias,
    },
    {
      header: "Status",
      cell: (permiso) => (
        <StatusText {...STATUS_MARK[permiso.status]}>
          {PERMISO_STATUS_LABELS[permiso.status]}
        </StatusText>
      ),
    },
  ];

  if (onEdit || onDelete) {
    columns.push({
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (permiso) => (
        <RowActions
          onEdit={onEdit ? () => onEdit(permiso) : undefined}
          onDelete={onDelete ? () => onDelete(permiso.id) : undefined}
        />
      ),
    });
  }

  return (
    <DataTable
      data={data}
      columns={columns}
      isLoading={isLoading}
      emptyMessage="No hay solicitudes"
      emptyDescription="Las solicitudes de permisos y vacaciones aparecerán aquí."
    />
  );
};
