import { useEffect, useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import { useAuth } from "../../hooks/useAuth";
import { CHART_FONT, CHART_INK, SERIES_COLOR, compactNumber } from "../../utils/chartTheme";
import { toDateKey } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";

export interface TrendPoint {
  fecha: string;
  moneda: "L" | "$";
  prima: number;
}

interface TrendChartProps {
  data: TrendPoint[];
  /** Qué se cuenta: "Ventas" o "Gestiones". */
  countLabel: string;
  primaLabel?: string;
}

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;

// Meses corridos entre el primero y el último: un mes sin datos se ve en cero
// en lugar de desaparecer del eje.
const monthsBetween = (first: string, last: string) => {
  const months: string[] = [];
  let year = Number(first.slice(0, 4));
  let month = Number(first.slice(5, 7));
  let key = first;
  while (key <= last && months.length < 240) {
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    key = `${year}-${String(month).padStart(2, "0")}`;
  }
  return months;
};

/** Redibuja cuando carga la tipografía: el canvas no lo hace por sí solo. */
const useFontsReady = () => {
  const [ready, setReady] = useState(() => document.fonts.status === "loaded");
  useEffect(() => {
    let active = true;
    void document.fonts.ready.then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);
  return ready;
};

const PANEL_HEIGHT = 92;
const PANEL_GAP = 40;
const TOP = 26;
const BOTTOM = 26;

/**
 * Tendencia mensual en paneles apilados con el mismo eje de meses: cantidad,
 * prima en lempiras y prima en dólares. Cada medida tiene su propia escala,
 * porque juntas en una sola gráfica no son comparables.
 */
export const TrendChart = ({ data, countLabel, primaLabel = "Prima neta" }: TrendChartProps) => {
  const { portal } = useAuth();
  const fontsReady = useFontsReady();

  const { option, height } = useMemo(() => {
    type Bucket = { count: number; L: number; $: number };
    const byMonth = new Map<string, Bucket>();
    for (const point of data) {
      const key = toDateKey(point.fecha).slice(0, 7);
      const bucket = byMonth.get(key) ?? { count: 0, L: 0, $: 0 };
      bucket.count += 1;
      bucket[point.moneda] += point.prima;
      byMonth.set(key, bucket);
    }
    const keys = Array.from(byMonth.keys()).sort();
    const months = keys.length ? monthsBetween(keys[0], keys[keys.length - 1]) : [];
    const serie = (pick: (bucket: Bucket) => number) =>
      months.map((month) => {
        const bucket = byMonth.get(month);
        return bucket ? Math.round(pick(bucket) * 100) / 100 : 0;
      });

    const panels = [
      {
        name: countLabel,
        values: serie((bucket) => bucket.count),
        format: (value: number) => String(value),
        integer: true,
      },
      {
        name: `${primaLabel} (L)`,
        values: serie((bucket) => bucket.L),
        format: (value: number) => formatCurrency(value, "L"),
        integer: false,
      },
      {
        name: `${primaLabel} ($)`,
        values: serie((bucket) => bucket.$),
        format: (value: number) => formatCurrency(value, "$"),
        integer: false,
      },
      // Sin movimiento en una moneda, su panel no aporta nada.
    ].filter((panel, index) => index === 0 || panel.values.some((value) => value !== 0));

    const top = (index: number) => TOP + index * (PANEL_HEIGHT + PANEL_GAP);

    return {
      height: top(panels.length - 1) + PANEL_HEIGHT + BOTTOM,
      option: {
        textStyle: { fontFamily: CHART_FONT, color: CHART_INK.text },
        animationDuration: 350,
        title: panels.map((panel, index) => ({
          text: panel.name,
          left: 0,
          top: top(index) - 26,
          padding: 0,
          textStyle: { fontSize: 12, fontWeight: 600, color: CHART_INK.title, fontFamily: CHART_FONT },
        })),
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow", shadowStyle: { color: "rgba(13, 27, 38, 0.05)" } },
          backgroundColor: "#fff",
          borderColor: "#E2E7EC",
          borderWidth: 1,
          padding: [8, 12],
          textStyle: { color: CHART_INK.title, fontSize: 12, fontFamily: CHART_FONT },
          formatter: (params: { dataIndex: number }[]) => {
            const index = params[0]?.dataIndex ?? 0;
            const rows = panels
              .map(
                (panel) =>
                  `<div style="display:flex;justify-content:space-between;gap:20px"><span style="color:${CHART_INK.text}">${panel.name}</span><span>${panel.format(panel.values[index])}</span></div>`,
              )
              .join("");
            return `<div style="font-weight:600;margin-bottom:4px">${monthLabel(months[index])}</div>${rows}`;
          },
        },
        axisPointer: { link: [{ xAxisIndex: "all" }] },
        grid: panels.map((_, index) => ({
          left: 52,
          right: 8,
          top: top(index),
          height: PANEL_HEIGHT,
        })),
        xAxis: panels.map((_, index) => ({
          type: "category",
          gridIndex: index,
          data: months.map(monthLabel),
          axisLine: { lineStyle: { color: CHART_INK.axis } },
          axisTick: { show: false },
          axisLabel: {
            show: index === panels.length - 1,
            color: CHART_INK.text,
            fontSize: 12,
            hideOverlap: true,
          },
        })),
        yAxis: panels.map((panel, index) => ({
          type: "value",
          gridIndex: index,
          splitNumber: 2,
          minInterval: panel.integer ? 1 : undefined,
          axisLabel: { color: CHART_INK.text, fontSize: 12, formatter: compactNumber },
          splitLine: { lineStyle: { color: CHART_INK.grid } },
        })),
        series: panels.map((panel, index) => ({
          name: panel.name,
          type: "bar",
          xAxisIndex: index,
          yAxisIndex: index,
          barMaxWidth: 28,
          data: panel.values,
          itemStyle: { color: SERIES_COLOR[portal], borderRadius: [2, 2, 0, 0] },
        })),
      },
    };
  }, [data, countLabel, primaLabel, portal]);

  return (
    <ReactECharts
      key={fontsReady ? "ready" : "loading"}
      option={option}
      notMerge
      style={{ height, width: "100%" }}
    />
  );
};
