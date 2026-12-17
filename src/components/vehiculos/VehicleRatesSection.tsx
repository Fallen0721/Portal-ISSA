import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { SelectFilter } from "../filters/fields";
import { SectionHeader } from "../options/OptionsList";
import { RowActions } from "../tables/RowActions";
import { EmptyNotice } from "../ui/EmptyNotice";
import { FilterBar } from "../ui/FilterBar";
import { Kpi, KpiBand } from "../ui/KpiBand";
import { cn } from "../ui/cn";
import { buttonStyles, surface, tableStyles } from "../ui/styles";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { VehicleRateFormDrawer } from "../forms/VehicleRateFormDrawer";
import { useAuth } from "../../hooks/useAuth";
import { can } from "../../utils/permissions";
import { useToast } from "../../hooks/useToast";
import { VehiculosService } from "../../services/vehiculos.service";
import { formatCurrency } from "../../utils/format";
import { formatDate } from "../../utils/dates";
import {
  MODE_OPTIONS,
  VEHICLE_COMPANY_LABELS,
  VEHICLE_ORIGIN_LABELS,
  VEHICLE_TYPE_LABELS,
} from "./constants";
import { VehicleComparisonMode, VehicleCompanyId, VehicleRate, VehicleRateInput } from "./types";

interface VehicleRatesSectionProps {
  rates: VehicleRate[];
  loading: boolean;
  onRatesChanged: () => Promise<void>;
}

const formatModeLabel = (mode: VehicleComparisonMode) =>
  mode === "individual" ? "Individual" : "Colectivo";

const formatRatePercent = (rate: number) =>
  `${Number((rate * 100).toFixed(4)).toString()}%`;

const formatInsuredRange = (rate: VehicleRate) => {
  if (rate.insuredValueMin === null || rate.insuredValueMin === undefined) {
    if (rate.insuredValueMax === null || rate.insuredValueMax === undefined) {
      return "General";
    }

    return `Hasta ${formatCurrency(rate.insuredValueMax, "L")}`;
  }

  if (rate.insuredValueMax === null || rate.insuredValueMax === undefined) {
    return `Desde ${formatCurrency(rate.insuredValueMin, "L")}`;
  }

  return `${formatCurrency(rate.insuredValueMin, "L")} - ${formatCurrency(
    rate.insuredValueMax,
    "L",
  )}`;
};

/** Por modalidad, tipo de vehículo y suma asegurada mínima. */
const sortRates = (rates: VehicleRate[]) =>
  rates.slice().sort(
    (left, right) =>
      left.mode.localeCompare(right.mode) ||
      VEHICLE_TYPE_LABELS[left.vehicleType].localeCompare(VEHICLE_TYPE_LABELS[right.vehicleType]) ||
      (left.insuredValueMin ?? 0) - (right.insuredValueMin ?? 0),
  );

