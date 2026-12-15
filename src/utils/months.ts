export const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
] as const;

/** Nombre del mes a partir de su número (1 a 12). */
export const monthLabel = (mes: number) => MONTH_NAMES[mes - 1];
