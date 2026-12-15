import { useMemo, useState } from "react";
import { Venta } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";
import { DashboardDateFilter } from "../../services/compensation.service";
import { KpiGrid } from "../kpi/KpiGrid";
import { BarList } from "../charts/BarList";
import { TrendChart, type TrendPoint } from "../charts/TrendChart";
import { CompensationSummary } from "./CompensationSummary";
import { EmptyState } from "../dashboard/EmptyState";
import { ConversionFunnel } from "../dashboard/ConversionFunnel";
import { VendorDetailSummary } from "./VendorDetailSummary";
import { ProductoBreakdownTable } from "../dashboard/DashboardShared";
import { Section } from "../ui/Section";
import { SegmentedControl } from "../ui/SegmentedControl";
import { breakdownByProducto, productoLabel, splitPeriod } from "../../utils/commercialWorkflow";
import { formatCurrency } from "../../utils/format";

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

type ModoProducto = "count" | "primaL" | "primaD";

const MODOS_PRODUCTO = [
  { value: "count", label: "Cantidad" },
  { value: "primaL", label: "Prima L" },
  { value: "primaD", label: "Prima $" },
] as const satisfies readonly { value: ModoProducto; label: string }[];

export const StatisticalSummary = ({
  data,
  allVentas,
  baseData,
  dateFilter = "mes",
  dateFrom = "",
  dateTo = "",
}: StatisticalSummaryProps) => {
  const { user } = useAuth();
  const [modo, setModo] = useState<ModoProducto>("count");
  // Ventas cerradas del periodo según su fecha de cierre.
  const closedData = useMemo(
    () => splitPeriod(data, dateFrom, dateTo).cerradas,
    [data, dateFrom, dateTo],
  );
  const breakdown = useMemo(
    () => breakdownByProducto(data, dateFrom, dateTo, (v) => v.primaNetaAnual),
    [data, dateFrom, dateTo],
  );
  const trend = useMemo(() => ventasTrend(closedData), [closedData]);

  const porProducto = useMemo(() => {
    const totals = new Map<string, number>();
    for (const venta of closedData) {
      if (modo !== "count" && venta.moneda !== (modo === "primaL" ? "L" : "$")) continue;
      const name = productoLabel(venta.producto);
      totals.set(name, (totals.get(name) ?? 0) + (modo === "count" ? 1 : venta.primaNetaAnual));
    }
    return Array.from(totals, ([label, value]) => ({ label, value })).filter((item) => item.value > 0);
  }, [closedData, modo]);

  return (
    <>
      <KpiGrid
        ventas={data}
        allVentas={allVentas}
        dateFilter={dateFilter}
        dateFrom={dateFrom}
        dateTo={dateTo}
      />

      <CompensationSummary allVentas={allVentas} isVendorView={user?.role === "comercial"} />

      {data.length === 0 ? (
        <EmptyState
          title="Sin ventas en este periodo"
          subtitle="Ajusta el filtro de periodo para ver gráficas y resúmenes."
        />
      ) : (
        <>
          <VentasTrendSection title="Tendencia de ventas" data={trend} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-pdf-page-section>
            <Section
              title="Ventas por producto"
              actions={
                <div data-pdf-exclude>
                  <SegmentedControl
                    ariaLabel="Medida por producto"
                    options={MODOS_PRODUCTO}
                    value={modo}
                    onChange={setModo}
                  />
                </div>
              }
            >
              <BarList
                items={porProducto}
                showShare
                formatValue={
                  modo === "count"
                    ? undefined
                    : (value) => formatCurrency(value, modo === "primaL" ? "L" : "$")
                }
              />
            </Section>
            <ConversionFunnel ventas={baseData ?? data} dateFrom={dateFrom} dateTo={dateTo} />
          </div>

          <ProductoBreakdownTable rows={breakdown} />

          <VendorDetailSummary data={closedData} />
        </>
      )}
    </>
  );
};

/** Ventas cerradas por mes de cierre. */
export const ventasTrend = (ventas: Venta[]): TrendPoint[] =>
  ventas.map((venta) => ({
    fecha: venta.fechaCierre ?? venta.fechaIngreso,
    moneda: venta.moneda,
    prima: venta.primaNetaAnual,
  }));

export const VentasTrendSection = ({ title, data }: { title: string; data: TrendPoint[] }) => (
  <Section title={title} data-pdf-page-section>
    {data.length > 0 ? (
      <TrendChart data={data} countLabel="Ventas cerradas" />
    ) : (
      <p className="py-8 text-center text-[13px] text-slate-500">Sin ventas cerradas en el periodo.</p>
    )}
  </Section>
);
