import { FileSpreadsheet, FileText } from "lucide-react";
import { useMemo, type HTMLAttributes } from "react";
import { clsx } from "clsx";
import { formatCurrency } from "../../utils/format";
import { formatDate } from "../../utils/dates";
import {
  buildDetailedSummary,
  ListingColumn,
  ListingRow,
  percent,
  RowKind,
  SummaryTable,
  WorkflowRecord,
} from "../../utils/detailedSummary";
import { exportDetailedSummaryExcel } from "../../utils/exportDetailedSummaryExcel";
import { EmptyState } from "../dashboard/EmptyState";

interface Props<T extends WorkflowRecord> {
  data: T[];
  amountLabel: string;
  getAmount: (item: T) => number;
  /** Título del listado y del Excel descargado. */
  title?: string;
}

// Filas del listado por página del PDF (cada página es una imagen escalada).
const PDF_ROWS_PER_PAGE = 22;
const PDF_MAX_ROWS = 440;

const rowClass = (kind: RowKind) =>
  clsx(
    "border-t border-slate-100",
    kind === "subtotal" && "bg-slate-50 font-semibold text-slate-700",
    kind === "total" && "border-t-2 border-slate-300 bg-primary/5 font-bold text-slate-900",
  );

const Section = ({ title, children, className, ...rest }: HTMLAttributes<HTMLElement> & { title: string }) => (
  <section className={clsx("overflow-hidden rounded-lg border border-slate-200 bg-white", className)} data-pdf-page-section {...rest}>
    <h3 className="border-b bg-slate-50 px-5 py-3 text-sm font-bold uppercase text-slate-800">{title}</h3>
    {children}
  </section>
);

