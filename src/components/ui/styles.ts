// Clases compartidas del sistema de diseño (tomadas de SolPlan Suit).
// Reglas: borde de 1 px, radio de 4 px y sin sombra salvo en lo que flota; el
// color es para la acción y el estado, no para decorar.

const focus =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1";

export const textStyles = {
  pageTitle: "text-[20px] font-normal leading-7 text-slate-900",
  sectionTitle: "text-[14px] font-semibold leading-[18px] tracking-[0.16px] text-slate-900",
  label: "text-[12px] leading-4 tracking-[0.32px] text-slate-600",
} as const;

const buttonBase = `inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 text-[13px] font-medium leading-none tracking-[0.16px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;

export const buttonStyles = {
  primary: `${buttonBase} bg-primary-600 text-white hover:bg-primary-700`,
  secondary: `${buttonBase} border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50`,
  ghost: `${buttonBase} px-2.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900`,
  danger: `${buttonBase} bg-red-600 text-white hover:bg-red-700`,
  dangerOutline: `${buttonBase} border border-red-300 bg-white text-red-700 hover:bg-red-50`,
  link: `inline-flex items-center gap-1 rounded-sm text-[13px] font-medium text-primary-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline ${focus}`,
  icon: `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 ${focus}`,
  iconDanger: `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 ${focus}`,
} as const;

const fieldBase =
  "rounded border bg-white px-2.5 text-[14px] tracking-[0.16px] text-slate-900 transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";
const fieldNormal =
  "border-slate-300 hover:border-slate-400 focus:border-primary-600 focus:ring-primary-600";
const fieldError = "border-red-500 focus:border-red-600 focus:ring-red-600";

export const fieldStyles = {
  input: `h-8 w-full min-w-0 ${fieldBase} ${fieldNormal}`,
  inputError: `h-8 w-full min-w-0 ${fieldBase} ${fieldError}`,
  select: `h-8 w-full min-w-0 cursor-pointer truncate ${fieldBase} ${fieldNormal}`,
  selectError: `h-8 w-full min-w-0 cursor-pointer truncate ${fieldBase} ${fieldError}`,
  textarea: `w-full py-2 leading-5 ${fieldBase} ${fieldNormal}`,
  label: "mb-1 block text-[12px] leading-4 tracking-[0.32px] text-slate-600",
  hint: "mt-1 text-[12px] leading-4 tracking-[0.32px] text-slate-500",
  error: "mt-1 text-[12px] leading-4 tracking-[0.32px] text-red-700",
} as const;

/** Tabla de datos: cabecera de 12 px sobre gris, filas compactas, montos a la derecha. */
export const tableStyles = {
  wrapper: "overflow-x-auto",
  table: "w-full border-collapse text-left text-[14px] leading-[18px] tracking-[0.16px]",
  th: "h-9 whitespace-nowrap border-b border-slate-200 bg-slate-100 px-3 text-left align-middle text-[12px] font-semibold leading-4 tracking-[0.32px] text-slate-700 first:pl-4 last:pr-4",
  td: "h-9 border-b border-slate-100 px-3 py-1.5 align-middle text-slate-800 first:pl-4 last:pr-4",
  row: "transition-colors hover:bg-slate-50",
  tfoot:
    "h-9 border-t border-slate-300 bg-slate-50 px-3 py-1.5 align-middle font-semibold text-slate-900 first:pl-4 last:pr-4",
  num: "text-right tabular-nums",
} as const;

/** Superficie base de tarjetas y paneles. */
export const surface = "rounded border border-slate-200 bg-white";
