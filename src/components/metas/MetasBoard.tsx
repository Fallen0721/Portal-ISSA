import { useState } from "react";
import { Plus, X } from "lucide-react";
import { MetaFormDrawer } from "../forms/MetaFormDrawer";
import { SectionHeader } from "../options/OptionsList";
import { RowActionButton } from "../tables/RowActions";
import { EmptyNotice } from "../ui/EmptyNotice";
import { FilterBar, FilterField } from "../ui/FilterBar";
import { SelectFilter } from "../filters/fields";
import { cn } from "../ui/cn";
import { buttonStyles, fieldStyles, surface, tableStyles } from "../ui/styles";
import {
  AppUser,
  META_TIPO_LABELS,
  MetaMensual,
  MetaMensualInput,
  MetaTipo,
} from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { MONTH_NAMES } from "../../utils/months";

export interface MetaResultado {
  /** Escala alcanzada: "90%", "< 80%". */
  escala: string;
  produccion: number;
  /** Bono según la escala; null si no aplica. */
  bono: number | null;
}

interface MetasBoardProps {
  title: string;
  description: string;
  personaLabel: string;
  tipoLabel: string;
  formTitle: string;
  emptyMessage: string;
  tipos: readonly MetaTipo[];
  monedaDe: (tipo: MetaTipo) => "L" | "$";
  resultadoDe: (tipo: MetaTipo, vendedorId: string) => MetaResultado;
  vendedores: AppUser[];
  metas: MetaMensual[];
  loading: boolean;
  mes: number;
  año: number;
  onMesChange: (mes: number) => void;
  onAñoChange: (año: number) => void;
  onAssign: (input: MetaMensualInput) => Promise<boolean>;
  onRemove: (id: string) => Promise<void>;
}

const MetaCell = ({
  meta,
  resultado,
  moneda,
  onRemove,
}: {
  meta: MetaMensual;
  resultado: MetaResultado;
  moneda: "L" | "$";
  onRemove: () => void;
}) => {
  const manualPct = meta.manualPercentage ?? null;
  const manualValue = meta.manualValue ?? null;
  const valor = manualValue ?? resultado.bono;
  return (
    <div className="group/meta flex min-w-[132px] items-start justify-end gap-1">
      <div className="text-right">
        <p className="text-[14px] leading-[18px] text-slate-900 tabular-nums">
          {manualPct !== null ? `${manualPct}%` : resultado.escala}
          {manualPct !== null ? <span className="text-[12px] text-slate-500"> manual</span> : null}
        </p>
        <p className="text-[12px] leading-4 text-slate-500 tabular-nums">
          Prod. {formatCurrency(resultado.produccion, moneda)}
        </p>
        {valor !== null ? (
          <p className="text-[12px] leading-4 text-slate-700 tabular-nums">
            {manualValue !== null ? "Valor manual" : "Bono"} {formatCurrency(valor, moneda)}
          </p>
        ) : null}
      </div>
      <RowActionButton icon={X} onClick={onRemove} title="Quitar meta" danger />
    </div>
  );
};

/** Metas mensuales por persona y tipo: las usan los Catálogos de ISSA y de FIA. */
export const MetasBoard = ({
  title,
  description,
  personaLabel,
  tipoLabel,
  formTitle,
  emptyMessage,
  tipos,
  monedaDe,
  resultadoDe,
  vendedores,
  metas,
  loading,
  mes,
  año,
  onMesChange,
  onAñoChange,
  onAssign,
  onRemove,
}: MetasBoardProps) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [vendedor, setVendedor] = useState<AppUser>();

  const metasMes = metas.filter((meta) => meta.mes === mes && meta.año === año);
  const metaDe = (vendedorId: string, tipo: MetaTipo) =>
    metasMes.find((meta) => meta.vendedorId === vendedorId && meta.tipo === tipo);
  const faltantes = (vendedorId: string) => tipos.filter((tipo) => !metaDe(vendedorId, tipo));

  return (
    <div className="space-y-4">
      <SectionHeader title={title} description={description} />

      <FilterBar>
        <SelectFilter
          label="Mes"
          value={String(mes)}
          onChange={(value) => onMesChange(Number(value))}
          options={MONTH_NAMES.map((name, index) => ({ value: String(index + 1), label: name }))}
          allLabel={null}
        />
        <FilterField label="Año" className="sm:w-24">
          <input
            type="number"
            value={año}
            onChange={(event) => onAñoChange(Number(event.target.value) || new Date().getFullYear())}
            className={fieldStyles.input}
          />
        </FilterField>
      </FilterBar>

      {loading ? (
        <div className={cn(surface, "h-56 animate-pulse bg-slate-100")} aria-busy="true" aria-label="Cargando metas" />
      ) : vendedores.length === 0 ? (
        <div className={surface}>
          <EmptyNotice title={emptyMessage} />
        </div>
      ) : (
        <div className={cn(surface, "overflow-x-auto")}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th className={tableStyles.th}>{personaLabel}</th>
                {tipos.map((tipo) => (
                  <th key={tipo} className={cn(tableStyles.th, "text-right")}>
                    {META_TIPO_LABELS[tipo]}
                  </th>
                ))}
                <th className={cn(tableStyles.th, "sticky right-0 border-l border-l-slate-100")}>
                  <span className="sr-only">Asignar</span>
                </th>
              </tr>
            </thead>
            <tbody className="[&>tr:last-child>td]:border-b-0">
              {vendedores.map((persona) => (
                <tr key={persona.id} className={cn("group", tableStyles.row)}>
                  <td className={cn(tableStyles.td, "text-slate-900")}>{persona.name}</td>
                  {tipos.map((tipo) => {
                    const meta = metaDe(persona.id, tipo);
                    return (
                      <td key={tipo} className={cn(tableStyles.td, "text-right")}>
                        {meta ? (
                          <MetaCell
                            meta={meta}
                            resultado={resultadoDe(tipo, persona.id)}
                            moneda={monedaDe(tipo)}
                            onRemove={() => void onRemove(meta.id)}
                          />
                        ) : (
                          <span className="pr-8 text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td
                    className={cn(
                      tableStyles.td,
                      "sticky right-0 border-l border-l-slate-100 bg-white text-right transition-colors group-hover:bg-slate-50",
                    )}
                  >
                    {faltantes(persona.id).length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setVendedor(persona);
                          setIsDrawerOpen(true);
                        }}
                        className={buttonStyles.ghost}
                      >
                        <Plus size={14} />
                        Asignar
                      </button>
                    ) : (
                      <span className="text-[12px] text-slate-500">Completo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MetaFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={onAssign}
        title={formTitle}
        personaLabel={personaLabel}
        tipoLabel={tipoLabel}
        vendedor={vendedor}
        tiposDisponibles={vendedor ? faltantes(vendedor.id) : []}
        monedaDe={monedaDe}
        mes={mes}
        año={año}
      />
    </div>
  );
};