const SummaryTableView = ({ table, hasUsd, amountLabel }: { table: SummaryTable; hasUsd: boolean; amountLabel: string }) => (
  <Section title={table.title}>
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
          <tr>
            <th className="px-4 py-2.5 text-left">Concepto</th>
            {hasUsd ? (
              <>
                <th className="px-2 text-center">No. L</th>
                <th className="px-2 text-right">{amountLabel} L</th>
                <th className="px-2 text-center">No. $</th>
                <th className="px-4 text-right">{amountLabel} $</th>
              </>
            ) : (
              <>
                <th className="px-2 text-center">No.</th>
                <th className="px-4 text-right">{amountLabel}</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => {
            const { countL, amountL, countD, amountD } = row.totals;
            return (
              <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                <td className="px-4 py-2">{row.label}</td>
                <td className="px-2 text-center tabular-nums">{countL}</td>
                <td className={clsx("text-right tabular-nums", hasUsd ? "px-2" : "px-4")}>{formatCurrency(amountL, "L")}</td>
                {hasUsd && (
                  <>
                    <td className="px-2 text-center tabular-nums">{countD}</td>
                    <td className="px-4 text-right tabular-nums">{formatCurrency(amountD, "$")}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </Section>
);

const cellValue = (row: ListingRow, column: ListingColumn) => {
  const value = row[column.key];
  if (column.kind === "date") return value ? formatDate(value as string) : "—";
  if (column.kind === "money") return formatCurrency(Number(value) || 0, row.moneda);
  if (value === null || value === "") return "—";
  return String(value);
};

const ListingTable = ({ rows, columns }: { rows: ListingRow[]; columns: ListingColumn[] }) => (
  <table className="w-full text-xs">
    <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] uppercase text-slate-600">
      <tr>
        {columns.map((column) => (
          <th
            key={column.key}
            className={clsx(
              "whitespace-nowrap px-2 py-2",
              column.kind === "money" ? "text-right" : column.kind === "number" ? "text-center" : "text-left",
            )}
          >
            {column.label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.index} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/60">
          {columns.map((column) => (
            <td
              key={column.key}
              title={column.wide ? String(row[column.key] ?? "") : undefined}
              className={clsx(
                "px-2 py-1.5 align-top",
                column.kind === "money" && "whitespace-nowrap text-right tabular-nums",
                column.kind === "number" && "text-center tabular-nums",
                column.kind === "date" && "whitespace-nowrap",
                column.wide ? "min-w-[180px] max-w-[260px]" : column.kind === "text" && "whitespace-nowrap",
                column.key === "observaciones" && "truncate",
              )}
            >
              {cellValue(row, column)}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

export function WorkflowDetailedSummary<T extends WorkflowRecord>({
  data,
  amountLabel,
  getAmount,
  title = "Ventas ingresadas",
}: Props<T>) {
  const model = useMemo(() => buildDetailedSummary(data, getAmount, amountLabel), [data, getAmount, amountLabel]);

  if (!data.length) {
    return <EmptyState icon={FileText} title="Sin datos detallados" subtitle="No se encontraron registros para los filtros seleccionados." />;
  }

  const { hasUsd, listing, listingColumns, summaryTables, reasonRows, reasonTotal, conversionTables } = model;
  const pdfRows = listing.slice(0, PDF_MAX_ROWS);
  const pdfPages = Array.from({ length: Math.ceil(pdfRows.length / PDF_ROWS_PER_PAGE) }, (_, page) =>
    pdfRows.slice(page * PDF_ROWS_PER_PAGE, (page + 1) * PDF_ROWS_PER_PAGE),
  );

  return (
    <div className="space-y-8">
      <div className="flex justify-end" data-pdf-exclude>
        <button
          type="button"
          onClick={() =>
            exportDetailedSummaryExcel(model, {
              title,
              amountLabel,
              filename: title.toLowerCase().replace(/\s+/g, "_"),
            })
          }
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
        >
          <FileSpreadsheet size={16} />
          Descargar Excel
        </button>
      </div>

      {/* Cuadros resumen del Excel: estatus, canal, ramo, producto y compañía, con sus sumas. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {summaryTables.map((table) => (
          <SummaryTableView key={table.title} table={table} hasUsd={hasUsd} amountLabel={amountLabel} />
        ))}
      </div>

      {/* Listado en pantalla (una sola tabla con scroll). */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-pdf-exclude>
        <h3 className="flex items-center justify-between border-b bg-slate-50 px-5 py-3 text-sm font-bold uppercase text-slate-800">
          <span>{title}</span>
          <span className="text-xs font-medium normal-case text-slate-500">{listing.length} registros</span>
        </h3>
        <div className="max-h-[560px] overflow-auto">
          <ListingTable rows={listing} columns={listingColumns} />
        </div>
      </section>

      {/* Listado para el PDF: en páginas para que cada una se lea completa. */}
      {pdfPages.map((rows, page) => (
        <Section
          key={`pdf-${page}`}
          title={`${title} (${page + 1}/${pdfPages.length})`}
          className="hidden"
          data-pdf-only
        >
          <ListingTable rows={rows} columns={listingColumns} />
          {page === pdfPages.length - 1 && listing.length > PDF_MAX_ROWS && (
            <p className="border-t px-4 py-3 text-xs text-slate-500">
              Se muestran {PDF_MAX_ROWS} de {listing.length} registros. Usa "Descargar Excel" para el listado completo.
            </p>
          )}
        </Section>
      ))}

      {reasonRows.length > 0 && (
        <Section title="Motivos de pérdida y cancelación">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr><th className="px-4 py-2.5 text-left">Motivo</th><th>Cantidad</th><th>Porcentaje</th></tr>
            </thead>
            <tbody>
              {reasonRows.map((row) => (
                <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                  <td className="px-4 py-2">{row.label}</td>
                  <td className="text-center tabular-nums">{row.count}</td>
                  <td className="text-center tabular-nums">{percent(row.count, reasonTotal)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {conversionTables.map((table) => (
          <Section key={table.title} title={table.title}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr><th className="px-4 py-2.5 text-left">Concepto</th><th>Cotizados</th><th>Cerrados</th><th>Conversión</th></tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                    <td className="px-4 py-2">{row.label}</td>
                    <td className="text-center tabular-nums">{row.quoted}</td>
                    <td className="text-center tabular-nums">{row.won}</td>
                    <td className="text-center tabular-nums">{percent(row.won, row.quoted)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        ))}
      </div>
    </div>
  );
}
