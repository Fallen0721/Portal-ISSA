import { Gestion, MetaMensual, MetaMensualInput, MetaTipo } from "../types/models";
import { apiRequest } from "./api.service";

// ─── Sistema de Compensación FIA 2026 (Período de Desarrollo) ─────────────────
// Transcrito de `Cambios hacer/sistema de compensacion FIA 2026.pdf`.
// Escalas por sub-línea y canal; metas y bonificaciones en USD.

export type SubLineaFia = "vida" | "salud" | "viaje";
export type CanalFia = "directa" | "alianzas";

export interface FiaTier {
  /** 80 | 90 | 100 | 110 */
  pct: number;
  /** Meta de prima (USD) que hay que alcanzar para este tramo. */
  metaPrima: number;
  /** % de bono aplicable en este tramo. */
  pctBono: number;
  /** Bonificación (USD) según la tabla del PDF. */
  bonificacion: number;
}

// Ordenadas desc por pct para que `getFiaTier` tome el primer tramo alcanzado.
const D = (
  rows: [pct: number, metaPrima: number, pctBono: number, bonificacion: number][],
): FiaTier[] =>
  rows
    .map(([pct, metaPrima, pctBono, bonificacion]) => ({
      pct,
      metaPrima,
      pctBono,
      bonificacion,
    }))
    .sort((a, b) => b.pct - a.pct);

export const FIA_COMP_TIERS: Record<SubLineaFia, Record<CanalFia, FiaTier[]>> = {
  vida: {
    directa: D([
      [80, 4800, 0.18, 864],
      [90, 5400, 0.2, 960],
      [100, 6000, 0.22, 1056],
      [110, 6600, 0.25, 1200],
    ]),
    alianzas: D([
      [80, 2400, 0.1, 240],
      [90, 2700, 0.12, 324],
      [100, 3000, 0.14, 420],
      [110, 3300, 0.16, 528],
    ]),
  },
  salud: {
    directa: D([
      [80, 4000, 0.08, 320],
      [90, 4500, 0.09, 405],
      [100, 5000, 0.1, 500],
      [110, 5500, 0.11, 605],
    ]),
    alianzas: D([
      [80, 4000, 0.05, 200],
      [90, 4500, 0.055, 247.5],
      [100, 5000, 0.06, 300],
      [110, 5500, 0.065, 357.5],
    ]),
  },
  viaje: {
    directa: D([
      [80, 600, 0.045, 27],
      [90, 675, 0.055, 37.13],
      [100, 750, 0.065, 48.75],
      [110, 825, 0.075, 61.88],
    ]),
    alianzas: D([
      [80, 600, 0.02, 16],
      [90, 675, 0.025, 22.5],
      [100, 750, 0.03, 30],
      [110, 825, 0.035, 38.5],
    ]),
  },
};

/** Meta de prima del tramo 100 % (base para la barra de progreso). */
export const metaFia100 = (sublinea: SubLineaFia, canal: CanalFia): number =>
  FIA_COMP_TIERS[sublinea][canal].find((t) => t.pct === 100)?.metaPrima ?? 0;

/** Tramo alcanzado: primer tier (desc) cuya meta de prima se cumple, o null. */
export const getFiaTier = (produccion: number, tiers: FiaTier[]): FiaTier | null =>
  tiers.find((t) => produccion >= t.metaPrima) ?? null;

// ─── Tipos de meta FIA ──────────────────────────────────────────────────────

const TIPO_MAP: Record<string, { sublinea: SubLineaFia; canal: CanalFia }> = {
  fia_vida_directa: { sublinea: "vida", canal: "directa" },
  fia_vida_alianzas: { sublinea: "vida", canal: "alianzas" },
  fia_salud_directa: { sublinea: "salud", canal: "directa" },
  fia_salud_alianzas: { sublinea: "salud", canal: "alianzas" },
  fia_viaje_directa: { sublinea: "viaje", canal: "directa" },
  fia_viaje_alianzas: { sublinea: "viaje", canal: "alianzas" },
};

