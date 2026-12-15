import { FileSpreadsheet } from "lucide-react";
import { useMemo } from "react";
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
import { Section } from "../ui/Section";
import { buttonStyles, tableStyles } from "../ui/styles";

interface Props<T extends WorkflowRecord> {
  data: T[];
  amountLabel: string;
  getAmount: (item: T) => number;
  /** Título del listado y del Excel descargado. */
  title?: string;
}

// Filas del listado por página del PDF (cada página es una imagen escalada).
const PDF_ROWS_PER_PAGE = 16;
const PDF_MAX_ROWS = 440;
// Más ancho que el resto del PDF para que entren todas las columnas.
const PDF_LISTING_WIDTH = 1500;

const rowClass = (kind: RowKind) =>
  clsx(
    "text-slate-800",
    kind === "subtotal" && "bg-slate-50 font-semibold",
    kind === "total" && "bg-slate-100 font-semibold",
  );

const tableClass =
  "w-full border-collapse text-left text-[13px] leading-[18px] [&>tbody>tr:last-child>td]:border-b-0";
const td = "border-b border-slate-100 px-3 py-1.5 first:pl-4 last:pr-4";
const num = clsx(td, "whitespace-nowrap text-right tabular-nums");
const thNum = clsx(tableStyles.th, "!text-right");

const SummaryTableView = ({ table, hasUsd, amountLabel }: { table: SummaryTable; hasUsd: boolean; amountLabel: string }) => (
  <Section title={table.title} bodyClassName="p-0" data-pdf-page-section>
    <div className="overflow-x-auto">
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={tableStyles.th}>Concepto</th>
            {hasUsd ? (
              <>
                <th className={thNum}>No. L</th>
                <th className={thNum}>{amountLabel} L</th>
                <th className={thNum}>No. $</th>
                <th className={thNum}>{amountLabel} $</th>
              </>
            ) : (
              <>
                <th className={thNum}>No.</th>
                <th className={thNum}>{amountLabel}</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => {
            const { countL, amountL, countD, amountD } = row.totals;
            return (
              <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                <td className={td}>{row.label}</td>
                <td className={num}>{countL}</td>
                <td className={num}>{formatCurrency(amountL, "L")}</td>
                {hasUsd && (
                  <>
                    <td className={num}>{countD}</td>
                    <td className={num}>{formatCurrency(amountD, "$")}</td>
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

const ListingTable = ({
  rows,
  columns,
  wrap = false,
}: {
  rows: ListingRow[];
  columns: ListingColumn[];
  /** Parte los textos en varias líneas para que quepan todas las columnas (PDF). */
  wrap?: boolean;
}) => (
  <table className="w-full border-collapse text-[12px] leading-4">
    <thead className="sticky top-0 z-10">
      <tr>
        {columns.map((column) => (
          <th
            key={column.key}
            className={clsx(
              "h-9 border-b border-slate-200 bg-slate-100 px-2 font-semibold text-slate-700 first:pl-4 last:pr-4",
              column.kind === "money" ? "text-right" : column.kind === "number" ? "text-center" : "text-left",
              !wrap && "whitespace-nowrap",
            )}
          >
            {column.label}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.index} className="border-b border-slate-100 text-slate-800 last:border-b-0 hover:bg-slate-50">
          {columns.map((column) => (
            <td
              key={column.key}
              title={column.wide ? String(row[column.key] ?? "") : undefined}
              className={clsx(
                "px-2 py-1.5 align-top first:pl-4 last:pr-4",
                column.kind === "money" && "whitespace-nowrap text-right tabular-nums",
                column.kind === "number" && "text-center tabular-nums",
                column.kind === "date" && "whitespace-nowrap",
                !wrap &&
                  (column.wide ? "min-w-[180px] max-w-[260px]" : column.kind === "text" && "whitespace-nowrap"),
                !wrap && column.key === "observaciones" && "truncate",
                column.key === "poliza" && "whitespace-nowrap",
              )}
            >
              {wrap && column.key === "observaciones" ? (
                <span className="line-clamp-2">{cellValue(row, column)}</span>
              ) : (
                cellValue(row, column)
              )}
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
    return <EmptyState title="Sin datos detallados" subtitle="No se encontraron registros para los filtros seleccionados." />;
  }

  const { hasUsd, listing, listingColumns, summaryTables, reasonRows, reasonTotal, conversionTables } = model;
  const pdfRows = listing.slice(0, PDF_MAX_ROWS);
  const pdfPages = Array.from({ length: Math.ceil(pdfRows.length / PDF_ROWS_PER_PAGE) }, (_, page) =>
    pdfRows.slice(page * PDF_ROWS_PER_PAGE, (page + 1) * PDF_ROWS_PER_PAGE),
  );

  return (
    <div className="space-y-4">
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
          className={buttonStyles.secondary}
        >
          <FileSpreadsheet size={15} />
          Descargar Excel
        </button>
      </div>

      {/* Cuadros resumen del Excel: estatus, canal, ramo, producto y compañía, con sus sumas. */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {summaryTables.map((table) => (
          <SummaryTableView key={table.title} table={table} hasUsd={hasUsd} amountLabel={amountLabel} />
        ))}
      </div>

      {/* Listado en pantalla (una sola tabla con scroll). */}
      <Section title={title} count={listing.length} bodyClassName="max-h-[560px] overflow-auto" data-pdf-exclude>
        <ListingTable rows={listing} columns={listingColumns} />
      </Section>

      {/* Listado para el PDF: en páginas para que cada una se lea completa. */}
      {pdfPages.map((rows, page) => (
        <Section
          key={`pdf-${page}`}
          title={`${title} (${page + 1}/${pdfPages.length})`}
          className="!hidden"
          style={{ width: PDF_LISTING_WIDTH }}
          bodyClassName="p-0"
          data-pdf-page-section
          data-pdf-only
        >
          <ListingTable rows={rows} columns={listingColumns} wrap />
          {page === pdfPages.length - 1 && listing.length > PDF_MAX_ROWS && (
            <p className="border-t border-slate-200 px-4 py-3 text-[12px] text-slate-500">
              Se muestran {PDF_MAX_ROWS} de {listing.length} registros. Usa "Descargar Excel" para el listado completo.
            </p>
          )}
        </Section>
      ))}

      {reasonRows.length > 0 && (
        <Section title="Motivos de pérdida y cancelación" bodyClassName="overflow-x-auto p-0" data-pdf-page-section>
          <table className={tableClass}>
            <thead>
              <tr><th className={tableStyles.th}>Motivo</th><th className={thNum}>Cantidad</th><th className={thNum}>Porcentaje</th></tr>
            </thead>
            <tbody>
              {reasonRows.map((row) => (
                <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                  <td className={td}>{row.label}</td>
                  <td className={num}>{row.count}</td>
                  <td className={num}>{percent(row.count, reasonTotal)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {conversionTables.map((table) => (
          <Section key={table.title} title={table.title} bodyClassName="overflow-x-auto p-0" data-pdf-page-section>
            <table className={tableClass}>
              <thead>
                <tr><th className={tableStyles.th}>Concepto</th><th className={thNum}>Cotizados</th><th className={thNum}>Cerrados</th><th className={thNum}>Conversión</th></tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={`${row.kind}-${row.label}`} className={rowClass(row.kind)}>
                    <td className={td}>{row.label}</td>
                    <td className={num}>{row.quoted}</td>
                    <td className={num}>{row.won}</td>
                    <td className={num}>{percent(row.won, row.quoted)}%</td>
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
