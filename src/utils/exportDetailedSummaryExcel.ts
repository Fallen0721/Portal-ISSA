import { format } from "date-fns";
import * as XLSX from "xlsx";
import { formatDate } from "./dates";
import { DetailedSummaryModel, percent, SummaryTable } from "./detailedSummary";

type Cell = string | number | null;

// Descarga el Resumen Detallado con la forma de la hoja "Ventas Ingresadas":
// encabezado, listado de gestiones y debajo los cuadros resumen con sus sumas.
export const exportDetailedSummaryExcel = (
  model: DetailedSummaryModel,
  { title, amountLabel, filename }: { title: string; amountLabel: string; filename: string },
) => {
  const { hasUsd, listing, listingColumns, summaryTables, reasonRows, reasonTotal, conversionTables } = model;
  const aoa: Cell[][] = [
    [title.toUpperCase()],
    [`Generado el ${format(new Date(), "dd/MM/yyyy HH:mm")} · ${listing.length} registros`],
    [],
    [...listingColumns.map((column) => column.label), "Moneda"],
  ];

  // Celdas de monto (fila, columna) para darles formato al final.
  const moneyCells: [number, number][] = [];
  const money = (value: number, column: number): Cell => {
    moneyCells.push([aoa.length, column]);
    return Math.round(value * 100) / 100;
  };

  for (const row of listing) {
    aoa.push([
      ...listingColumns.map((column, index): Cell => {
        const value = row[column.key];
        if (column.kind === "date") return value ? formatDate(value as string) : "";
        if (column.kind === "money") return money(Number(value) || 0, index);
        return value ?? "";
      }),
      row.moneda === "$" ? "USD" : "Lps",
    ]);
  }

  const amountHeaders = hasUsd
    ? ["No. L", `${amountLabel} L`, "No. $", `${amountLabel} $`]
    : ["No.", `${amountLabel} (L)`];

  const pushSummary = (table: SummaryTable) => {
    aoa.push([], [], [table.title.toUpperCase()], ["Concepto", ...amountHeaders]);
    for (const row of table.rows) {
      const { countL, amountL, countD, amountD } = row.totals;
      aoa.push([row.label, countL, money(amountL, 2), ...(hasUsd ? [countD, money(amountD, 4)] : [])]);
    }
  };
  summaryTables.forEach(pushSummary);

  if (reasonRows.length) {
    aoa.push([], [], ["MOTIVOS DE PÉRDIDA Y CANCELACIÓN"], ["Motivo", "Cantidad", "Porcentaje"]);
    for (const row of reasonRows) aoa.push([row.label, row.count, `${percent(row.count, reasonTotal)}%`]);
  }

  for (const table of conversionTables) {
    aoa.push([], [], [table.title.toUpperCase()], ["Concepto", "Cotizados", "Cerrados", "Conversión"]);
    for (const row of table.rows) aoa.push([row.label, row.quoted, row.won, `${percent(row.won, row.quoted)}%`]);
  }

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = [
    ...listingColumns.map((column) => ({
      wch: column.wide ? 36 : column.kind === "money" ? 16 : column.kind === "date" ? 13 : column.key === "index" ? 6 : 18,
    })),
    { wch: 8 },
  ];
  // La primera columna también lleva los nombres de los cuadros resumen.
  sheet["!cols"][0] = { wch: 34 };
  for (const [r, c] of moneyCells) {
    const cell = sheet[XLSX.utils.encode_cell({ r, c })];
    if (cell) cell.z = "#,##0.00";
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Resumen detallado");
  XLSX.writeFile(workbook, `${filename}_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
};
