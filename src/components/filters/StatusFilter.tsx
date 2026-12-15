import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { StatusGestion } from "../../types/models";
import { cn } from "../ui/cn";
import { buttonStyles, fieldStyles } from "../ui/styles";
import { usePopover } from "../ui/usePopover";

interface StatusFilterProps {
  statuses: StatusGestion[];
  selected: string[];
  onChange: (value: string[]) => void;
}

/** Filtro de varios status, agrupados por etapa. */
export const StatusFilter = ({ statuses, selected, onChange }: StatusFilterProps) => {
  const { open, toggle, containerRef, triggerRef } = usePopover();

  const groups = useMemo(() => {
    const map = new Map<string, StatusGestion[]>();
    for (const status of statuses) {
      const etapa = status.etapa || "Sin etapa";
      map.set(etapa, [...(map.get(etapa) ?? []), status]);
    }
    return Array.from(map.entries());
  }, [statuses]);

  const toggleStatus = (nombre: string) =>
    onChange(
      selected.includes(nombre) ? selected.filter((s) => s !== nombre) : [...selected, nombre],
    );

  const label =
    selected.length === 0
      ? "Todos"
      : selected.length === 1
        ? selected[0]
        : `${selected.length} seleccionados`;

  return (
    <div ref={containerRef} className="relative min-w-0 max-sm:w-full sm:w-40">
      <span className={fieldStyles.label}>Status</span>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Status: ${label}`}
        className={cn(fieldStyles.select, "flex items-center justify-between gap-2 text-left")}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          size={14}
          className={cn("shrink-0 text-slate-500 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Filtrar por status"
          className="absolute left-0 top-full z-20 mt-1 w-full min-w-[280px] max-w-[calc(100vw-32px)] animate-sp-pop rounded border border-slate-200 bg-white shadow-lg"
        >
          <div className="max-h-72 overflow-y-auto py-1.5">
            {groups.length === 0 ? (
              <p className="px-3 py-4 text-center text-[13px] text-slate-500">
                No hay status configurados.
              </p>
            ) : (
              groups.map(([etapa, items]) => (
                <div key={etapa} className="pb-1.5">
                  <p className="px-3 py-1 text-[12px] font-semibold tracking-[0.32px] text-slate-500">
                    {etapa}
                  </p>
                  {items.map((status) => (
                    <label
                      key={status.id}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-[13px] text-slate-800 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(status.nombre)}
                        onChange={() => toggleStatus(status.nombre)}
                        className="h-4 w-4 shrink-0"
                      />
                      {status.nombre}
                    </label>
                  ))}
                </div>
              ))
            )}
          </div>
          <div className="flex justify-end border-t border-slate-100 px-3 py-2">
            <button
              type="button"
              onClick={() => onChange([])}
              disabled={selected.length === 0}
              className={buttonStyles.link}
            >
              Quitar selección
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
