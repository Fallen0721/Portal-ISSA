import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { Prospecto, ResultadoComercial, StatusGestion } from "../types/models";
import { toLocalDate } from "./dates";

export const LOSS_REASONS = {
  comercial: ["Precio", "No respondió", "No interesado", "Decisión pospuesta", "Cobertura/Beneficios", "Compró con competencia", "Requisitos de suscripción", "Otro"],
  personas: ["Precio", "Cobertura/Beneficios", "No respondió", "No interesado", "Decisión pospuesta", "Compró con competencia", "Requisitos médicos", "Requisitos financieros", "Otro"],
  danos: ["Precio", "Cobertura", "Deducible", "No respondió", "No interesado", "Compró con competencia", "Decisión pospuesta", "Otro"],
  fia: ["Precio", "Cobertura/Beneficios", "No respondió", "No interesado", "Decisión pospuesta", "Compró con competencia", "Requisitos médicos", "Requisitos financieros", "Otro"],
  fia_viaje: ["Precio", "Cobertura", "No respondió", "No interesado", "Decisión pospuesta", "Compró con competencia", "Cambio de itinerario", "Otro"],
} as const;

export const CANCELLATION_REASONS = {
  comercial: ["Condición no asegurable", "Información insuficiente", "Documentación incompleta", "Requisitos no completados", "Otro"],
  personas: ["Condición médica no asegurable", "Información insuficiente", "Documentación incompleta", "Requisitos no completados", "Otro"],
  danos: ["Riesgo no asegurable", "Inspección desfavorable", "Documentación incompleta", "Información insuficiente", "Fuera de políticas de suscripción", "Cliente desistió del trámite", "Error en información proporcionada", "Otro"],
  fia: ["Condición médica no asegurable", "Información insuficiente", "Documentación incompleta", "Requisitos no completados", "Otro"],
  fia_viaje: ["Viaje cancelado", "Información insuficiente", "Documentación incompleta", "Otro"],
} as const;

export const RESULT_LABELS: Record<ResultadoComercial, string> = {
  pendiente: "Pendiente",
  ganada: "Ganada",
  perdida: "Perdida",
  cancelada: "Cancelada",
};


/**
 * Status de una venta con la póliza ya emitida: exige número de póliza y
 * vigencia (el servidor aplica la misma regla, ver assertDatosPoliza). "Pago
 * recibido" cuenta como ganada, pero ahí la compañía todavía no emite.
 */
export const requierePoliza = (status?: StatusGestion) =>
  status?.resultado === "ganada" &&
  !/pago/i.test(`${status.etapa ?? ""} ${status.nombre}`) &&
  (Boolean(status.esCierre) || /emisi|final/i.test(status.etapa ?? ""));

// Una gestión en "Cerrado" pasó necesariamente por cotización aunque no tenga
// la fecha registrada; contarla evita conversiones mayores a 100%.
export const isCotizada = (item: { status: string; fechaCotizacion?: string | null }) =>
  Boolean(item.fechaCotizacion) || item.status === "Cerrado";

// ── Prospectos, gestiones y reportería por periodo ──────────────────────────
// Los prospectos tienen su propio módulo; la gestión nace al cotizar. Fechas
// de una gestión:
// - fechaIngreso    → "Fecha de prospecto" (cuándo se registró el prospecto).
// - fechaCotizacion → cuándo pasó a gestión.
// - fechaCierre     → "Fecha de cierre".

export const DATE_LABELS = {
  prospecto: "Fecha de prospecto",
  ingreso: "Fecha de cotización",
  cierre: "Fecha de cierre",
  vigencia: "Vigencia de la póliza",
} as const;

/** Gestión sin fecha de cotización (FIA, que aún no separa sus prospectos). */
export const isProspecto = (item: { status: string; fechaCotizacion?: string | null }) =>
  !isCotizada(item);

const dayKey = (value: string) => format(toLocalDate(value), "yyyy-MM-dd");

/**
 * Días en proceso: desde la fecha de ingreso (paso a gestión) hasta el cierre,
 * o hasta hoy si sigue abierta. `null` mientras es prospecto.
 */
export const calcDiasProceso = (item: {
  fechaCotizacion?: string | null;
  fechaCierre?: string | null;
}): number | null => {
  if (!item.fechaCotizacion) return null;
  const start = startOfDay(toLocalDate(item.fechaCotizacion));
  const end = item.fechaCierre ? startOfDay(toLocalDate(item.fechaCierre)) : startOfDay(new Date());
  return Math.max(0, differenceInCalendarDays(end, start));
};

