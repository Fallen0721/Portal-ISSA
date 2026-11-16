import { useEffect, useMemo, useRef, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import ReactECharts from "echarts-for-react";
import {
  DollarSign,
  FileText,
  Link as LinkIcon,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { QuickActions } from "../components/dashboard/QuickActions";
import { DashboardSkeleton } from "../components/dashboard/DashboardSkeleton";
import { TrendChart } from "../components/charts/TrendChart";
import { KpiCard } from "../components/kpi/KpiCard";
import { DetailedSummary } from "../components/summaries/DetailedSummary";
import { StatisticalSummary } from "../components/summaries/StatisticalSummary";
import { useAuth } from "../hooks/useAuth";
import {
  META_TIPO_LABELS,
  MetaMensual,
  MetaTipo,
  Venta,
  VENTA_STATUS_GROUP_BY_STATUS,
} from "../types/models";
import { formatCurrency } from "../utils/format";
import { toDateKey } from "../utils/dates";
import {
  DIRECTA_CRUZADA_L_TIERS,
  FUSIONA2_L_TIERS,
  MetasService,
  calcProduccionPorTipo,
  getTierL,
  getTierUsd,
  prodForTipo,
} from "../services/metas.service";
import { VentasService } from "../services/ventas.service";
import { VentasVidaService } from "../services/ventasVida.service";
import { VentasSaludService } from "../services/ventasSalud.service";
import { VentasGeneralesService } from "../services/ventasGenerales.service";
import { VentaVida, VentaSalud, VentaGenerales } from "../types/models";
import { VidaDetailedSummary } from "../components/summaries/VidaDetailedSummary";
import { SaludDetailedSummary } from "../components/summaries/SaludDetailedSummary";
import { GeneralesDetailedSummary } from "../components/summaries/GeneralesDetailedSummary";
import { exportDashboardPdf } from "../utils/exportDashboardPdf";
import {
  breakdownByProducto,
  isCotizada,
  matchesProducto,
  productosDe,
  splitPeriod,
} from "../utils/commercialWorkflow";
import { FiaDashboard } from "./dashboard/FiaDashboard";
import {
  DateRangeFilter,
  DownloadSummaryButton,
  GestionPeriodKpis,
  ProductoBreakdownTable,
  ProductoFilter,
  WorkflowPerformanceCharts,
  formatMonth,
  makePieOption,
} from "../components/dashboard/DashboardShared";

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 18) return "Buenas tardes";
  return "Buenas noches";
};

// Primas por línea para los reportes de Personas.
const primaVida = (v: VentaVida) => v.primaBasica ?? 0;
const primaNeta = (v: VentaSalud | VentaGenerales) => v.primaNeta ?? 0;
const primaComercial = (v: Venta) => v.primaNetaAnual;

const META_100_TARGET: Partial<Record<MetaTipo, number>> = {
  fusiona2_l: 500_000,
  directa_cruzada_l: 500_000,
  directa_cruzada_usd: 10_000,
};

