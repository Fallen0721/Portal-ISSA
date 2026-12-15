import { ReactNode } from "react";
import { clsx } from "clsx";
import { EmptyNotice } from "../ui/EmptyNotice";
import { surface, tableStyles } from "../ui/styles";

export interface Column<T> {
  header: string;
  accessorKey?: keyof T;
  cell?: (item: T) => ReactNode;
  className?: string;
  /** Fija la columna al borde derecho (p. ej. Acciones) para que siga visible
   *  aunque la tabla necesite scroll horizontal. */
  stickyEnd?: boolean;
}

const STICKY_END = "sticky right-0 border-l border-l-slate-100";

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  isLoading?: boolean;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  emptyDescription?: string;
  footer?: ReactNode;
}

export const DataTable = <T extends { id: string | number }>({
  data,
  columns,
  isLoading,
  onRowClick,
  emptyMessage = "No se encontraron datos",
  emptyDescription,
  footer,
}: DataTableProps<T>) => {
  if (isLoading) {
    return (
      <div className={clsx(surface, "overflow-hidden")} aria-busy="true" aria-label="Cargando datos">
        <div className="h-9 border-b border-slate-200 bg-slate-100" />
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex h-12 items-center border-b border-slate-100 px-4 last:border-b-0">
            <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className={surface}>
        <EmptyNotice title={emptyMessage} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className={clsx(surface, "overflow-hidden")}>
      <div className={tableStyles.wrapper}>
        <table className={tableStyles.table}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.header}
                  scope="col"
                  className={clsx(tableStyles.th, col.stickyEnd && clsx(STICKY_END, "bg-slate-100"), col.className)}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr
                key={item.id}
                className={clsx("group", tableStyles.row, onRowClick && "cursor-pointer")}
                onClick={onRowClick ? () => onRowClick(item) : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.header}
                    className={clsx(
                      tableStyles.td,
                      col.stickyEnd && clsx(STICKY_END, "bg-white transition-colors group-hover:bg-slate-50"),
                      col.className,
                    )}
                  >
                    {col.cell ? col.cell(item) : col.accessorKey ? String(item[col.accessorKey]) : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
};
