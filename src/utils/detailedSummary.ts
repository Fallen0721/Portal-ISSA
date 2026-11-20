import { ALIANZA_TIPO_OPTIONS, AlianzaTipo, CurrencyCode, ResultadoComercial } from "../types/models";
import { calcDiasProceso, isCotizada, productoLabel, RESULT_LABELS } from "./commercialWorkflow";
import { toLocalDate } from "./dates";

// Cálculos del "Resumen Detallado" (formato del Excel "Ventas Ingresadas"):
// listado de gestiones + cuadros por estatus, canal, ramo, producto y compañía
// con sus sumas. Lo usan la vista en pantalla y la descarga a Excel.

export type WorkflowRecord = {
  no?: string | null;
  fechaIngreso: string;
  fechaCotizacion?: string | null;
  fechaCierre?: string | null;
  asegurado: string;
  tipo: string;
  producto: string;
  ramo?: string;
  compania: string;
  status: string;
  resultadoComercial: ResultadoComercial;
  moneda: CurrencyCode;
  sumaAsegurada: number;
  vendedor: string;
  agente?: string | null;
  oficialNegocios?: string;
  canal: string;
  alianza?: string | null;
  alianzaTipo?: AlianzaTipo | null;
  observaciones?: string;
  motivoPerdida?: string | null;
  motivoCancelacion?: string | null;
};

export type Totals = { countL: number; amountL: number; countD: number; amountD: number };
export type RowKind = "row" | "subtotal" | "total";
export type SummaryRow = { label: string; totals: Totals; kind: RowKind };
export type SummaryTable = { title: string; rows: SummaryRow[] };

export type CountRow = { label: string; count: number; kind: RowKind };
export type ConversionRow = { label: string; quoted: number; won: number; kind: RowKind };
export type ConversionTable = { title: string; rows: ConversionRow[] };

export type ListingRow = {
  index: number;
  fechaProspecto: string | null;
  fechaIngreso: string | null;
  fechaCierre: string | null;
  dias: number | null;
  poliza: string;
  asegurado: string;
  tipo: string;
  producto: string;
  ramo: string;
  compania: string;
  status: string;
  moneda: CurrencyCode;
  suma: number;
  prima: number;
  vendedor: string;
  agente: string;
  oficial: string;
  canal: string;
  alianza: string;
  observaciones: string;
};

export type ListingColumn = {
  key: Exclude<keyof ListingRow, "moneda">;
  label: string;
  kind: "text" | "date" | "money" | "number";
  /** Se oculta cuando ninguna fila tiene valor (ramo, agente, alianza...). */
  optional?: boolean;
  wide?: boolean;
};

const RESULT_ORDER: ResultadoComercial[] = ["pendiente", "ganada", "perdida", "cancelada"];
const ALIANZA_LABELS = new Map(ALIANZA_TIPO_OPTIONS.map((option) => [option.value, option.label]));

const text = (value: string | null | undefined) => value?.trim() ?? "";

const totalsOf = <T extends WorkflowRecord>(items: T[], getAmount: (item: T) => number): Totals => {
  const totals: Totals = { countL: 0, amountL: 0, countD: 0, amountD: 0 };
  for (const item of items) {
    const amount = Number(getAmount(item)) || 0;
    if (item.moneda === "$") {
      totals.countD += 1;
      totals.amountD += amount;
    } else {
      totals.countL += 1;
      totals.amountL += amount;
    }
  }
  return totals;
};

/** Agrupa y ordena por cantidad (desc) y luego por nombre. */
const groupBy = <T,>(items: T[], getKey: (item: T) => string, fallback: string) => {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item).trim() || fallback;
    const bucket = map.get(key);
    if (bucket) bucket.push(item);
    else map.set(key, [item]);
  }
  return Array.from(map.entries()).sort(
    ([a, itemsA], [b, itemsB]) => itemsB.length - itemsA.length || a.localeCompare(b),
  );
};

const groupedTable = <T extends WorkflowRecord>(
  title: string,
  items: T[],
  getKey: (item: T) => string,
  fallback: string,
  getAmount: (item: T) => number,
): SummaryTable => ({
  title,
  rows: [
    ...groupBy(items, getKey, fallback).map(([label, group]) => ({
      label,
      totals: totalsOf(group, getAmount),
      kind: "row" as const,
    })),
    { label: "Total", totals: totalsOf(items, getAmount), kind: "total" },
  ],
});

/** Estatus agrupados por resultado (como el Excel: activas / no tomadas), con suma por grupo y gran total. */
const statusTable = <T extends WorkflowRecord>(data: T[], getAmount: (item: T) => number): SummaryTable => {
  const rows: SummaryRow[] = [];
  for (const resultado of RESULT_ORDER) {
    const items = data.filter((item) => item.resultadoComercial === resultado);
    if (!items.length) continue;
    const groups = groupBy(items, (item) => item.status, "Sin status");
    for (const [label, group] of groups) {
      rows.push({ label: `${RESULT_LABELS[resultado]} · ${label}`, totals: totalsOf(group, getAmount), kind: "row" });
    }
    if (groups.length > 1) {
      rows.push({ label: `Suma ${RESULT_LABELS[resultado].toLowerCase()}`, totals: totalsOf(items, getAmount), kind: "subtotal" });
    }
  }
  rows.push({ label: "Gran total", totals: totalsOf(data, getAmount), kind: "total" });
  return { title: "Producción por estatus", rows };
};

