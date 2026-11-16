import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { DollarSign, Download, FileText, Package, Percent, TrendingUp, UserPlus, Users } from "lucide-react";
import {
  PeriodItem,
  ProductoBreakdownRow,
  breakdownByProducto,
  isCotizada,
  splitPeriod,
} from "../../utils/commercialWorkflow";
import { formatCurrency } from "../../utils/format";
import { KpiCard } from "../kpi/KpiCard";

// ── Reportería por producto (cambios nov-2026) ────────────────────────────

export const ProductoFilter = ({
  value,
  onChange,
  productos,
}: {
  value: string;
  onChange: (value: string) => void;
  productos: string[];
}) => (
  <div className="flex min-w-0 items-center gap-2">
    <span className="text-sm font-bold text-slate-700">Producto:</span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 max-w-[16rem] truncate rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm text-slate-900 outline-none focus:border-primary"
    >
      <option value="all">Todos</option>
      {productos.map((p) => (
        <option key={p} value={p}>{p}</option>
      ))}
    </select>
  </div>
);

export const ProductoBreakdownTable = ({ rows }: { rows: ProductoBreakdownRow[] }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" data-pdf-page-section>
    <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-500">
      <Package size={16} className="text-primary" />
      Reporte por producto
    </h3>
    {rows.length === 0 ? (
      <p className="py-6 text-center text-sm text-slate-400">Sin datos en el periodo.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-500">
              <th className="py-2 pr-3">Producto</th>
              <th className="py-2 pr-3 text-right">Prospectos</th>
              <th className="py-2 pr-3 text-right">Gestiones</th>
              <th className="py-2 pr-3 text-right">Cerradas</th>
              <th className="py-2 pr-3 text-right">Conversión</th>
              <th className="py-2 pr-3 text-right">Prima (L)</th>
              <th className="py-2 text-right">Prima ($)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.producto} className="border-b border-slate-100 last:border-0">
                <td className="max-w-[16rem] py-2 pr-3 font-medium text-slate-800 [overflow-wrap:anywhere]">{row.producto}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{row.prospectos}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{row.gestiones}</td>
                <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-900">{row.cerradas}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{row.conversion}%</td>
                <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums text-slate-600">{formatCurrency(row.primaL, "L")}</td>
                <td className="whitespace-nowrap py-2 text-right tabular-nums text-slate-600">{formatCurrency(row.primaD, "$")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);

/**
 * Tarjetas de Personas/Daños: prospectos aparte (la etapa de contacto no es
 * gestión realizada), gestiones por fecha de ingreso y ventas por fecha de
 * cierre, más el cuadro por producto.
 */
export const GestionPeriodKpis = <T extends PeriodItem>({
  items,
  dateFrom,
  dateTo,
  primaOf,
  primaLabel = "Prima Neta",
}: {
  items: T[];
  dateFrom: string;
  dateTo: string;
  primaOf: (item: T) => number;
  primaLabel?: string;
}) => {
  const period = useMemo(() => splitPeriod(items, dateFrom, dateTo), [items, dateFrom, dateTo]);
  const breakdown = useMemo(
    () => breakdownByProducto(items, dateFrom, dateTo, primaOf),
    [items, dateFrom, dateTo, primaOf],
  );
  const prima = (moneda: string) =>
    period.cerradas.filter((i) => i.moneda === moneda).reduce((s, i) => s + (primaOf(i) || 0), 0);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4" data-pdf-page-section>
        <KpiCard title="Prospectos" value={String(period.prospectos.length)} icon={UserPlus} variant="neutral" />
        <KpiCard title="Gestiones del Periodo" value={String(period.gestiones.length)} icon={FileText} variant="neutral" />
        <KpiCard title="Ventas Cerradas" value={String(period.cerradas.length)} icon={TrendingUp} variant="primary" />
        <KpiCard title="Conversión" value={`${period.conversion}%`} icon={Percent} variant="primary" />
        <KpiCard title="Gestiones Pendientes" value={String(period.activas.length)} icon={Users} variant="neutral" />
        <KpiCard title={`${primaLabel} (L)`} value={formatCurrency(prima("L"), "L")} icon={DollarSign} variant="neutral" />
        <KpiCard title={`${primaLabel} ($)`} value={formatCurrency(prima("$"), "$")} icon={DollarSign} variant="accent" />
      </div>
      <ProductoBreakdownTable rows={breakdown} />
    </>
  );
};

// Piezas de dashboard reutilizadas por los distintos roles (Comercial,
// Personas, Daños, FIA...) para no duplicar la misma tarjeta/gráfica en cada
// dashboard nuevo.

export const DateRangeFilter = ({
  dateFrom,
  dateTo,
  onFromChange,
  onToChange,
}: {
  dateFrom: string;
  dateTo: string;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
}) => (
  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <span className="text-sm font-bold text-slate-700">Período:</span>
    <div className="flex items-center gap-2">
      <label className="text-xs text-slate-500">Desde</label>
      <input
        type="date"
        value={dateFrom}
        onChange={(e) => onFromChange(e.target.value)}
        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
      />
    </div>
    <div className="flex items-center gap-2">
      <label className="text-xs text-slate-500">Hasta</label>
      <input
        type="date"
        value={dateTo}
        onChange={(e) => onToChange(e.target.value)}
        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
      />
    </div>
    {(dateFrom || dateTo) && (
      <button
        type="button"
        onClick={() => { onFromChange(""); onToChange(""); }}
        className="text-xs text-slate-400 underline hover:text-slate-600"
      >
        Limpiar
      </button>
    )}
  </div>
);

export const DownloadSummaryButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
  >
    <Download size={16} />
    Descargar PDF
  </button>
);

const MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const formatMonth = (m: string) => {
  const [year, month] = m.split("-");
  return `${MONTH_NAMES[parseInt(month) - 1]} ${year.slice(2)}`;
};

export const makePieOption = (items: { name: string; value: number }[], seriesName: string) => ({
  tooltip: { trigger: "item" as const, formatter: "{b}: {c} ({d}%)" },
  legend: { bottom: 0, left: "center", type: "scroll" as const, textStyle: { fontSize: 11 } },
  series: [{
    name: seriesName,
    type: "pie",
    radius: ["40%", "65%"],
    center: ["50%", "44%"],
    avoidLabelOverlap: false,
    itemStyle: { borderRadius: 8, borderColor: "#fff", borderWidth: 2 },
    label: { show: true, formatter: "{d}%", fontSize: 11, fontWeight: "bold" as const },
    emphasis: { label: { show: true, fontSize: 16, fontWeight: "bold" as const } },
    labelLine: { show: true },
    data: items,
  }],
});

export type DashboardWorkflowItem = {
  vendedor: string;
  status: string;
  resultadoComercial: "pendiente" | "ganada" | "perdida" | "cancelada";
  fechaCotizacion?: string | null;
};

export const WorkflowPerformanceCharts = ({ data }: { data: DashboardWorkflowItem[] }) => {
  const vendorOption = useMemo(() => {
    const counts: Record<string, number> = {};
    data.filter((item) => item.status === "Cerrado").forEach((item) => {
      const key = item.vendedor || "Sin vendedor";
      counts[key] = (counts[key] || 0) + 1;
    });
    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return {
      tooltip: { trigger: "axis" as const },
      grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
      xAxis: { type: "value" as const, minInterval: 1 },
      yAxis: { type: "category" as const, data: rows.map(([name]) => name) },
      series: [{ type: "bar" as const, data: rows.map(([, value]) => value), itemStyle: { color: "#005aa7", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right" as const } }],
    };
  }, [data]);

  const funnelOption = useMemo(() => {
    const quoted = data.filter(isCotizada).length;
    const pending = data.filter((item) => item.resultadoComercial === "pendiente").length;
    const won = data.filter((item) => item.status === "Cerrado").length;
    return {
      tooltip: { trigger: "item" as const, formatter: "{b}: {c}" },
      series: [{ type: "funnel" as const, left: "10%", width: "80%", label: { show: true, position: "inside" as const, color: "#fff", fontWeight: "bold" as const }, data: [
        { name: "Cotizadas", value: quoted, itemStyle: { color: "#005aa7" } },
        { name: "Pendientes", value: pending, itemStyle: { color: "#de5b14" } },
        { name: "Cerradas", value: won, itemStyle: { color: "#0d9488" } },
      ] }],
    };
  }, [data]);

  return <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" data-pdf-page-section>
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Producción por vendedor</h3><ReactECharts option={vendorOption} style={{ height: "280px" }} /></div>
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="mb-3 text-sm font-bold uppercase text-slate-500">Embudo comercial</h3><ReactECharts option={funnelOption} style={{ height: "280px" }} /></div>
  </div>;
};
