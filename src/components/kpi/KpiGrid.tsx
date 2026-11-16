import { useMemo } from "react";
import { Users, FileText, BarChart3, DollarSign, Percent, ClipboardList, UserPlus } from "lucide-react";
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
import { KpiCard } from "./KpiCard";
import { Venta } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { splitPeriod } from "../../utils/commercialWorkflow";
import { DashboardDateFilter } from "../../services/compensation.service";

interface KpiGridProps {
  ventas: Venta[];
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
  allVentas,
  dateFilter,
  dateFrom = "",
  dateTo = "",
}: KpiGridProps) => {
  // Cada métrica usa su fecha: prospectos por fecha de prospecto, gestiones
  // por fecha de ingreso y ventas por fecha de cierre (un caso de meses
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

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Prima Neta (L)"
        value={formatCurrency(totalPrimaL, "L")}
        icon={BarChart3}
        variant="primary"
        trend={trends?.primaL}
        trendLabel={trendLabel}
      />
      <KpiCard
        title="Prima Neta ($)"
        value={formatCurrency(totalPrimaD, "$")}
        icon={DollarSign}
        variant="primary"
        trend={trends?.primaD}
        trendLabel={trendLabel}
      />
      <KpiCard
        title="Ventas del Periodo"
        value={ventasPeriodo.toString()}
        icon={FileText}
        variant="accent"
        trend={trends?.ventas}
        trendLabel={trendLabel}
      />
      <KpiCard
        title="Conversión Comercial"
        value={`${period.conversion}%`}
        icon={Percent}
        variant="accent"
      />
      <KpiCard
        title="Prospectos"
        value={period.prospectos.length.toString()}
        icon={UserPlus}
      />
      <KpiCard
        title="Gestiones del Periodo"
        value={gestionesPeriodo.toString()}
        icon={ClipboardList}
      />
      <KpiCard
        title="Gestiones Activas"
        value={gestionesActivas.toString()}
        icon={Users}
        trend={trends?.gestiones}
        trendLabel={trendLabel}
      />
    </div>
  );
};
