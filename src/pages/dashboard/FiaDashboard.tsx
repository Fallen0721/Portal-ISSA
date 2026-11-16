import { useEffect, useMemo, useRef, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import ReactECharts from "echarts-for-react";
import { DollarSign, FileText, TrendingUp, Users } from "lucide-react";
import { DashboardSkeleton } from "../../components/dashboard/DashboardSkeleton";
import { KpiCard } from "../../components/kpi/KpiCard";
import { useAuth } from "../../hooks/useAuth";
import { FIA_META_TIPOS, Gestion, META_TIPO_LABELS, MetaMensual } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { toDateKey, toLocalDate } from "../../utils/dates";
import { exportDashboardPdf } from "../../utils/exportDashboardPdf";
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
import {
  DateRangeFilter,
  DownloadSummaryButton,
  WorkflowPerformanceCharts,
  formatMonth,
  makePieOption,
} from "../../components/dashboard/DashboardShared";

type ModuloFia = "salud" | "vida" | "viaje";

const MODULO_LABELS: Record<ModuloFia, string> = {
  salud: "Salud",
  vida: "Vida",
  viaje: "Viaje",
};

// Prima representativa por sub-línea: Vida usa Prima Básica (igual que FIA
// Vida en Gestión Comercial); Salud/Viaje usan Prima Neta directa.
const primaDe = (item: Gestion, modulo: ModuloFia) =>
  modulo === "vida" ? (item.primaBasica ?? 0) : (item.primaNeta ?? 0);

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

const FiaCharts = ({ data, modulo }: { data: Gestion[]; modulo: ModuloFia }) => {
  const trendOption = useMemo(() => {
    const grouped: Record<string, { prima: number; count: number }> = {};
    data.forEach((v) => {
      const m = toDateKey(v.fechaIngreso).slice(0, 7);
      if (!grouped[m]) grouped[m] = { prima: 0, count: 0 };
      grouped[m].prima += primaDe(v, modulo);
      grouped[m].count++;
    });
    const months = Object.keys(grouped).sort();
    const fmt = (v: number) => `$ ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v)}`;
    return {
      tooltip: { trigger: "axis" as const, axisPointer: { type: "cross" as const, label: { backgroundColor: "#6a7985" } } },
      legend: { data: ["Gestiones", "Prima $"] },
      grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
      xAxis: { type: "category" as const, boundaryGap: false, data: months.map(formatMonth) },
      yAxis: [
        { type: "value" as const, name: "Gestiones", position: "left" as const },
        { type: "value" as const, name: "Prima", position: "right" as const },
      ],
      series: [
        {
          name: "Gestiones", type: "line" as const, smooth: true,
          data: months.map((m) => grouped[m].count),
          areaStyle: { opacity: 0.1, color: "#005aa7" },
          lineStyle: { color: "#005aa7" },
          itemStyle: { color: "#005aa7" },
          yAxisIndex: 0,
        },
        {
          name: "Prima $", type: "line" as const, smooth: true,
          data: months.map((m) => Math.round(grouped[m].prima)),
          lineStyle: { color: "#0d9488", width: 2 },
          itemStyle: { color: "#0d9488" },
          tooltip: { valueFormatter: fmt },
          yAxisIndex: 1,
        },
      ],
      dataZoom: [{ type: "inside" as const, start: 0, end: 100 }, { start: 0, end: 100 }],
    };
  }, [data, modulo]);

  const statusOption = useMemo(() => {
    const counts: Record<string, number> = {};
    data.forEach((v) => { counts[v.status] = (counts[v.status] || 0) + 1; });
    return makePieOption(Object.entries(counts).map(([name, value]) => ({ name, value })), "Status");
  }, [data]);

  const companiaOption = useMemo(() => {
    const counts: Record<string, number> = {};
    data.forEach((v) => { counts[v.compania] = (counts[v.compania] || 0) + 1; });
    return makePieOption(
      Object.entries(counts).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8),
      "Compañía",
    );
  }, [data]);

  const canalOption = useMemo(() => {
    const counts: Record<string, number> = {};
    data.forEach((v) => { counts[v.canal] = (counts[v.canal] || 0) + 1; });
    return makePieOption(Object.entries(counts).map(([name, value]) => ({ name, value })), "Canal");
  }, [data]);

  if (data.length === 0) return null;

  return (
    <div className="space-y-6" data-pdf-page-section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Tendencia mensual</h3>
          <ReactECharts option={trendOption} style={{ height: "260px" }} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Por status</h3>
          <ReactECharts option={statusOption} style={{ height: "260px" }} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Por compañía</h3>
          <ReactECharts option={companiaOption} style={{ height: "260px" }} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">Por canal</h3>
          <ReactECharts option={canalOption} style={{ height: "260px" }} />
        </div>
      </div>
    </div>
  );
};