export const parseTipoFia = (tipo: MetaTipo) =>
  TIPO_MAP[tipo] ?? { sublinea: "vida" as SubLineaFia, canal: "directa" as CanalFia };

export const tiersForTipo = (tipo: MetaTipo): FiaTier[] => {
  const { sublinea, canal } = parseTipoFia(tipo);
  return FIA_COMP_TIERS[sublinea][canal];
};

/**
 * Cubeta de canal para la compensación. El formulario de gestión FIA guarda
 * `canal` como texto libre; "Venta Directa"/"Venta Cruzada" cuentan como
 * Directa/Cruzada y cualquier otro valor (Referidos, Redes Sociales, Agente
 * Externo, ...) como Alianzas Estratégicas.
 */
export const canalBucket = (canalTexto: string | null | undefined): CanalFia => {
  const c = (canalTexto ?? "").toLowerCase();
  return c.includes("directa") || c.includes("cruzada") ? "directa" : "alianzas";
};

// ─── Producción por sub-línea / canal para un ejecutivo ──────────────────────

export interface ProduccionFia {
  vida: Record<CanalFia, number>;
  salud: Record<CanalFia, number>;
  viaje: Record<CanalFia, number>;
}

const emptyProduccion = (): ProduccionFia => ({
  vida: { directa: 0, alianzas: 0 },
  salud: { directa: 0, alianzas: 0 },
  viaje: { directa: 0, alianzas: 0 },
});

// Vida usa Prima Básica; Salud/Viaje usan Prima Neta (igual que FiaDashboard).
const primaDe = (g: Gestion, sublinea: SubLineaFia) =>
  sublinea === "vida" ? (g.primaBasica ?? 0) : (g.primaNeta ?? 0);

const sumInto = (
  acc: ProduccionFia,
  gestiones: Gestion[],
  sublinea: SubLineaFia,
  vendedorId: string,
) => {
  for (const g of gestiones) {
    if (g.ownerUserId !== vendedorId) continue;
    if (g.status !== "Cerrado") continue;
    acc[sublinea][canalBucket(g.canal)] += primaDe(g, sublinea);
  }
};

/** Producción cerrada del ejecutivo por sub-línea y canal (ya filtrada por mes). */
export const calcProduccionFia = (
  vendedorId: string,
  gestiones: { salud: Gestion[]; vida: Gestion[]; viaje: Gestion[] },
): ProduccionFia => {
  const acc = emptyProduccion();
  sumInto(acc, gestiones.vida, "vida", vendedorId);
  sumInto(acc, gestiones.salud, "salud", vendedorId);
  sumInto(acc, gestiones.viaje, "viaje", vendedorId);
  return acc;
};

export const prodForTipoFia = (prod: ProduccionFia, tipo: MetaTipo): number => {
  const { sublinea, canal } = parseTipoFia(tipo);
  return prod[sublinea][canal];
};

// ─── Service (comparte los endpoints /api/metas con ISSA) ────────────────────

export const MetasFiaService = {
  getAll: async (): Promise<MetaMensual[]> => {
    const all = await apiRequest<MetaMensual[]>("/api/metas");
    return all.filter((m) => m.tipo.startsWith("fia_"));
  },

  getAllForVendorCurrentMonth: async (
    vendedorId: string,
  ): Promise<MetaMensual[]> => {
    const all = await apiRequest<MetaMensual[]>(
      `/api/metas/vendedor/${vendedorId}/mes-actual`,
    );
    return all.filter((m) => m.tipo.startsWith("fia_"));
  },

  assign: async (input: MetaMensualInput): Promise<MetaMensual> =>
    apiRequest<MetaMensual>("/api/metas", { method: "POST", body: input }),

  remove: async (id: string): Promise<void> => {
    await apiRequest<{ ok: boolean }>(`/api/metas/${id}`, { method: "DELETE" });
  },
};
