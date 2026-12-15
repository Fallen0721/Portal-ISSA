import { useEffect, useMemo, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import { DashboardSkeleton } from "../../components/dashboard/DashboardSkeleton";
import {
  DashboardFrame,
  LineaCharts,
  MetasDelMes,
  type MetaAvance,
  useDashboardFiltros,
} from "../../components/dashboard/DashboardShared";
import { Kpi, KpiBand } from "../../components/ui/KpiBand";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { useAuth } from "../../hooks/useAuth";
import { FIA_META_TIPOS, Gestion, META_TIPO_LABELS, MetaMensual } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { toLocalDate } from "../../utils/dates";
import { isCotizada } from "../../utils/commercialWorkflow";
import { VentasFiaSaludService } from "../../services/ventasFiaSalud.service";
import { VentasFiaVidaService } from "../../services/ventasFiaVida.service";
import { VentasFiaViajeService } from "../../services/ventasFiaViaje.service";
import {
  MetasFiaService,
  calcProduccionFia,
  getFiaTier,
  metaFia100,
  parseTipoFia,
  prodForTipoFia,
  tiersForTipo,
} from "../../services/metasFia.service";

type ModuloFia = "salud" | "vida" | "viaje";

const MODULO_LABELS: Record<ModuloFia, string> = {
  salud: "Salud",
  vida: "Vida",
  viaje: "Viaje",
};

const MODULOS = (Object.keys(MODULO_LABELS) as ModuloFia[]).map((value) => ({
  value,
  label: MODULO_LABELS[value],
}));

// Prima representativa por sub-línea: Vida usa Prima Básica (igual que FIA
// Vida en Gestión Comercial); Salud/Viaje usan Prima Neta directa.
const PRIMA_DE: Record<ModuloFia, (item: Gestion) => number> = {
  salud: (item) => item.primaNeta ?? 0,
  vida: (item) => item.primaBasica ?? 0,
  viaje: (item) => item.primaNeta ?? 0,
};

const matchesDateRange = (item: Gestion, from: string, to: string) => {
  if (!from && !to) return true;
  const d = parseISO(item.fechaIngreso);
  if (from && d < toLocalDate(from)) return false;
  if (to) {
    const toDate = toLocalDate(to);
    toDate.setHours(23, 59, 59, 999);
    if (d > toDate) return false;
  }
  return true;
};

const metaAvance = (
  tipo: (typeof FIA_META_TIPOS)[number],
  produccion: number,
  meta: MetaMensual,
): MetaAvance => {
  const { sublinea, canal } = parseTipoFia(tipo);
  const tier = getFiaTier(produccion, tiersForTipo(tipo));
  const hasManualPct = meta.manualPercentage !== null && meta.manualPercentage !== undefined;
  const hasManualValue = meta.manualValue !== null && meta.manualValue !== undefined;
  return {
    id: meta.id,
    label: META_TIPO_LABELS[tipo],
    produccion,
    target: metaFia100(sublinea, canal),
    moneda: "$",
    nivel: `Escala ${hasManualPct ? `${meta.manualPercentage}%` : tier ? `${tier.pct}%` : "< 80%"}`,
    bono: hasManualValue ? (meta.manualValue ?? null) : tier ? tier.bonificacion : null,
    bonoLabel: "Bono estimado",
  };
};

const MisMetasFia = ({
  userId,
  salud,
  vida,
  viaje,
}: {
  userId: string;
  salud: Gestion[];
  vida: Gestion[];
  viaje: Gestion[];
}) => {
  const [metas, setMetas] = useState<MetaMensual[]>([]);

  useEffect(() => {
    MetasFiaService.getAllForVendorCurrentMonth(userId)
      .then(setMetas)
      .catch(() => setMetas([]));
  }, [userId]);

  const produccion = useMemo(() => {
    const now = new Date();
    const inMonth = (list: Gestion[]) =>
      list.filter((g) => {
        const d = parseISO(g.fechaIngreso);
        return isSameMonth(d, now) && isSameYear(d, now);
      });
    return calcProduccionFia(userId, {
      salud: inMonth(salud),
      vida: inMonth(vida),
      viaje: inMonth(viaje),
    });
  }, [userId, salud, vida, viaje]);

  return (
    <MetasDelMes
      metas={metas
        .filter((m) => FIA_META_TIPOS.includes(m.tipo))
        .map((meta) =>
          metaAvance(
            meta.tipo as (typeof FIA_META_TIPOS)[number],
            prodForTipoFia(produccion, meta.tipo),
            meta,
          ),
        )}
    />
  );
};

export const FiaDashboard = () => {
  const { user } = useAuth();
  const [modulo, setModulo] = useState<ModuloFia>("salud");
  const [ventasSalud, setVentasSalud] = useState<Gestion[]>([]);
  const [ventasVida, setVentasVida] = useState<Gestion[]>([]);
  const [ventasViaje, setVentasViaje] = useState<Gestion[]>([]);
  const [loading, setLoading] = useState(true);
  const { dateFrom, dateTo, periodo } = useDashboardFiltros();

  useEffect(() => {
    setLoading(true);
    Promise.all([
      VentasFiaSaludService.getAll().catch(() => [] as Gestion[]),
      VentasFiaVidaService.getAll().catch(() => [] as Gestion[]),
      VentasFiaViajeService.getAll().catch(() => [] as Gestion[]),
    ])
      .then(([salud, vida, viaje]) => {
        setVentasSalud(salud);
        setVentasVida(vida);
        setVentasViaje(viaje);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  const bySubLinea: Record<ModuloFia, Gestion[]> = {
    salud: ventasSalud,
    vida: ventasVida,
    viaje: ventasViaje,
  };

  const filteredData = useMemo(
    () => bySubLinea[modulo].filter((v) => matchesDateRange(v, dateFrom, dateTo)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ventasSalud, ventasVida, ventasViaje, modulo, dateFrom, dateTo],
  );

  const kpi = useMemo(() => {
    const cerradas = filteredData.filter((v) => v.status === "Cerrado");
    return {
      total: filteredData.length,
      cerradas: cerradas.length,
      cotizadas: filteredData.filter(isCotizada).length,
      pendientes: filteredData.filter((v) => v.resultadoComercial === "pendiente").length,
      prima: cerradas.reduce((s, v) => s + PRIMA_DE[modulo](v), 0),
    };
  }, [filteredData, modulo]);

  // En FIA todo se reporta en dólares.
  const chartData = useMemo(
    () => filteredData.map((item) => ({ ...item, moneda: "$" as const })),
    [filteredData],
  );

  if (loading) return <DashboardSkeleton />;

  const primaLabel = modulo === "vida" ? "Prima básica" : "Prima neta";

  return (
    <DashboardFrame
      description={`Portal FIA · ${MODULO_LABELS[modulo]}`}
      sectionSelector={
        <SegmentedControl ariaLabel="Línea" options={MODULOS} value={modulo} onChange={setModulo} />
      }
      {...periodo}
      pdf={{
        filename: `dashboard_fia_${modulo}`,
        title: `Dashboard FIA ${MODULO_LABELS[modulo]}`,
        subtitle: user?.name ?? "Usuario",
      }}
    >
      <KpiBand data-pdf-page-section>
        <Kpi label="Gestiones del periodo" value={kpi.total} />
        <Kpi label="Cotizaciones" value={kpi.cotizadas} />
        <Kpi label="Pendientes" value={kpi.pendientes} />
        <Kpi label="Gestiones cerradas" value={kpi.cerradas} />
        <Kpi label={`${primaLabel} ($)`} value={formatCurrency(kpi.prima, "$")} />
      </KpiBand>
      {user?.role === "fia_comercial" && user.id && (
        <MisMetasFia userId={user.id} salud={ventasSalud} vida={ventasVida} viaje={ventasViaje} />
      )}
      <LineaCharts data={chartData} primaOf={PRIMA_DE[modulo]} primaLabel={primaLabel} />
    </DashboardFrame>
  );
};