const conversionTable = <T extends WorkflowRecord>(
  title: string,
  data: T[],
  getKey: (item: T) => string,
  fallback: string,
): ConversionTable => {
  const row = (label: string, items: T[], kind: RowKind): ConversionRow => ({
    label,
    quoted: items.filter(isCotizada).length,
    won: items.filter((item) => item.status === "Cerrado").length,
    kind,
  });
  return {
    title,
    rows: [
      ...groupBy(data, getKey, fallback).map(([label, items]) => row(label, items, "row")),
      row("Total", data, "total"),
    ],
  };
};

const alianzaLabel = (item: WorkflowRecord) =>
  [item.alianzaTipo ? ALIANZA_LABELS.get(item.alianzaTipo) ?? item.alianzaTipo : "", text(item.alianza)]
    .filter(Boolean)
    .join(" · ");

const LISTING_COLUMNS: ListingColumn[] = [
  { key: "index", label: "No.", kind: "number" },
  { key: "fechaProspecto", label: "Fecha prospecto", kind: "date" },
  { key: "fechaIngreso", label: "Fecha ingreso", kind: "date" },
  { key: "fechaCierre", label: "Fecha cierre", kind: "date" },
  { key: "dias", label: "Días en proceso", kind: "number" },
  { key: "poliza", label: "No. póliza", kind: "text" },
  { key: "asegurado", label: "Asegurado", kind: "text", wide: true },
  { key: "tipo", label: "Tipo", kind: "text" },
  { key: "producto", label: "Producto", kind: "text" },
  { key: "ramo", label: "Ramo", kind: "text", optional: true },
  { key: "compania", label: "Compañía", kind: "text" },
  { key: "status", label: "Estatus", kind: "text" },
  { key: "suma", label: "Suma asegurada", kind: "money" },
  { key: "prima", label: "Prima", kind: "money" },
  { key: "vendedor", label: "Vendedor", kind: "text" },
  { key: "agente", label: "Agente", kind: "text", optional: true },
  { key: "oficial", label: "Oficial de negocios", kind: "text", optional: true },
  { key: "canal", label: "Canal", kind: "text" },
  { key: "alianza", label: "Alianza", kind: "text", optional: true },
  { key: "observaciones", label: "Observaciones", kind: "text", wide: true, optional: true },
];

export const buildDetailedSummary = <T extends WorkflowRecord>(
  data: T[],
  getAmount: (item: T) => number,
  amountLabel: string,
) => {
  const hasUsd = data.some((item) => item.moneda === "$");

  const listing: ListingRow[] = [...data]
    .sort((a, b) => toLocalDate(a.fechaIngreso).getTime() - toLocalDate(b.fechaIngreso).getTime())
    .map((item, position) => ({
      index: position + 1,
      fechaProspecto: item.fechaIngreso || null,
      fechaIngreso: item.fechaCotizacion ?? null,
      fechaCierre: item.fechaCierre ?? null,
      dias: calcDiasProceso(item),
      poliza: text(item.no),
      asegurado: text(item.asegurado),
      tipo: text(item.tipo),
      producto: productoLabel(item.producto),
      ramo: text(item.ramo),
      compania: text(item.compania),
      status: text(item.status),
      moneda: item.moneda,
      suma: Number(item.sumaAsegurada) || 0,
      prima: Number(getAmount(item)) || 0,
      vendedor: text(item.vendedor),
      agente: text(item.agente),
      oficial: text(item.oficialNegocios),
      canal: text(item.canal),
      alianza: alianzaLabel(item),
      observaciones: text(item.observaciones),
    }));

  const listingColumns = LISTING_COLUMNS
    .filter((column) => !column.optional || listing.some((row) => row[column.key]))
    .map((column) => (column.key === "prima" ? { ...column, label: amountLabel } : column));

  const hasRamo = data.some((item) => text(item.ramo));
  const summaryTables: SummaryTable[] = [
    statusTable(data, getAmount),
    groupedTable("Producción por canal", data, (item) => item.canal, "Sin canal", getAmount),
    ...(hasRamo ? [groupedTable("Producción por ramo", data, (item) => text(item.ramo), "Sin ramo", getAmount)] : []),
    groupedTable("Producción por producto", data, (item) => productoLabel(item.producto), "Sin producto", getAmount),
    groupedTable("Cotizado por compañía", data.filter(isCotizada), (item) => item.compania, "Sin compañía", getAmount),
  ];

  const reasonRows: CountRow[] = [
    ...groupBy(data.filter((item) => item.resultadoComercial === "perdida"), (item) => text(item.motivoPerdida), "Sin motivo")
      .map(([label, items]) => ({ label: `Pérdida · ${label}`, count: items.length, kind: "row" as const })),
    ...groupBy(data.filter((item) => item.resultadoComercial === "cancelada"), (item) => text(item.motivoCancelacion), "Sin motivo")
      .map(([label, items]) => ({ label: `Cancelación · ${label}`, count: items.length, kind: "row" as const })),
  ];
  const reasonTotal = reasonRows.reduce((sum, row) => sum + row.count, 0);
  if (reasonRows.length) reasonRows.push({ label: "Total", count: reasonTotal, kind: "total" });

  const conversionTables: ConversionTable[] = [
    conversionTable("Conversión por vendedor", data, (item) => item.vendedor, "Sin vendedor"),
    conversionTable("Conversión por producto", data, (item) => productoLabel(item.producto), "Sin producto"),
    conversionTable("Conversión por compañía", data, (item) => item.compania, "Sin compañía"),
    conversionTable("Conversión por canal", data, (item) => item.canal, "Sin canal"),
  ];

  return { hasUsd, listing, listingColumns, summaryTables, reasonRows, reasonTotal, conversionTables };
};

export type DetailedSummaryModel = ReturnType<typeof buildDetailedSummary>;

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