const MetaTipoCard = ({
  tipo,
  produccion,
  meta,
}: {
  tipo: MetaTipo;
  produccion: number;
  meta: MetaMensual;
}) => {
  const currency: "L" | "$" = tipo === "directa_cruzada_usd" ? "$" : "L";
  const hasManualPercentage =
    meta.manualPercentage !== null && meta.manualPercentage !== undefined;
  const hasManualValue =
    meta.manualValue !== null && meta.manualValue !== undefined;

  let tierLabel = "Sin producción";
  let bono: number | null = null;
  let badgeColor = "bg-slate-100 text-slate-500";

  if (tipo === "fusiona2_l") {
    const tier = getTierL(produccion, FUSIONA2_L_TIERS);
    tierLabel = tier ? tier.label : produccion > 0 ? "< 80%" : "Sin producción";
    bono = tier?.bonificacion ?? null;
  } else if (tipo === "directa_cruzada_l") {
    const tier = getTierL(produccion, DIRECTA_CRUZADA_L_TIERS);
    tierLabel = tier ? tier.label : produccion > 0 ? "< Novato" : "Sin producción";
    bono = tier?.bonificacion ?? null;
  } else {
    const tier = getTierUsd(produccion);
    tierLabel = tier ? tier.label : produccion > 0 ? "< $3,000" : "Sin producción";
  }

  if (hasManualPercentage || hasManualValue) {
    badgeColor = "bg-primary/10 text-primary";
  } else if (tierLabel === "200%") badgeColor = "bg-green-100 text-green-700";
  else if (tierLabel === "150%") badgeColor = "bg-emerald-100 text-emerald-700";
  else if (tierLabel === "100%") badgeColor = "bg-blue-100 text-blue-700";
  else if (["90%", "85%", "80%"].includes(tierLabel))
    badgeColor = "bg-yellow-100 text-yellow-700";
  else if (tierLabel === "Novato" || tierLabel === "50%")
    badgeColor = "bg-orange-100 text-orange-700";

  const target = META_100_TARGET[tipo] ?? 0;
  const pct = target > 0 ? Math.min((produccion / target) * 100, 100) : 0;
  const barColor =
    pct >= 100 ? "bg-green-500" : pct >= 60 ? "bg-primary" : "bg-accent";

  const displayTierLabel = hasManualPercentage
    ? `${meta.manualPercentage}%`
    : tierLabel;
  const displayValue = hasManualValue ? (meta.manualValue ?? null) : bono;
  const displayValueLabel = hasManualValue ? "Valor manual" : "Bono estimado";

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {META_TIPO_LABELS[tipo]}
      </p>
      <p className="text-lg font-bold text-slate-900">
        {formatCurrency(produccion, currency)}
      </p>

      <div className="space-y-1">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {pct.toFixed(1)}% de {formatCurrency(target, currency)}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeColor}`}
          >
            {displayTierLabel}
          </span>
        </div>
      </div>

      {displayValue !== null && displayValue > 0 && (
        <p className="text-xs font-medium text-green-600">
          {displayValueLabel}: {formatCurrency(displayValue, currency)}
        </p>
      )}
    </div>
  );
};

const ComercialDashboard = ({ ventas }: { ventas: Venta[] }) => {
  const { user } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [metasMes, setMetasMes] = useState<MetaMensual[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activeTab, setActiveTab] = useState<"resumen" | "detallado">("resumen");
  const [productoFilter, setProductoFilter] = useState("all");
  const now = new Date();

  useEffect(() => {
    if (!user?.id) return;
    MetasService.getAllForVendorCurrentMonth(user.id)
      .then(setMetasMes)
      .catch(() => setMetasMes([]));
  }, [user?.id]);

  // Para metas: siempre el mes actual (usa fechaCierre si existe)
  const myVentasMes = useMemo(
    () =>
      ventas.filter((venta) => {
        if (venta.status !== "Cerrado") return false;
        if (venta.ownerUserId !== user?.id) return false;
        const dateStr = venta.fechaCierre ?? venta.fechaIngreso;
        const d = parseISO(dateStr);
        return isSameMonth(d, now) && isSameYear(d, now);
      }),
    [ventas, user?.id],
  );

  const myVentas = useMemo(
    () => ventas.filter((venta) => venta.ownerUserId === user?.id),
    [ventas, user?.id],
  );
  const productos = useMemo(() => productosDe(myVentas), [myVentas]);
  const myVentasProducto = useMemo(
    () => myVentas.filter((venta) => matchesProducto(venta, productoFilter)),
    [myVentas, productoFilter],
  );

  // Cada métrica con su fecha: prospectos por fecha de prospecto, gestiones
  // por fecha de ingreso y ventas por fecha de cierre.
  const period = useMemo(
    () => splitPeriod(myVentasProducto, dateFrom, dateTo),
    [myVentasProducto, dateFrom, dateTo],
  );
  const myAllVentasFiltered = period.all;
  const myVentasFiltered = period.cerradas;
  const breakdown = useMemo(
    () => breakdownByProducto(myVentasProducto, dateFrom, dateTo, primaComercial),
    [myVentasProducto, dateFrom, dateTo],
  );

  const myPendientes = useMemo(
    () => myVentasProducto.filter((venta) => venta.resultadoComercial === "pendiente"),
    [myVentasProducto],
  );
  // La etapa de contacto no es gestión realizada.
  const myVentasActivas = useMemo(() => myPendientes.filter(isCotizada), [myPendientes]);

  const recentGestiones = useMemo(
    () =>
      [...myPendientes]
        .sort(
          (a, b) =>
            new Date(b.fechaIngreso).getTime() -
            new Date(a.fechaIngreso).getTime(),
        )
        .slice(0, 5),
    [myPendientes],
  );

  const primaL = myVentasFiltered
    .filter((venta) => venta.moneda === "L")
    .reduce((sum, venta) => sum + venta.primaNetaAnual, 0);
  const primaUSD = myVentasFiltered
    .filter((venta) => venta.moneda === "$")
    .reduce((sum, venta) => sum + venta.primaNetaAnual, 0);

  const prod = useMemo(
    () => calcProduccionPorTipo(myVentasMes, user?.id ?? ""),
    [myVentasMes, user?.id],
  );

  return (
    <div className="space-y-6" data-pdf-page-section>
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {user?.name?.split(" ")[0] ?? "Usuario"}
          </h2>
          <p className="text-slate-500">Tu producción</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DownloadSummaryButton
            onClick={() => {
              if (!summaryRef.current) return;
              void exportDashboardPdf({
                element: summaryRef.current,
                filename: `dashboard_comercial_${activeTab}`,
                title: `Dashboard Comercial - Resumen ${
                  activeTab === "resumen" ? "Estadistico" : "Detallado"
                }`,
                subtitle: `${user?.name ?? "Usuario"} | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
              });
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setActiveTab("resumen")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "resumen"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Estadístico
            </button>
            <button
              onClick={() => setActiveTab("detallado")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "detallado"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Detallado
            </button>
          </div>
        </div>
      </div>

      <QuickActions />

      <div className="flex flex-wrap items-center gap-4">
        <DateRangeFilter
          dateFrom={dateFrom}
          dateTo={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
        />
        <ProductoFilter value={productoFilter} onChange={setProductoFilter} productos={productos} />
      </div>

      <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
        {activeTab === "resumen" ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-5">
              <KpiCard
                title="Prospectos"
                value={String(period.prospectos.length)}
                icon={UserPlus}
                variant="neutral"
              />
              <KpiCard
                title="Mis Ventas"
                value={String(myVentasFiltered.length)}
                icon={FileText}
                variant="primary"
              />
              <KpiCard
                title="Prima Neta (L)"
                value={formatCurrency(primaL, "L")}
                icon={TrendingUp}
                variant="neutral"
              />
              <KpiCard
                title="Prima Neta ($)"
                value={formatCurrency(primaUSD, "$")}
                icon={DollarSign}
                variant="neutral"
              />
              <KpiCard
                title="Gestiones activas"
                value={String(myVentasActivas.length)}
                icon={Users}
                variant="accent"
              />
            </div>

            {metasMes.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Mis metas del mes
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {metasMes.map((meta) => (
                    <MetaTipoCard
                      key={meta.id}
                      tipo={meta.tipo}
                      produccion={prodForTipo(prod, meta.tipo)}
                      meta={meta}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-slate-500">
                Tendencia de mis ventas
              </h3>
              {myVentasFiltered.length > 0 ? (
                <TrendChart data={myVentasFiltered} viewMode="mes" />
              ) : (
                <p className="py-10 text-center text-sm text-slate-400">
                  Sin ventas registradas aún.
                </p>
              )}
            </div>

            <ProductoBreakdownTable rows={breakdown} />
          </>
        ) : (
          <DetailedSummary data={myAllVentasFiltered} />
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Mis gestiones recientes
          </h3>
          <Link
            to="/ventas"
            className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Ver todos
            <LinkIcon size={12} />
          </Link>
        </div>

        {recentGestiones.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            Sin gestiones activas registradas.
          </p>
        ) : (
          <div className="space-y-2">
            {recentGestiones.map((venta) => (
              <div
                key={venta.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {venta.asegurado}
                  </p>
                  <p className="text-xs text-slate-500">
                    {venta.producto || "Prospecto"} &middot;{" "}
                    {new Date(venta.fechaIngreso).toLocaleDateString("es-HN")}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    VENTA_STATUS_GROUP_BY_STATUS[venta.status]?.badgeClassName ??
                    "bg-slate-100 text-slate-600"
                  }`}
                >
                  {venta.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

type ModuloPersonas = "vida" | "salud";

const PersonasCharts = ({ data, modulo }: { data: (VentaVida | VentaSalud)[]; modulo: ModuloPersonas }) => {
  const trendOption = useMemo(() => {
    const grouped: Record<string, { primaL: number; primaD: number; count: number }> = {};
    data.forEach((v) => {
      const m = toDateKey(v.fechaIngreso).slice(0, 7);
      if (!grouped[m]) grouped[m] = { primaL: 0, primaD: 0, count: 0 };
      const amount = modulo === "vida" ? (v.primaBasica ?? 0) : (v.primaNeta ?? 0);
      if (v.moneda === "L") grouped[m].primaL += amount;
      else grouped[m].primaD += amount;
      grouped[m].count++;
    });
    const months = Object.keys(grouped).sort();
    const fmtL = (v: number) => `L ${new Intl.NumberFormat("es-HN", { maximumFractionDigits: 0 }).format(v)}`;
    const fmtD = (v: number) => `$ ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v)}`;
    return {
      tooltip: { trigger: "axis" as const, axisPointer: { type: "cross" as const, label: { backgroundColor: "#6a7985" } } },
      legend: { data: ["Gestiones", "Prima L", "Prima $"] },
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
          name: "Prima L", type: "line" as const, smooth: true,
          data: months.map((m) => Math.round(grouped[m].primaL)),
          lineStyle: { color: "#de5b14", width: 2 },
          itemStyle: { color: "#de5b14" },
          tooltip: { valueFormatter: fmtL },
          yAxisIndex: 1,
        },
        {
          name: "Prima $", type: "line" as const, smooth: true,
          data: months.map((m) => Math.round(grouped[m].primaD)),
          lineStyle: { color: "#0d9488", width: 2, type: "dashed" as const },
          itemStyle: { color: "#0d9488" },
          tooltip: { valueFormatter: fmtD },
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

// ─── Dashboard Daños ────────────────────────────────────────────────────────

const DañosCharts = ({ data }: { data: VentaGenerales[] }) => {
  const trendOption = useMemo(() => {
    const grouped: Record<string, { primaL: number; primaD: number; count: number }> = {};
    data.forEach((v) => {
      const m = toDateKey(v.fechaIngreso).slice(0, 7);
      if (!grouped[m]) grouped[m] = { primaL: 0, primaD: 0, count: 0 };
      if (v.moneda === "L") grouped[m].primaL += v.primaNeta ?? 0;
      else grouped[m].primaD += v.primaNeta ?? 0;
      grouped[m].count++;
    });
    const months = Object.keys(grouped).sort();
    const fmtL = (v: number) => `L ${new Intl.NumberFormat("es-HN", { maximumFractionDigits: 0 }).format(v)}`;
    const fmtD = (v: number) => `$ ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v)}`;
    return {
      tooltip: { trigger: "axis" as const, axisPointer: { type: "cross" as const, label: { backgroundColor: "#6a7985" } } },
      legend: { data: ["Gestiones", "Prima L", "Prima $"] },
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
          name: "Prima L", type: "line" as const, smooth: true,
          data: months.map((m) => Math.round(grouped[m].primaL)),
          lineStyle: { color: "#de5b14", width: 2 },
          itemStyle: { color: "#de5b14" },
          tooltip: { valueFormatter: fmtL },
          yAxisIndex: 1,
        },
        {
          name: "Prima $", type: "line" as const, smooth: true,
          data: months.map((m) => Math.round(grouped[m].primaD)),
          lineStyle: { color: "#0d9488", width: 2, type: "dashed" as const },
          itemStyle: { color: "#0d9488" },
          tooltip: { valueFormatter: fmtD },
          yAxisIndex: 1,
        },
      ],
      dataZoom: [{ type: "inside" as const, start: 0, end: 100 }, { start: 0, end: 100 }],
    };
  }, [data]);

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

const DañosDashboard = () => {
  const { user } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [ventasGenerales, setVentasGenerales] = useState<VentaGenerales[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activeTab, setActiveTab] = useState<"estadistico" | "detallado">("estadistico");
  const [productoFilter, setProductoFilter] = useState("all");

  useEffect(() => {
    setLoading(true);
    VentasGeneralesService.getAll()
      .catch(() => [] as VentaGenerales[])
      .then(setVentasGenerales)
      .finally(() => setLoading(false));
  }, [user?.id]);

  const productos = useMemo(() => productosDe(ventasGenerales), [ventasGenerales]);
  const baseData = useMemo(
    () => ventasGenerales.filter((v) => matchesProducto(v, productoFilter)),
    [ventasGenerales, productoFilter],
  );
  const filteredData = useMemo(
    () => splitPeriod(baseData, dateFrom, dateTo).all,
    [baseData, dateFrom, dateTo],
  );

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {user?.name?.split(" ")[0] ?? "Usuario"}
          </h2>
          <p className="text-slate-500">Módulo de Riesgos Generales — Daños</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DownloadSummaryButton
            onClick={() => {
              if (!summaryRef.current) return;
              void exportDashboardPdf({
                element: summaryRef.current,
                filename: `dashboard_danos_${activeTab}`,
                title: `Dashboard Danos - Resumen ${
                  activeTab === "estadistico" ? "Estadistico" : "Detallado"
                }`,
                subtitle: `${user?.name ?? "Usuario"} | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
              });
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setActiveTab("estadistico")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "estadistico"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Estadístico
            </button>
            <button
              onClick={() => setActiveTab("detallado")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "detallado"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Detallado
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <DateRangeFilter
          dateFrom={dateFrom}
          dateTo={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
        />
        <ProductoFilter value={productoFilter} onChange={setProductoFilter} productos={productos} />
      </div>

      <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
        {activeTab === "estadistico" ? (
          <>
            <GestionPeriodKpis items={baseData} dateFrom={dateFrom} dateTo={dateTo} primaOf={primaNeta} />
            <DañosCharts data={filteredData} />
            <WorkflowPerformanceCharts data={filteredData} />
          </>
        ) : (
          <GeneralesDetailedSummary data={filteredData} />
        )}
      </div>
    </div>
  );
};

const PersonasDashboard = () => {
  const { user } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [modulo, setModulo] = useState<ModuloPersonas>("vida");
  const [ventasVida, setVentasVida] = useState<VentaVida[]>([]);
  const [ventasSalud, setVentasSalud] = useState<VentaSalud[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activeTab, setActiveTab] = useState<"estadistico" | "detallado">("estadistico");
  const [productoFilter, setProductoFilter] = useState("all");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      VentasVidaService.getAll().catch(() => [] as VentaVida[]),
      VentasSaludService.getAll().catch(() => [] as VentaSalud[]),
    ])
      .then(([vida, salud]) => {
        setVentasVida(vida);
        setVentasSalud(salud);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  // Al cambiar de módulo cambian los productos disponibles.
  useEffect(() => setProductoFilter("all"), [modulo]);

  const moduloData = modulo === "vida" ? ventasVida : ventasSalud;
  const productos = useMemo(() => productosDe(moduloData), [moduloData]);
  const baseData = useMemo(
    () => moduloData.filter((v) => matchesProducto(v, productoFilter)),
    [moduloData, productoFilter],
  );
  const filteredData = useMemo(
    () => splitPeriod(baseData, dateFrom, dateTo).all,
    [baseData, dateFrom, dateTo],
  );

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {user?.name?.split(" ")[0] ?? "Usuario"}
          </h2>
          <p className="text-slate-500">
            Módulo de Personas — {modulo === "vida" ? "Vida" : "Salud"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DownloadSummaryButton
            onClick={() => {
              if (!summaryRef.current) return;
              void exportDashboardPdf({
                element: summaryRef.current,
                filename: `dashboard_personas_${modulo}_${activeTab}`,
                title: `Dashboard Personas ${modulo === "vida" ? "Vida" : "Salud"} - Resumen ${
                  activeTab === "estadistico" ? "Estadistico" : "Detallado"
                }`,
                subtitle: `${user?.name ?? "Usuario"} | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
              });
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setModulo("vida")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                modulo === "vida"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Vida
            </button>
            <button
              onClick={() => setModulo("salud")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                modulo === "salud"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Salud
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setActiveTab("estadistico")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "estadistico"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Estadístico
            </button>
            <button
              onClick={() => setActiveTab("detallado")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "detallado"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Detallado
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <DateRangeFilter
          dateFrom={dateFrom}
          dateTo={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
        />
        <ProductoFilter value={productoFilter} onChange={setProductoFilter} productos={productos} />
      </div>

      <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
        {activeTab === "estadistico" ? (
          <>
            {modulo === "vida" ? (
              <GestionPeriodKpis items={baseData} dateFrom={dateFrom} dateTo={dateTo} primaOf={primaVida} primaLabel="Prima Básica" />
            ) : (
              <GestionPeriodKpis items={baseData} dateFrom={dateFrom} dateTo={dateTo} primaOf={primaNeta} />
            )}
            <PersonasCharts data={filteredData} modulo={modulo} />
            <WorkflowPerformanceCharts data={filteredData} />
          </>
        ) : modulo === "vida" ? (
          <VidaDetailedSummary data={filteredData} />
        ) : (
          <SaludDetailedSummary data={filteredData} />
        )}
      </div>
    </div>
  );
};

type SeccionGerente = "comercial" | "vida" | "salud" | "riesgos";

const GerenteComercialDashboard = ({ ventas }: { ventas: Venta[] }) => {
  const { user } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [seccion, setSeccion] = useState<SeccionGerente>("comercial");

  // Comercial state
  const [activeTab, setActiveTab] = useState<"statistical" | "detailed">("statistical");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedVendedor, setSelectedVendedor] = useState<string>("all");
  const [productoFilter, setProductoFilter] = useState("all");
  const [personasProducto, setPersonasProducto] = useState("all");
  const [riesgosProducto, setRiesgosProducto] = useState("all");

  // Personas state
  const [ventasVida, setVentasVida] = useState<VentaVida[]>([]);
  const [ventasSalud, setVentasSalud] = useState<VentaSalud[]>([]);
  const [personasLoading, setPersonasLoading] = useState(false);
  const [personasFetched, setPersonasFetched] = useState(false);
  const [personasDateFrom, setPersonasDateFrom] = useState("");
  const [personasDateTo, setPersonasDateTo] = useState("");
  const [personasTab, setPersonasTab] = useState<"estadistico" | "detallado">("estadistico");

  // Riesgos Generales (Daños) state
  const [ventasGenerales, setVentasGenerales] = useState<VentaGenerales[]>([]);
  const [riesgosLoading, setRiesgosLoading] = useState(false);
  const [riesgosFetched, setRiesgosFetched] = useState(false);
  const [riesgosDateFrom, setRiesgosDateFrom] = useState("");
  const [riesgosDateTo, setRiesgosDateTo] = useState("");
  const [riesgosTab, setRiesgosTab] = useState<"estadistico" | "detallado">("estadistico");

  useEffect(() => {
    if ((seccion === "vida" || seccion === "salud") && !personasFetched) {
      setPersonasLoading(true);
      Promise.all([
        VentasVidaService.getAll().catch(() => [] as VentaVida[]),
        VentasSaludService.getAll().catch(() => [] as VentaSalud[]),
      ])
        .then(([vida, salud]) => {
          setVentasVida(vida);
          setVentasSalud(salud);
          setPersonasFetched(true);
        })
        .finally(() => setPersonasLoading(false));
    }
  }, [seccion, personasFetched]);

  useEffect(() => {
    if (seccion === "riesgos" && !riesgosFetched) {
      setRiesgosLoading(true);
      VentasGeneralesService.getAll()
        .catch(() => [] as VentaGenerales[])
        .then((data) => {
          setVentasGenerales(data);
          setRiesgosFetched(true);
        })
        .finally(() => setRiesgosLoading(false));
    }
  }, [seccion, riesgosFetched]);

  // Comercial computed: casos del periodo (prospectos, gestiones y ventas,
  // cada uno por su fecha).
  const productosComercial = useMemo(() => productosDe(ventas), [ventas]);
  const baseVentas = useMemo(() => {
    let result = ventas.filter((v) => matchesProducto(v, productoFilter));
    if (selectedVendedor !== "all") result = result.filter((v) => v.vendedor === selectedVendedor);
    return result;
  }, [ventas, selectedVendedor, productoFilter]);
  const allFilteredVentas = useMemo(
    () => splitPeriod(baseVentas, dateFrom, dateTo).all,
    [baseVentas, dateFrom, dateTo],
  );

  const uniqueVendors = useMemo(
    () => Array.from(new Set(ventas.map((v) => v.vendedor).filter(Boolean))).sort(),
    [ventas],
  );

  // Personas computed
  useEffect(() => setPersonasProducto("all"), [seccion]);
  const personasModulo = seccion === "vida" ? ventasVida : ventasSalud;
  const productosPersonas = useMemo(() => productosDe(personasModulo), [personasModulo]);
  const personasBase = useMemo(
    () => personasModulo.filter((v) => matchesProducto(v, personasProducto)),
    [personasModulo, personasProducto],
  );
  const personasData = useMemo(
    () => splitPeriod(personasBase, personasDateFrom, personasDateTo).all,
    [personasBase, personasDateFrom, personasDateTo],
  );

  // Riesgos Generales computed
  const productosRiesgos = useMemo(() => productosDe(ventasGenerales), [ventasGenerales]);
  const riesgosBase = useMemo(
    () => ventasGenerales.filter((v) => matchesProducto(v, riesgosProducto)),
    [ventasGenerales, riesgosProducto],
  );
  const filteredRiesgos = useMemo(
    () => splitPeriod(riesgosBase, riesgosDateFrom, riesgosDateTo).all,
    [riesgosBase, riesgosDateFrom, riesgosDateTo],
  );

  const seccionLabel: Record<SeccionGerente, string> = {
    comercial: "Comercial",
    vida: "Personas — Vida",
    salud: "Personas — Salud",
    riesgos: "Riesgos Generales — Daños",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {user?.name?.split(" ")[0] ?? "Gerente"}
          </h2>
          <p className="text-slate-500">{seccionLabel[seccion]}</p>
        </div>

        {/* Top section selector */}
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {(["comercial", "vida", "salud", "riesgos"] as SeccionGerente[]).map((s) => (
            <button
              key={s}
              onClick={() => setSeccion(s)}
              className={`rounded-md px-4 py-2 text-sm font-medium capitalize transition-all ${
                seccion === s
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {s === "comercial" ? "Comercial" : s === "vida" ? "Vida" : s === "salud" ? "Salud" : "Riesgos"}
            </button>
          ))}
        </div>
      </div>

      {/* ── Sección Comercial ── */}
      {seccion === "comercial" && (
        <>
          <QuickActions />

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <DateRangeFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onFromChange={setDateFrom}
              onToChange={setDateTo}
            />
            <div className="hidden h-6 w-px bg-slate-200 sm:block" />
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-700">Vendedor:</span>
              <select
                className="rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm text-slate-900 outline-none focus:border-primary"
                value={selectedVendedor}
                onChange={(e) => setSelectedVendedor(e.target.value)}
              >
                <option value="all">Todos</option>
                {uniqueVendors.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
            <ProductoFilter value={productoFilter} onChange={setProductoFilter} productos={productosComercial} />
            <div className="hidden h-6 w-px bg-slate-200 sm:block" />
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
              <button
                onClick={() => setActiveTab("statistical")}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                  activeTab === "statistical" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                Estadístico
              </button>
              <button
                onClick={() => setActiveTab("detailed")}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                  activeTab === "detailed" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                Detallado
              </button>
            </div>
            <DownloadSummaryButton
              onClick={() => {
                if (!summaryRef.current) return;
                void exportDashboardPdf({
                  element: summaryRef.current,
                  filename: `dashboard_gerente_comercial_${activeTab}`,
                  title: `Dashboard Gerente Comercial - Resumen ${
                    activeTab === "statistical" ? "Estadistico" : "Detallado"
                  }`,
                  subtitle: `Vendedor: ${
                    selectedVendedor === "all" ? "Todos" : selectedVendedor
                  } | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
                });
              }}
            />
          </div>

          <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
            {activeTab === "statistical" ? (
              <StatisticalSummary
                data={allFilteredVentas}
                allVentas={ventas}
                baseData={baseVentas}
                dateFrom={dateFrom}
                dateTo={dateTo}
              />
            ) : (
              <DetailedSummary data={allFilteredVentas} />
            )}
          </div>
        </>
      )}

      {/* ── Sección Vida / Salud ── */}
      {(seccion === "vida" || seccion === "salud") && (
        <>
          {personasLoading ? (
            <DashboardSkeleton />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <DateRangeFilter
                  dateFrom={personasDateFrom}
                  dateTo={personasDateTo}
                  onFromChange={setPersonasDateFrom}
                  onToChange={setPersonasDateTo}
                />
                <ProductoFilter value={personasProducto} onChange={setPersonasProducto} productos={productosPersonas} />
                <div className="hidden h-6 w-px bg-slate-200 sm:block" />
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
                  <button
                    onClick={() => setPersonasTab("estadistico")}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      personasTab === "estadistico" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Estadístico
                  </button>
                  <button
                    onClick={() => setPersonasTab("detallado")}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      personasTab === "detallado" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Detallado
                  </button>
                </div>
                <DownloadSummaryButton
                  onClick={() => {
                    if (!summaryRef.current) return;
                    void exportDashboardPdf({
                      element: summaryRef.current,
                      filename: `dashboard_gerente_${seccion}_${personasTab}`,
                      title: `Dashboard Gerente ${seccion === "vida" ? "Vida" : "Salud"} - Resumen ${
                        personasTab === "estadistico" ? "Estadistico" : "Detallado"
                      }`,
                      subtitle: `${personasDateFrom || "Inicio"} - ${personasDateTo || "Hoy"}`,
                    });
                  }}
                />
              </div>

              <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
                {personasTab === "estadistico" ? (
                  <>
                    {seccion === "vida" ? (
                      <GestionPeriodKpis items={personasBase} dateFrom={personasDateFrom} dateTo={personasDateTo} primaOf={primaVida} primaLabel="Prima Básica" />
                    ) : (
                      <GestionPeriodKpis items={personasBase} dateFrom={personasDateFrom} dateTo={personasDateTo} primaOf={primaNeta} />
                    )}
                    <PersonasCharts data={personasData} modulo={seccion as ModuloPersonas} />
                    <WorkflowPerformanceCharts data={personasData} />
                  </>
                ) : seccion === "vida" ? (
                  <VidaDetailedSummary data={personasData} />
                ) : (
                  <SaludDetailedSummary data={personasData} />
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* ── Sección Riesgos Generales (Daños) ── */}
      {seccion === "riesgos" && (
        <>
          {riesgosLoading ? (
            <DashboardSkeleton />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <DateRangeFilter
                  dateFrom={riesgosDateFrom}
                  dateTo={riesgosDateTo}
                  onFromChange={setRiesgosDateFrom}
                  onToChange={setRiesgosDateTo}
                />
                <ProductoFilter value={riesgosProducto} onChange={setRiesgosProducto} productos={productosRiesgos} />
                <div className="hidden h-6 w-px bg-slate-200 sm:block" />
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
                  <button
                    onClick={() => setRiesgosTab("estadistico")}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      riesgosTab === "estadistico" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Estadístico
                  </button>
                  <button
                    onClick={() => setRiesgosTab("detallado")}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      riesgosTab === "detallado" ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Detallado
                  </button>
                </div>
                <DownloadSummaryButton
                  onClick={() => {
                    if (!summaryRef.current) return;
                    void exportDashboardPdf({
                      element: summaryRef.current,
                      filename: `dashboard_gerente_riesgos_${riesgosTab}`,
                      title: `Dashboard Gerente Riesgos Generales - Resumen ${
                        riesgosTab === "estadistico" ? "Estadistico" : "Detallado"
                      }`,
                      subtitle: `${riesgosDateFrom || "Inicio"} - ${riesgosDateTo || "Hoy"}`,
                    });
                  }}
                />
              </div>

              <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
                {riesgosTab === "estadistico" ? (
                  <>
                    <GestionPeriodKpis items={riesgosBase} dateFrom={riesgosDateFrom} dateTo={riesgosDateTo} primaOf={primaNeta} />
                    <DañosCharts data={filteredRiesgos} />
                    <WorkflowPerformanceCharts data={filteredRiesgos} />
                  </>
                ) : (
                  <GeneralesDetailedSummary data={filteredRiesgos} />
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

const AdminDashboard = ({ ventas }: { ventas: Venta[] }) => {
  const { user: dashUser } = useAuth();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<"statistical" | "detailed">(
    "statistical",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedVendedor, setSelectedVendedor] = useState<string>("all");
  const [productoFilter, setProductoFilter] = useState("all");

  const productos = useMemo(() => productosDe(ventas), [ventas]);
  // Casos del periodo: prospectos, gestiones y ventas, cada uno por su fecha.
  const baseVentas = useMemo(() => {
    let result = ventas.filter((venta) => matchesProducto(venta, productoFilter));
    if (selectedVendedor !== "all") {
      result = result.filter((venta) => venta.vendedor === selectedVendedor);
    }
    return result;
  }, [ventas, selectedVendedor, productoFilter]);
  const allFilteredVentas = useMemo(
    () => splitPeriod(baseVentas, dateFrom, dateTo).all,
    [baseVentas, dateFrom, dateTo],
  );

  const uniqueVendors = useMemo(
    () =>
      Array.from(new Set(ventas.map((venta) => venta.vendedor).filter(Boolean))).sort(),
    [ventas],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {getGreeting()}, {dashUser?.name?.split(" ")[0] ?? "Administrador"}
          </h2>
          <p className="text-slate-500">Resumen general de desempeño</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DownloadSummaryButton
            onClick={() => {
              if (!summaryRef.current) return;
              void exportDashboardPdf({
                element: summaryRef.current,
                filename: `dashboard_admin_${activeTab}`,
                title: `Dashboard Admin - Resumen ${
                  activeTab === "statistical" ? "Estadistico" : "Detallado"
                }`,
                subtitle: `Vendedor: ${
                  selectedVendedor === "all" ? "Todos" : selectedVendedor
                } | ${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`,
              });
            }}
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setActiveTab("statistical")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "statistical"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Estadístico
            </button>
            <button
              onClick={() => setActiveTab("detailed")}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "detailed"
                  ? "bg-primary text-white shadow-md"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resumen Detallado
            </button>
          </div>
        </div>
      </div>

      <QuickActions />

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <DateRangeFilter
          dateFrom={dateFrom}
          dateTo={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
        />

        <div className="hidden h-6 w-px bg-slate-200 sm:block" />

        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-700">Vendedor:</span>
          <select
            className="rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm text-slate-900 outline-none focus:border-primary focus:ring-primary"
            value={selectedVendedor}
            onChange={(event) => setSelectedVendedor(event.target.value)}
          >
            <option value="all">Todos</option>
            {uniqueVendors.map((vendor) => (
              <option key={vendor} value={vendor}>
                {vendor}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden h-6 w-px bg-slate-200 sm:block" />

        <ProductoFilter value={productoFilter} onChange={setProductoFilter} productos={productos} />
      </div>
      <div ref={summaryRef} className="space-y-6 bg-slate-50 p-1" data-pdf-sectioned>
        {activeTab === "statistical" ? (
          <StatisticalSummary
            data={allFilteredVentas}
            allVentas={ventas}
            baseData={baseVentas}
            dateFrom={dateFrom}
            dateTo={dateTo}
          />
        ) : (
          <DetailedSummary data={allFilteredVentas} />
        )}
      </div>
    </div>
  );
};

export const DashboardPage = () => {
  const { user, portal } = useAuth();
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  // Personas, Daños y FIA tienen su propio dashboard y no tienen acceso a
  // Gestión Comercial (pedir /api/ventas devolvía 403).
  const usesVentas =
    portal !== "fia" && user?.role !== "personas" && user?.role !== "daños";

  useEffect(() => {
    if (!usesVentas) {
      setLoading(false);
      return;
    }
    const fetchData = async () => {
      setLoading(true);
      try {
        setVentas(await VentasService.getAll());
      } catch {
        setVentas([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [user?.id, user?.role, usesVentas]);

  if (loading) return <DashboardSkeleton />;

  if (portal === "fia") {
    return <FiaDashboard />;
  }

  if (user?.role === "personas") {
    return <PersonasDashboard />;
  }

  if (user?.role === "daños") {
    return <DañosDashboard />;
  }

  if (user?.role === "comercial") {
    return <ComercialDashboard ventas={ventas} />;
  }

  if (user?.role === "gerente_comercial") {
    return <GerenteComercialDashboard ventas={ventas} />;
  }

  return <AdminDashboard ventas={ventas} />;
};
