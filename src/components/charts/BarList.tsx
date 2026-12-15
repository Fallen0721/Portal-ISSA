export interface BarListItem {
  label: string;
  value: number;
}

interface BarListProps {
  items: BarListItem[];
  /** Muestra el porcentaje del total junto al valor. */
  showShare?: boolean;
  formatValue?: (value: number) => string;
  /** Máximo de filas; el resto se agrupa en "Otros". */
  max?: number;
  /** Conserva el orden recibido (etapas) en lugar de ordenar por valor. */
  keepOrder?: boolean;
  emptyLabel?: string;
}

/** Cuenta los elementos por una clave, para alimentar una BarList. */
export const countBy = <T,>(items: T[], keyOf: (item: T) => string): BarListItem[] => {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([label, value]) => ({ label, value }));
};

/** Barras horizontales ordenadas, con el valor escrito en cada fila. */
export const BarList = ({
  items,
  showShare = false,
  formatValue = String,
  max = 8,
  keepOrder = false,
  emptyLabel = "Sin datos en el periodo.",
}: BarListProps) => {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const sorted = keepOrder ? items : [...items].sort((a, b) => b.value - a.value);
  const visible = sorted.length > max ? sorted.slice(0, max - 1) : sorted;
  const rest = sorted.slice(visible.length);
  const restTotal = rest.reduce((sum, item) => sum + item.value, 0);
  const top = Math.max(1, restTotal, ...visible.map((item) => item.value));

  if (total === 0) {
    return <p className="py-8 text-center text-[13px] text-slate-500">{emptyLabel}</p>;
  }

  const row = (item: BarListItem, muted = false) => (
    <li key={item.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
      <span className="truncate text-[13px] leading-[18px] text-slate-800" title={item.label}>
        {item.label}
      </span>
      <span className="text-right text-[13px] leading-[18px] text-slate-900 tabular-nums">
        {formatValue(item.value)}
        {showShare ? (
          <span className="ml-2 inline-block w-9 text-slate-500">
            {Math.round((item.value / total) * 100)}%
          </span>
        ) : null}
      </span>
      <span aria-hidden className="col-span-2 block h-1.5 bg-slate-100">
        <span
          className={`block h-1.5 ${muted ? "bg-slate-400" : "bg-primary-600"}`}
          style={{ width: `${(item.value / top) * 100}%` }}
        />
      </span>
    </li>
  );

  return (
    <ul className="space-y-3">
      {visible.map((item) => row(item))}
      {rest.length > 0 ? row({ label: `Otros (${rest.length})`, value: restTotal }, true) : null}
    </ul>
  );
};
