import type { AppPortal } from "../types/models";

/** Color de las series: el de marca de cada portal (canvas no lee variables CSS). */
export const SERIES_COLOR: Record<AppPortal, string> = {
  issa: "#005AA7",
  fia: "#0033A1",
};

export const CHART_INK = {
  text: "#4F5C69",
  title: "#16202A",
  axis: "#CDD5DD",
  grid: "#EEF1F4",
} as const;

export const CHART_FONT = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

/** 1250000 → "1.3 M", para ejes. */
export const compactNumber = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${Number((value / 1_000_000).toFixed(1))} M`;
  if (abs >= 1_000) return `${Number((value / 1_000).toFixed(abs >= 10_000 ? 0 : 1))} K`;
  return String(value);
};