const MetaFiaCard = ({
  tipo,
  produccion,
  meta,
}: {
  tipo: (typeof FIA_META_TIPOS)[number];
  produccion: number;
  meta: MetaMensual;
}) => {
  const { sublinea, canal } = parseTipoFia(tipo);
  const tier = getFiaTier(produccion, tiersForTipo(tipo));
  const target = metaFia100(sublinea, canal);
  const pct = target > 0 ? Math.min((produccion / target) * 100, 100) : 0;

  const hasManualPct = meta.manualPercentage !== null && meta.manualPercentage !== undefined;
  const hasManualValue = meta.manualValue !== null && meta.manualValue !== undefined;
  const tierLabel = hasManualPct
    ? `${meta.manualPercentage}%`
    : tier
      ? `${tier.pct}%`
      : "< 80%";
  const bono = hasManualValue
    ? (meta.manualValue ?? null)
    : tier
      ? tier.bonificacion
      : null;

  const badgeColor =
    hasManualPct || hasManualValue
      ? "bg-primary/10 text-primary"
      : tierLabel === "110%"
        ? "bg-green-100 text-green-700"
        : tierLabel === "100%"
          ? "bg-blue-100 text-blue-700"
          : tierLabel === "90%" || tierLabel === "80%"
            ? "bg-yellow-100 text-yellow-700"
            : "bg-slate-100 text-slate-500";

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {META_TIPO_LABELS[tipo]}
      </p>
      <p className="text-lg font-bold text-slate-900">
        {formatCurrency(produccion, "$")}
      </p>
      <div className="space-y-1">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              pct >= 100 ? "bg-green-500" : pct >= 60 ? "bg-primary" : "bg-accent"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {pct.toFixed(1)}% de {formatCurrency(target, "$")}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeColor}`}>
            {tierLabel}
          </span>
        </div>
      </div>
      {bono !== null && bono > 0 && (
        <p className="text-xs font-medium text-green-600">
          Bono estimado: {formatCurrency(bono, "$")}
        </p>
      )}
    </div>
  );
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

  if (metas.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
        Mis metas del mes
      </h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metas
          .filter((m) => FIA_META_TIPOS.includes(m.tipo))
          .map((meta) => (
            <MetaFiaCard
              key={meta.id}
              tipo={meta.tipo as (typeof FIA_META_TIPOS)[number]}
              produccion={prodForTipoFia(produccion, meta.tipo)}
              meta={meta}
            />
          ))}
      </div>
    </div>
  );
};

export const FiaDashboard = () => {
  const { user } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [modulo, setModulo] = useState<ModuloFia>("salud");
  const [ventasSalud, setVentasSalud] = useState<Gestion[]>([]);
  const [ventasVida, setVentasVida] = useState<Gestion[]>([]);
  const [ventasViaje, setVentasViaje] = useState<Gestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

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
      prima: cerradas.reduce((s, v) => s + primaDe(v, modulo), 0),
    };
  }, [filteredData, modulo]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Bienvenido, {user?.name?.split(" ")[0] ?? "Usuario"}
          </h2>
          <p className="text-slate-500">Portal FIA — {MODULO_LABELS[modulo]}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DownloadSummaryButton
            onClick={() => {
              if (!summaryRef.current) return;
              void exportDashboardPdf({
                element: summaryRef.current,
                filename: `dashboard_fia_${modulo}`,
                title: `Dashboard FIA ${MODULO_LABELS[modulo]}`,
                subtitle: `${user?.name ?? "Usuario"} | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
              });
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {(Object.keys(MODULO_LABELS) as ModuloFia[]).map((m) => (
              <button
                key={m}
                onClick={() => setModulo(m)}
                className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                  modulo === m
                    ? "bg-primary text-white shadow-md"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {MODULO_LABELS[m]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <DateRangeFilter
        dateFrom={dateFrom}
        dateTo={dateTo}
        onFromChange={setDateFrom}
        onToChange={setDateTo}
      />

      <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
        <div className={`grid grid-cols-2 gap-4 ${modulo === "viaje" ? "sm:grid-cols-4" : "sm:grid-cols-5"}`} data-pdf-page-section>
          <KpiCard title="Gestiones del Periodo" value={String(kpi.total)} icon={FileText} variant="neutral" />
          <KpiCard title="Gestiones Cerradas" value={String(kpi.cerradas)} icon={TrendingUp} variant="primary" />
          <KpiCard title="Cotizaciones" value={String(kpi.cotizadas)} icon={FileText} variant="neutral" />
          <KpiCard title="Pendientes" value={String(kpi.pendientes)} icon={Users} variant="neutral" />
          <KpiCard
            title={modulo === "vida" ? "Prima Básica ($)" : "Prima Neta ($)"}
            value={formatCurrency(kpi.prima, "$")}
            icon={DollarSign}
            variant="accent"
          />
        </div>
        {user?.role === "fia_comercial" && user.id && (
          <MisMetasFia
            userId={user.id}
            salud={ventasSalud}
            vida={ventasVida}
            viaje={ventasViaje}
          />
        )}
        <FiaCharts data={filteredData} modulo={modulo} />
        <WorkflowPerformanceCharts data={filteredData} />
      </div>
    </div>
  );
};