export const SIN_PRODUCTO = "Sin producto";
export const productoLabel = (producto: string | null | undefined) =>
  producto?.trim() ? producto.trim() : SIN_PRODUCTO;

export type PeriodItem = {
  status: string;
  resultadoComercial: ResultadoComercial;
  fechaIngreso: string;
  fechaCotizacion?: string | null;
  fechaCierre?: string | null;
  producto: string;
  moneda: string;
};

const inRange = (value: string | null | undefined, from: string, to: string) => {
  if (!value) return false;
  if (!from && !to) return true;
  const d = dayKey(value);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
};

/** Prospectos registrados en el periodo. */
export const prospectosEnPeriodo = (prospectos: Prospecto[], from: string, to: string) =>
  prospectos.filter((prospecto) => inRange(prospecto.fechaIngreso, from, to));

/**
 * Separa las gestiones de un periodo según la fecha que corresponde a cada
 * métrica, para que una que entró en meses anteriores y se cerró en este mes
 * cuente en el reporte de este mes:
 * - gestiones: cotizadas en el periodo.
 * - cerradas: status "Cerrado" con fecha de cierre en el periodo.
 * - all: unión de ambas (para gráficas y resúmenes detallados).
 */
export const splitPeriod = <T extends PeriodItem>(items: T[], from: string, to: string) => {
  const gestiones = items.filter(
    (i) => isCotizada(i) && inRange(i.fechaCotizacion ?? i.fechaCierre ?? i.fechaIngreso, from, to),
  );
  const cerradas = items.filter(
    (i) => i.status === "Cerrado" && inRange(i.fechaCierre ?? i.fechaCotizacion ?? i.fechaIngreso, from, to),
  );
  const seen = new Set<T>([...gestiones, ...cerradas]);
  const all = items.filter((i) => seen.has(i));
  // Conversión por cohorte: de las gestiones que ingresaron en el periodo,
  // cuántas ya se cerraron (nunca pasa de 100%).
  const gestionesCerradas = gestiones.filter((i) => i.status === "Cerrado").length;
  return {
    gestiones,
    cerradas,
    all,
    activas: gestiones.filter((i) => i.resultadoComercial === "pendiente"),
    conversion: gestiones.length ? Math.round((gestionesCerradas / gestiones.length) * 100) : 0,
  };
};

export type ProductoBreakdownRow = {
  producto: string;
  prospectos: number;
  gestiones: number;
  cerradas: number;
  conversion: number;
  primaL: number;
  primaD: number;
};

/**
 * Cuadro de reportería por producto (gestiones, cerradas, conversión, prima).
 * Los prospectos cuentan en su producto de interés.
 */
export const breakdownByProducto = <T extends PeriodItem>(
  items: T[],
  prospectos: Prospecto[],
  from: string,
  to: string,
  primaOf: (item: T) => number,
): ProductoBreakdownRow[] => {
  const prospectosPorProducto = new Map<string, number>();
  for (const prospecto of prospectosEnPeriodo(prospectos, from, to)) {
    const key = productoLabel(prospecto.productoInteres);
    prospectosPorProducto.set(key, (prospectosPorProducto.get(key) ?? 0) + 1);
  }
  const groups = new Map<string, T[]>(
    Array.from(prospectosPorProducto.keys(), (key) => [key, []]),
  );
  for (const item of items) {
    const key = productoLabel(item.producto);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return Array.from(groups.entries())
    .map(([producto, group]) => {
      const period = splitPeriod(group, from, to);
      const sum = (moneda: string) =>
        period.cerradas.filter((i) => i.moneda === moneda).reduce((s, i) => s + (primaOf(i) || 0), 0);
      return {
        producto,
        prospectos: prospectosPorProducto.get(producto) ?? 0,
        gestiones: period.gestiones.length,
        cerradas: period.cerradas.length,
        conversion: period.conversion,
        primaL: sum("L"),
        primaD: sum("$"),
      };
    })
    .filter((row) => row.prospectos + row.gestiones + row.cerradas > 0)
    .sort((a, b) => b.gestiones - a.gestiones || b.cerradas - a.cerradas || a.producto.localeCompare(b.producto));
};

/** Productos presentes en los datos (para los filtros). */
export const productosDe = (items: { producto: string }[]) =>
  Array.from(new Set(items.map((i) => productoLabel(i.producto)))).sort((a, b) =>
    a === SIN_PRODUCTO ? 1 : b === SIN_PRODUCTO ? -1 : a.localeCompare(b),
  );

export const matchesProducto = (item: { producto: string }, filtro: string) =>
  filtro === "all" || productoLabel(item.producto) === filtro;
