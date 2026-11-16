import React, { useMemo, useState } from "react";
import { PieChart, Activity, BarChart } from "lucide-react";
import ReactECharts from "echarts-for-react";
import { Venta } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";
import { DashboardDateFilter } from "../../services/compensation.service";
import { KpiGrid } from "../kpi/KpiGrid";
import { TrendChart } from "../charts/TrendChart";
import { CompensationSummary } from "./CompensationSummary";
import { EmptyState } from "../dashboard/EmptyState";
import { ConversionFunnel } from "../dashboard/ConversionFunnel";
import { VendorDetailSummary } from "./VendorDetailSummary";
import { ProductoBreakdownTable } from "../dashboard/DashboardShared";
import { breakdownByProducto, productoLabel, splitPeriod } from "../../utils/commercialWorkflow";

interface StatisticalSummaryProps {
  /** Casos del periodo (prospectos, gestiones y ventas, cada uno por su fecha). */
  data: Venta[];
  allVentas: Venta[];
  /** Casos filtrados por vendedor/producto sin recortar por periodo (embudo por cohorte). */
  baseData?: Venta[];
  dateFilter?: DashboardDateFilter;
  /** Rango del dashboard ("YYYY-MM-DD"); vacío = sin límite. */
  dateFrom?: string;
  dateTo?: string;
}

type PieMode = "count" | "primaL" | "primaD";

const PIE_MODE_LABELS: Record<PieMode, string> = {
  count: "Cantidad",
  primaL: "Prima L",
  primaD: "Prima $",
};

// Productos con más ventas; el resto se agrupa en "Otros" para que la dona
// siga siendo legible.
const MAX_PIE_PRODUCTS = 7;

export const StatisticalSummary: React.FC<StatisticalSummaryProps> = ({
  data,
  allVentas,
  baseData,
  dateFilter = "mes",
  dateFrom = "",
  dateTo = "",
}) => {
  const { user } = useAuth();
  const [pieMode, setPieMode] = useState<PieMode>("count");
  // Ventas cerradas del periodo según su fecha de cierre.
  const closedData = useMemo(
    () => splitPeriod(data, dateFrom, dateTo).cerradas,
    [data, dateFrom, dateTo],
  );
  const breakdown = useMemo(
    () => breakdownByProducto(data, dateFrom, dateTo, (v) => v.primaNetaAnual),
    [data, dateFrom, dateTo],
  );

  const productOptions = useMemo(() => {
    const valueOf = (ventas: Venta[]) =>
      pieMode === "count"
        ? ventas.length
        : ventas
            .filter((v) => v.moneda === (pieMode === "primaL" ? "L" : "$"))
            .reduce((s, v) => s + v.primaNetaAnual, 0);
    const groups = new Map<string, Venta[]>();
    for (const venta of closedData) {
      const name = productoLabel(venta.producto);
      groups.set(name, [...(groups.get(name) ?? []), venta]);
    }
    const ranked = Array.from(groups.entries())
      .map(([name, ventas]) => ({ name, value: valueOf(ventas) }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
    const pieData =
      ranked.length > MAX_PIE_PRODUCTS
        ? [
            ...ranked.slice(0, MAX_PIE_PRODUCTS),
            {
              name: "Otros",
              value: ranked.slice(MAX_PIE_PRODUCTS).reduce((s, item) => s + item.value, 0),
            },
          ]
        : ranked;

    const currencyFormatter =
      pieMode === "primaL"
        ? (v: number) =>
            `L ${new Intl.NumberFormat("es-HN", { maximumFractionDigits: 0 }).format(v)}`
        : pieMode === "primaD"
          ? (v: number) =>
              `$ ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v)}`
          : undefined;

    return {
      tooltip: {
        trigger: "item",
        ...(currencyFormatter ? { valueFormatter: currencyFormatter } : {}),
      },
      legend: { bottom: "0%", left: "center" },
      series: [
        {
          name: "Productos",
          type: "pie",
          radius: ["40%", "70%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 10, borderColor: "#fff", borderWidth: 2 },
          label: {
            show: true,
            formatter: "{d}%",
            color: "#334155",
            fontSize: 11,
            fontWeight: 600,
          },
          emphasis: {
            label: { show: true, fontSize: 40, fontWeight: "bold" },
          },
          labelLine: { show: true, length: 10, length2: 8 },
          minShowLabelAngle: 6,
          data: pieData,
        },
      ],
    };
  }, [closedData, pieMode]);

  return (
    <div
      className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500"
      data-pdf-sectioned
    >
      <div data-pdf-page-section>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-800">
          <Activity className="text-primary" size={20} />
          Indicadores Clave
        </h3>
        <KpiGrid
          ventas={data}
          allVentas={allVentas}
          dateFilter={dateFilter}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      </div>

      <div data-pdf-page-section>
        <CompensationSummary
          allVentas={allVentas}
          isVendorView={user?.role === "comercial"}
        />
      </div>

      {data.length === 0 ? (
        <EmptyState
          title="Sin ventas en este periodo"
          subtitle="Ajusta el filtro de periodo para ver datos de ventas, graficos y resúmenes."
        />
      ) : (
        <>
          <div className="space-y-8" data-pdf-grid="statistical">
            <div
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
              data-pdf-page-section
            >
              <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-800">
                <BarChart className="text-primary" size={20} />
                Tendencia de Ventas
              </h3>
              <TrendChart data={closedData} viewMode={dateFilter} />
            </div>

            <div
              className="grid grid-cols-1 gap-8 lg:grid-cols-2"
              data-pdf-page-break-before
              data-pdf-page-section
            >
              <div
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
                data-pdf-card
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800">
                    <PieChart className="text-primary" size={20} />
                    Distribución por Producto
                  </h3>
                </div>
                <div className="mb-3 flex gap-1" data-pdf-exclude>
                  {(Object.keys(PIE_MODE_LABELS) as PieMode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setPieMode(mode)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        pieMode === mode
                          ? "bg-slate-800 text-white"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {PIE_MODE_LABELS[mode]}
                    </button>
                  ))}
                </div>
                <ReactECharts
                  option={productOptions}
                  style={{ height: "280px" }}
                />
              </div>

              <div className="h-full" data-pdf-card>
                <ConversionFunnel
                  ventas={baseData ?? data}
                  dateFrom={dateFrom}
                  dateTo={dateTo}
                />
              </div>
            </div>
          </div>

          <ProductoBreakdownTable rows={breakdown} />

          <VendorDetailSummary data={closedData} />
        </>
      )}
    </div>
  );
};
