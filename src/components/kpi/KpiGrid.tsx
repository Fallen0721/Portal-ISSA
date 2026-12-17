import { useMemo } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from "date-fns";
import { Kpi, KpiBand } from "../ui/KpiBand";
import { Prospecto, Venta } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { prospectosEnPeriodo, splitPeriod } from "../../utils/commercialWorkflow";
import { DashboardDateFilter } from "../../services/compensation.service";

interface KpiGridProps {
  ventas: Venta[];
  prospectos: Prospecto[];
  allVentas?: Venta[];
  dateFilter?: DashboardDateFilter;
  /** Rango elegido en el dashboard ("YYYY-MM-DD"); vacío = sin límite. */
  dateFrom?: string;
  dateTo?: string;
}

const TREND_LABELS: Record<DashboardDateFilter, string> = {
  hoy: "vs ayer",
  semana: "vs semana anterior",
  mes: "vs mes anterior",
  anual: "vs año anterior",
};

const key = (date: Date) => format(date, "yyyy-MM-dd");

// Rango del periodo calendario anterior (ayer, semana, mes o año pasado).
const previousRange = (dateFilter: DashboardDateFilter) => {
  const now = new Date();
  if (dateFilter === "hoy") {
    const d = subDays(now, 1);
    return { from: key(d), to: key(d) };
  }
  if (dateFilter === "semana") {
    const d = subWeeks(now, 1);
    return {
      from: key(startOfWeek(d, { weekStartsOn: 1 })),
      to: key(endOfWeek(d, { weekStartsOn: 1 })),
    };
  }
  if (dateFilter === "mes") {
    const d = subMonths(now, 1);
    return { from: key(startOfMonth(d)), to: key(endOfMonth(d)) };
  }
  const d = subYears(now, 1);
  return { from: key(startOfYear(d)), to: key(endOfYear(d)) };
};

const calcTrend = (current: number, previous: number) => {
  // Sin datos en el periodo anterior no hay base de comparación: un "100%"
  // sería engañoso, así que no se muestra tendencia.
  if (previous === 0) return undefined;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { value: Math.abs(pct), isPositive: pct >= 0 };
};

const primaPorMoneda = (ventas: Venta[], moneda: "L" | "$") =>
  ventas.filter((v) => v.moneda === moneda).reduce((sum, v) => sum + v.primaNetaAnual, 0);

export const KpiGrid = ({
  ventas,
  prospectos,
  allVentas,
  dateFilter,
  dateFrom = "",
  dateTo = "",
}: KpiGridProps) => {
  // Cada métrica usa su fecha: prospectos por fecha de registro, gestiones por
  // fecha de cotización y ventas por fecha de cierre (un caso de meses
  // anteriores cerrado en este periodo cuenta en este periodo).
  const period = useMemo(() => splitPeriod(ventas, dateFrom, dateTo), [ventas, dateFrom, dateTo]);
  const totalPrimaL = primaPorMoneda(period.cerradas, "L");
  const totalPrimaD = primaPorMoneda(period.cerradas, "$");
  const ventasPeriodo = period.cerradas.length;
  const gestionesPeriodo = period.gestiones.length;
  const gestionesActivas = period.activas.length;

  const trends = useMemo(() => {
    if (!allVentas || !dateFilter) return null;

    const range = previousRange(dateFilter);
    const prev = splitPeriod(allVentas, range.from, range.to);

    return {
      primaL: calcTrend(totalPrimaL, primaPorMoneda(prev.cerradas, "L")),
      primaD: calcTrend(totalPrimaD, primaPorMoneda(prev.cerradas, "$")),
      ventas: calcTrend(ventasPeriodo, prev.cerradas.length),
      gestiones: calcTrend(gestionesActivas, prev.activas.length),
    };
  }, [allVentas, dateFilter, totalPrimaL, totalPrimaD, ventasPeriodo, gestionesActivas]);

  const trendLabel = dateFilter ? TREND_LABELS[dateFilter] : undefined;

  const tendencia = (trend?: { value: number; isPositive: boolean }) => {
    if (!trend) return undefined;
    const Icon = trend.isPositive ? TrendingUp : TrendingDown;
    return (
      <span className="inline-flex items-center gap-1">
        <Icon size={13} className={trend.isPositive ? "text-emerald-700" : "text-red-600"} />
        {trend.isPositive ? "+" : "−"}
        {trend.value}% {trendLabel}
      </span>
    );
  };

  return (
    <KpiBand data-pdf-page-section>
      <Kpi label="Prospectos" value={prospectosEnPeriodo(prospectos, dateFrom, dateTo).length} />
      <Kpi label="Gestiones del periodo" value={gestionesPeriodo} />
      <Kpi label="Gestiones activas" value={gestionesActivas} caption={tendencia(trends?.gestiones)} />
      <Kpi label="Ventas del periodo" value={ventasPeriodo} caption={tendencia(trends?.ventas)} />
      <Kpi label="Conversión comercial" value={`${period.conversion}%`} />
      <Kpi
        label="Prima neta (L)"
        value={formatCurrency(totalPrimaL, "L")}
        caption={tendencia(trends?.primaL)}
      />
      <Kpi
        label="Prima neta ($)"
        value={formatCurrency(totalPrimaD, "$")}
        caption={tendencia(trends?.primaD)}
      />
    </KpiBand>
  );
};
