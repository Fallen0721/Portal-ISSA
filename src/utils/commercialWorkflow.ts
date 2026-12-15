import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { ResultadoComercial } from "../types/models";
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


// Una gestión en "Cerrado" pasó necesariamente por cotización aunque no tenga
// la fecha registrada; contarla evita conversiones mayores a 100%.
export const isCotizada = (item: { status: string; fechaCotizacion?: string | null }) =>
  Boolean(item.fechaCotizacion) || item.status === "Cerrado";

// ── Prospectos, gestiones y reportería por periodo (cambios nov-2026) ───────
// Fechas del caso:
// - fechaIngreso    → "Fecha de prospecto" (registro del prospecto).
// - fechaCotizacion → "Fecha de ingreso": paso de prospecto a gestión (al
//                     cotizar). Un caso sin ella sigue siendo prospecto.
// - fechaCierre     → "Fecha de cierre".

export const DATE_LABELS = {
  prospecto: "Fecha de prospecto",
  ingreso: "Fecha de cotización",
  cierre: "Fecha de cierre",
} as const;

/** La etapa de contacto (primer contacto, cita, presentación...) no es gestión realizada. */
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

/**
 * Separa los casos de un periodo según la fecha que corresponde a cada
 * métrica, para que un caso que entró en meses anteriores y se cerró en este
 * mes cuente en el reporte de este mes:
 * - prospectos: aún sin fecha de ingreso, registrados en el periodo.
 * - gestiones: con fecha de ingreso en el periodo (gestión realizada).
 * - cerradas: status "Cerrado" con fecha de cierre en el periodo.
 * - all: unión de los tres (para gráficas y resúmenes detallados).
 */
export const splitPeriod = <T extends PeriodItem>(items: T[], from: string, to: string) => {
  const prospectos = items.filter((i) => isProspecto(i) && inRange(i.fechaIngreso, from, to));
  const gestiones = items.filter(
    (i) => isCotizada(i) && inRange(i.fechaCotizacion ?? i.fechaCierre ?? i.fechaIngreso, from, to),
  );
  const cerradas = items.filter(
    (i) => i.status === "Cerrado" && inRange(i.fechaCierre ?? i.fechaCotizacion ?? i.fechaIngreso, from, to),
  );
  const seen = new Set<T>([...prospectos, ...gestiones, ...cerradas]);
  const all = items.filter((i) => seen.has(i));
  // Conversión por cohorte: de las gestiones que ingresaron en el periodo,
  // cuántas ya se cerraron (nunca pasa de 100%).
  const gestionesCerradas = gestiones.filter((i) => i.status === "Cerrado").length;
  return {
    prospectos,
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

/** Cuadro de reportería por producto (gestiones, cerradas, conversión, prima). */
export const breakdownByProducto = <T extends PeriodItem>(
  items: T[],
  from: string,
  to: string,
  primaOf: (item: T) => number,
): ProductoBreakdownRow[] => {
  const groups = new Map<string, T[]>();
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
        prospectos: period.prospectos.length,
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