export const VehicleRatesSection = ({
  rates,
  loading,
  onRatesChanged,
}: VehicleRatesSectionProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [modeFilter, setModeFilter] = useState<VehicleComparisonMode | "">("");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<VehicleRate | null>(null);
  const [rateToDelete, setRateToDelete] = useState<VehicleRate | null>(null);
  const [expandedCompanyId, setExpandedCompanyId] = useState<VehicleCompanyId | null>(
    null,
  );

  const canManageRates = user !== null && can(user, "cotizador_vehiculo", "total");
  const canCreate = canManageRates;
  const canEdit = canManageRates;
  const canDelete = canManageRates;

  const filteredRates = useMemo(
    () =>
      rates.filter((rate) => {
        if (modeFilter && rate.mode !== modeFilter) return false;
        return true;
      }),
    [modeFilter, rates],
  );

  const groupedRates = useMemo(() => {
    const groups = new Map<
      VehicleCompanyId,
      { companyId: VehicleCompanyId; rates: VehicleRate[] }
    >();

    filteredRates.forEach((rate) => {
      const group = groups.get(rate.companyId);
      if (group) {
        group.rates.push(rate);
        return;
      }

      groups.set(rate.companyId, {
        companyId: rate.companyId,
        rates: [rate],
      });
    });

    return Array.from(groups.values()).sort((left, right) =>
      VEHICLE_COMPANY_LABELS[left.companyId].localeCompare(
        VEHICLE_COMPANY_LABELS[right.companyId],
      ),
    );
  }, [filteredRates]);

  const configuredCompanies = useMemo(
    () => new Set(rates.map((rate) => rate.companyId)).size,
    [rates],
  );

  const configuredTypes = useMemo(
    () => new Set(rates.map((rate) => rate.vehicleType)).size,
    [rates],
  );

  const handleCreate = () => {
    setEditingRate(null);
    setIsDrawerOpen(true);
  };

  const handleEdit = (rate: VehicleRate) => {
    setEditingRate(rate);
    setIsDrawerOpen(true);
  };

  const handleSubmit = async (input: VehicleRateInput) => {
    try {
      if (editingRate) {
        await VehiculosService.updateRate(editingRate.id, input);
        toast("Tasa actualizada", "success");
      } else {
        await VehiculosService.createRate(input);
        toast("Tasa creada", "success");
      }

      await onRatesChanged();
      setEditingRate(null);
      setExpandedCompanyId((current) =>
        current ?? input.companyId,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudo guardar la tasa";
      toast(message, "error");
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!rateToDelete) return;

    try {
      await VehiculosService.removeRate(rateToDelete.id);
      toast("Tasa eliminada", "success");
      await onRatesChanged();
      setRateToDelete(null);
      setExpandedCompanyId((current) =>
        current === rateToDelete.companyId ? rateToDelete.companyId : current,
      );
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudo eliminar la tasa",
        "error",
      );
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Tasas"
        description="Por compañía, modalidad, tipo de vehículo, origen y suma asegurada. Los cambios afectan el cálculo del cuadro comparativo."
        action={
          canCreate ? (
            <button type="button" onClick={handleCreate} className={buttonStyles.primary}>
              <Plus size={15} />
              Nueva tasa
            </button>
          ) : null
        }
      />

      <KpiBand>
        <Kpi label="Tasas registradas" value={rates.length} />
        <Kpi label="Compañías configuradas" value={configuredCompanies} />
        <Kpi label="Tipos de vehículo cubiertos" value={configuredTypes} />
      </KpiBand>

      <FilterBar
        resultLabel={`${groupedRates.length} compañía(s), ${filteredRates.length} tasa(s)`}
        onReset={() => setModeFilter("")}
        canReset={modeFilter !== ""}
      >
        <SelectFilter
          label="Modalidad"
          allLabel="Todas"
          value={modeFilter || "all"}
          onChange={(value) => setModeFilter(value === "all" ? "" : (value as VehicleComparisonMode))}
          options={MODE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        />
      </FilterBar>

      {loading ? (
        <div className={cn(surface, "h-56 animate-pulse bg-slate-100")} aria-busy="true" aria-label="Cargando tasas" />
      ) : filteredRates.length === 0 ? (
        <div className={surface}>
          <EmptyNotice
            title="No hay tasas con este filtro"
            description="Ajusta el filtro o registra una nueva tasa para empezar."
          />
        </div>
      ) : (
        <div className={cn(surface, "divide-y divide-slate-200")}>
          {groupedRates.map((group) => {
            const isExpanded = expandedCompanyId === group.companyId;
            const tipos = new Set(group.rates.map((rate) => rate.vehicleType)).size;
            const modos = Array.from(new Set(group.rates.map((rate) => rate.mode)))
              .map(formatModeLabel)
              .join(", ");
            const panelId = `tasas-${group.companyId}`;
            return (
              <div key={group.companyId}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  onClick={() => setExpandedCompanyId(isExpanded ? null : group.companyId)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
                >
                  <ChevronRight
                    size={16}
                    className={cn("shrink-0 text-slate-500 transition-transform", isExpanded && "rotate-90")}
                  />
                  <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <span className="text-[14px] font-semibold leading-5 text-slate-900">
                      {VEHICLE_COMPANY_LABELS[group.companyId]}
                    </span>
                    <span className="text-[12px] leading-4 text-slate-600">
                      {group.rates.length} tasa(s) · {tipos} tipo(s) · {modos}
                    </span>
                  </span>
                </button>
                {isExpanded ? (
                  <div id={panelId} className="overflow-x-auto border-t border-slate-200">
                    <table className={tableStyles.table}>
                      <thead>
                        <tr>
                          <th className={tableStyles.th}>Modalidad</th>
                          <th className={tableStyles.th}>Tipo</th>
                          <th className={tableStyles.th}>Origen</th>
                          <th className={tableStyles.th}>Suma asegurada</th>
                          <th className={cn(tableStyles.th, "text-right")}>Tasa</th>
                          <th className={tableStyles.th}>Actualizado</th>
                          {canManageRates ? (
                            <th className={tableStyles.th}>
                              <span className="sr-only">Acciones</span>
                            </th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody className="[&>tr:last-child>td]:border-b-0">
                        {sortRates(group.rates).map((rate) => (
                          <tr key={rate.id} className={tableStyles.row}>
                            <td className={tableStyles.td}>{formatModeLabel(rate.mode)}</td>
                            <td className={tableStyles.td}>{VEHICLE_TYPE_LABELS[rate.vehicleType]}</td>
                            <td className={tableStyles.td}>
                              {rate.origin ? VEHICLE_ORIGIN_LABELS[rate.origin] : "Todos"}
                            </td>
                            <td className={cn(tableStyles.td, "whitespace-nowrap tabular-nums")}>
                              {formatInsuredRange(rate)}
                            </td>
                            <td className={cn(tableStyles.td, tableStyles.num, "text-slate-900")}>
                              {formatRatePercent(rate.rate)}
                            </td>
                            <td className={cn(tableStyles.td, "whitespace-nowrap text-slate-600 tabular-nums")}>
                              {formatDate(rate.updatedAt, "dd/MM/yyyy HH:mm")}
                            </td>
                            {canManageRates ? (
                              <td className={tableStyles.td}>
                                <RowActions
                                  onEdit={canEdit ? () => handleEdit(rate) : undefined}
                                  onDelete={canDelete ? () => setRateToDelete(rate) : undefined}
                                />
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <VehicleRateFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingRate(null);
        }}
        onSubmit={handleSubmit}
        initialValue={editingRate}
      />

      <ConfirmDialog
        isOpen={Boolean(rateToDelete)}
        onClose={() => setRateToDelete(null)}
        onConfirm={handleDelete}
        title="Eliminar tasa"
        message={
          rateToDelete
            ? `Se eliminará la tasa de ${VEHICLE_COMPANY_LABELS[rateToDelete.companyId]} para ${VEHICLE_TYPE_LABELS[rateToDelete.vehicleType]}.`
            : ""
        }
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
