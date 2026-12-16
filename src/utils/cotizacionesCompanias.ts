import { format } from "date-fns";
import * as XLSX from "xlsx";
import type { CotizacionCompania, CotizacionEstado } from "../types/models";
import { formatDate } from "./dates";

export interface ResumenCompania {
  compania: string;
  prospectos: number;
  cotizaciones: number;
  enCurso: number;
  aceptadas: number;
  noElegidas: number;
  declinadas: number;
  /** Aceptadas sobre el total de cotizaciones, en %. */
  aceptacion: number;
  primaL: number;
  primaD: number;
}

const EN_CURSO: CotizacionEstado[] = ["Solicitada", "En revisión interna", "Enviada al cliente"];

/**
 * Cifras de un grupo de cotizaciones. Una misma persona cotizada en dos
 * gestiones cuenta como un prospecto y dos cotizaciones.
 */
export const resumir = (items: CotizacionCompania[], compania = ""): ResumenCompania => {
  const contar = (...estados: CotizacionEstado[]) =>
    items.filter((item) => estados.includes(item.estado)).length;
  const prima = (moneda: string) =>
    items.filter((item) => item.moneda === moneda).reduce((sum, item) => sum + (item.prima ?? 0), 0);
  const aceptadas = contar("Aceptada");
  return {
    compania,
    prospectos: new Set(items.map((item) => item.asegurado.trim().toLowerCase())).size,
    cotizaciones: items.length,
    enCurso: contar(...EN_CURSO),
    aceptadas,
    noElegidas: contar("No elegida", "Rechazada"),
    declinadas: contar("Declinada por la compañía"),
    aceptacion: items.length ? Math.round((aceptadas / items.length) * 100) : 0,
    primaL: prima("L"),
    primaD: prima("$"),
  };
};

export const resumirPorCompania = (items: CotizacionCompania[]): ResumenCompania[] => {
  const grupos = new Map<string, CotizacionCompania[]>();
  for (const item of items) {
    grupos.set(item.compania, [...(grupos.get(item.compania) ?? []), item]);
  }
  return Array.from(grupos, ([compania, grupo]) => resumir(grupo, compania)).sort(
    (a, b) => b.cotizaciones - a.cotizaciones || a.compania.localeCompare(b.compania),
  );
};

export const periodoLabel = (from: string, to: string) => {
  if (from && to) return `Del ${formatDate(from)} al ${formatDate(to)}`;
  if (from) return `Desde el ${formatDate(from)}`;
  if (to) return `Hasta el ${formatDate(to)}`;
  return "Todo el historial";
};

const RESUMEN_HEADERS = [
  "Compañía",
  "Prospectos",
  "Cotizaciones",
  "En curso",
  "Aceptadas",
  "No elegidas",
  "Declinadas",
  "% Aceptación",
  "Prima cotizada (L)",
  "Prima cotizada ($)",
];

const filaResumen = (r: ResumenCompania) => [
  r.compania,
  r.prospectos,
  r.cotizaciones,
  r.enCurso,
  r.aceptadas,
  r.noElegidas,
  r.declinadas,
  r.aceptacion,
  r.primaL,
  r.primaD,
];

const nombreArchivo = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

const hoja = (rows: (string | number)[][], widths: number[], moneyColumns: number[], firstRow: number) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  for (let r = firstRow; r < rows.length; r++) {
    for (const c of moneyColumns) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell?.t === "n") cell.z = "#,##0.00";
    }
  }
  return ws;
};

/**
 * Libro de cotizaciones. Con `compania` es el que se le envía a esa compañía:
 * solo sus filas, sin vendedor, línea ni nada de las demás.
 */
export const buildCotizacionesWorkbook = (
  items: CotizacionCompania[],
  { periodo, compania }: { periodo: string; compania?: string },
) => {
  const filas = compania ? items.filter((item) => item.compania === compania) : items;
  const resumen = resumirPorCompania(filas);
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    hoja(
      [
        [compania ? `Cotizaciones con ${compania}` : "Cotizaciones por compañía"],
        [periodo],
        [],
        RESUMEN_HEADERS,
        ...resumen.map(filaResumen),
      ],
      [26, 12, 13, 10, 11, 12, 12, 13, 18, 18],
      [8, 9],
      4,
    ),
    "Resumen",
  );

  const interno = <T,>(...values: T[]) => (compania ? [] : values);
  const montoColumn = compania ? 6 : 7;
  XLSX.utils.book_append_sheet(
    wb,
    hoja(
      [
        [
          "Fecha",
          ...interno("Compañía"),
          "Prospecto",
          "Producto",
          "Tipo de cotización",
          "Estado",
          "Moneda",
          "Suma asegurada",
          "Prima",
          ...interno("Línea", "Vendedor", "Status de la gestión"),
        ],
        ...filas.map((item) => [
          formatDate(item.fechaCotizacion),
          ...interno(item.compania),
          item.asegurado,
          item.producto,
          item.tipoCotizacion ?? "",
          item.estado,
          item.moneda,
          item.sumaAsegurada ?? "",
          item.prima ?? "",
          ...interno(item.linea, item.vendedor, item.statusGestion),
        ]),
      ],
      [12, ...interno(24), 32, 28, 18, 26, 9, 18, 16, ...interno(18, 24, 30)],
      [montoColumn, montoColumn + 1],
      1,
    ),
    "Detalle",
  );
  return wb;
};

export const exportCotizacionesCompanias = (
  items: CotizacionCompania[],
  options: { periodo: string; compania?: string },
) => {
  const sufijo = options.compania ? nombreArchivo(options.compania) : "por-compania";
  XLSX.writeFile(
    buildCotizacionesWorkbook(items, options),
    `cotizaciones_${sufijo}_${format(new Date(), "yyyy-MM-dd")}.xlsx`,
  );
};
