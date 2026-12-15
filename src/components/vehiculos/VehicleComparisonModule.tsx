import { useEffect, useState } from "react";
import { Check, FileDown, Plus, Trash2 } from "lucide-react";
import { CheckboxField, InputField, SelectField } from "../forms/FormFields";
import { EmptyNotice } from "../ui/EmptyNotice";
import { Notice } from "../ui/Notice";
import { Section } from "../ui/Section";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatusText } from "../ui/StatusText";
import { cn } from "../ui/cn";
import { buttonStyles, fieldStyles, tableStyles } from "../ui/styles";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { formatCurrency, formatNumber } from "../../utils/format";
import {
  COLLECTIVE_COVERAGES,
  INDIVIDUAL_BASE_COVERAGES,
  INDIVIDUAL_SPECIAL_COVERAGES,
  MODE_OPTIONS,
  VEHICLE_COMPANY_LABELS,
  VEHICLE_ORIGIN_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from "./constants";
import {
  buildCollectiveVehicleBreakdowns,
  buildVehicleComparison,
  calculatePortfolioInsuredValue,
  createEmptyVehicle,
  getConfiguredVehicleProviders,
  getVehiclesForMode,
} from "./helpers";
import { generateVehicleComparisonPdf } from "./pdf";
import {
  CoverageRow,
  CoverageValue,
  VehicleClaimsIncrease,
  VehicleCompanyId,
  VehicleComparisonMode,
  VehicleEntry,
  VehicleFieldErrors,
  VehicleQuoteHistory,
  VehicleRate,
} from "./types";
import { VehiculosService } from "../../services/vehiculos.service";

interface ComparisonErrors {
  customerName?: string;
  vehicles: Record<string, VehicleFieldErrors>;
}

const createEmptyErrors = (): ComparisonErrors => ({
  vehicles: {},
});

const createInitialState = () => {
  return {
    mode: "individual" as VehicleComparisonMode,
    customerName: "",
    vehicles: [createEmptyVehicle()],
  };
};

const currentYear = new Date().getFullYear();

interface VehicleComparisonModuleProps {
  rates: VehicleRate[];
  ratesLoading: boolean;
  onHistoryChanged?: () => Promise<void> | void;
}

export const VehicleComparisonModule = ({
  rates,
  ratesLoading,
  onHistoryChanged,
}: VehicleComparisonModuleProps) => {
  const [initialState] = useState(createInitialState);
  const { user } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<VehicleComparisonMode>(initialState.mode);
  const [customerName, setCustomerName] = useState(initialState.customerName);
  const [vehicles, setVehicles] = useState<VehicleEntry[]>(
    initialState.vehicles,
  );
  const [errors, setErrors] = useState<ComparisonErrors>(createEmptyErrors);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [savedHistoryRecord, setSavedHistoryRecord] =
    useState<VehicleQuoteHistory | null>(null);
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<
    VehicleCompanyId[]
  >([]);
  const [hasClaimsIncrease, setHasClaimsIncrease] = useState(false);
  const [claimsIncreaseCompanyId, setClaimsIncreaseCompanyId] =
    useState<VehicleCompanyId | "">("");
  const [claimsIncreasePercentage, setClaimsIncreasePercentage] = useState("");

  const scopedVehicles = getVehiclesForMode(mode, vehicles);
  // Compañías con tasas configuradas para la modalidad actual (opciones del selector).
  const availableProviders = getConfiguredVehicleProviders(mode, rates);
  // Solo se cotizan las compañías seleccionadas por el usuario.
  const activeRates = rates.filter((rate) =>
    selectedCompanyIds.includes(rate.companyId),
  );
  const configuredProviders = getConfiguredVehicleProviders(mode, activeRates);
  const parsedClaimsIncreasePercentage = Number(claimsIncreasePercentage);
  const claimsIncrease: VehicleClaimsIncrease | null =
    hasClaimsIncrease &&
    claimsIncreaseCompanyId &&
    Number.isFinite(parsedClaimsIncreasePercentage) &&
    parsedClaimsIncreasePercentage > 0
      ? {
          companyId: claimsIncreaseCompanyId,
          percentage: parsedClaimsIncreasePercentage,
        }
      : null;
  const comparison = hasGenerated
    ? buildVehicleComparison(mode, scopedVehicles, activeRates, claimsIncrease)
    : { quotes: [], bestQuoteId: undefined as string | undefined };
  const totalInsuredValue = calculatePortfolioInsuredValue(scopedVehicles);
  const baseCoverages =
    mode === "individual" ? INDIVIDUAL_BASE_COVERAGES : COLLECTIVE_COVERAGES;
  // Muestra columnas de coberturas solo para las companias que el usuario
  // realmente selecciono para comparar (antes quedaba fijo en Ficohsa/Davivienda).
  const coverageCompanies = (
    Object.keys(VEHICLE_COMPANY_LABELS) as VehicleCompanyId[]
  ).filter((companyId) => selectedCompanyIds.includes(companyId));

  useEffect(() => {
    void (async () => {
      const draft = await VehiculosService.getDraft().catch(() => null);
      if (draft) {
        setMode(draft.mode);
        setCustomerName(draft.customerName);
        setVehicles(getVehiclesForMode(draft.mode, draft.vehicles));
      }
      setDraftLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    void VehiculosService.saveDraft({
      mode,
      customerName,
      vehicles: getVehiclesForMode(mode, vehicles),
    }).catch(() => undefined);
  }, [customerName, draftLoaded, mode, vehicles]);

  useEffect(() => {
    setSavedHistoryRecord(null);
  }, [
    customerName,
    mode,
    rates,
    vehicles,
    selectedCompanyIds,
    hasClaimsIncrease,
    claimsIncreaseCompanyId,
    claimsIncreasePercentage,
  ]);

  useEffect(() => {
    if (
      claimsIncreaseCompanyId &&
      !selectedCompanyIds.includes(claimsIncreaseCompanyId)
    ) {
      setClaimsIncreaseCompanyId("");
    }
  }, [selectedCompanyIds, claimsIncreaseCompanyId]);

  const setVehicleField = <K extends keyof VehicleEntry>(
    vehicleId: string,
    field: K,
    value: VehicleEntry[K],
  ) => {
    setVehicles((currentVehicles) =>
      currentVehicles.map((vehicle) =>
        vehicle.id === vehicleId ? { ...vehicle, [field]: value } : vehicle,
      ),
    );
    setErrors((currentErrors) => ({
      ...currentErrors,
      vehicles: {
        ...currentErrors.vehicles,
        [vehicleId]: {
          ...currentErrors.vehicles[vehicleId],
          [field]: undefined,
        },
      },
    }));
  };

  const handleModeChange = (nextMode: VehicleComparisonMode) => {
    setMode(nextMode);
    setVehicles((currentVehicles) =>
      getVehiclesForMode(nextMode, currentVehicles),
    );
    setErrors(createEmptyErrors());
    setHasGenerated(false);
  };

  const handleAddVehicle = () => {
    setVehicles((currentVehicles) => [
      ...currentVehicles,
      createEmptyVehicle(),
    ]);
    setHasGenerated(false);
  };

  const handleRemoveVehicle = (vehicleId: string) => {
    setVehicles((currentVehicles) => {
      const nextVehicles = currentVehicles.filter(
        (vehicle) => vehicle.id !== vehicleId,
      );
      return nextVehicles.length > 0 ? nextVehicles : [createEmptyVehicle()];
    });
    setErrors((currentErrors) => {
      const { [vehicleId]: _ignored, ...rest } = currentErrors.vehicles;
      return { ...currentErrors, vehicles: rest };
    });
    setHasGenerated(false);
  };

  const toggleCompany = (companyId: VehicleCompanyId) => {
    setSelectedCompanyIds((current) =>
      current.includes(companyId)
        ? current.filter((id) => id !== companyId)
        : [...current, companyId],
    );
    setHasGenerated(false);
  };

  const selectAllCompanies = () => {
    setSelectedCompanyIds(availableProviders.map((provider) => provider.id));
    setHasGenerated(false);
  };

  const clearCompanies = () => {
    setSelectedCompanyIds([]);
    setHasGenerated(false);
  };

  const resetForm = () => {
    setMode("individual");
    setCustomerName("");
    setVehicles([createEmptyVehicle()]);
    setErrors(createEmptyErrors());
    setSelectedCompanyIds([]);
    setHasClaimsIncrease(false);
    setClaimsIncreaseCompanyId("");
    setClaimsIncreasePercentage("");
    setHasGenerated(false);
    void VehiculosService.clearDraft().catch(() => undefined);
  };

  const validateForm = () => {
    const nextErrors = createEmptyErrors();

    if (!customerName.trim()) {
      nextErrors.customerName =
        mode === "individual"
          ? "Ingresa el nombre del asegurado"
          : "Ingresa el cliente o empresa";
    }

    scopedVehicles.forEach((vehicle) => {
      const vehicleErrors: VehicleFieldErrors = {};
      const insuredValue = Number(vehicle.insuredValue);
      const year = Number(vehicle.year);

      if (!vehicle.origin) vehicleErrors.origin = "Selecciona el origen";
      if (!vehicle.brand.trim()) vehicleErrors.brand = "Ingresa la marca";
      if (!vehicle.type) vehicleErrors.type = "Selecciona el tipo";
      if (!vehicle.model.trim()) vehicleErrors.model = "Ingresa el modelo";
      if (!vehicle.year.trim()) {
        vehicleErrors.year = "Ingresa el año";
      } else if (
        !Number.isInteger(year) ||
        year < 1950 ||
        year > currentYear + 1
      ) {
        vehicleErrors.year = "Ingresa un año valido";
      }
      if (!vehicle.insuredValue.trim()) {
        vehicleErrors.insuredValue = "Ingresa el valor asegurado";
      } else if (!Number.isFinite(insuredValue) || insuredValue <= 0) {
        vehicleErrors.insuredValue = "Ingresa un monto valido";
      }

      if (Object.keys(vehicleErrors).length > 0) {
        nextErrors.vehicles[vehicle.id] = vehicleErrors;
      }
    });

    setErrors(nextErrors);
    return (
      !nextErrors.customerName && Object.keys(nextErrors.vehicles).length === 0
    );
  };

  const buildComparisonSnapshot = () => {
    const nextVehicles = getVehiclesForMode(mode, vehicles);
    const nextComparison = buildVehicleComparison(
      mode,
      nextVehicles,
      activeRates,
      claimsIncrease,
    );
    const nextTotalInsuredValue = calculatePortfolioInsuredValue(nextVehicles);

    return {
      vehicles: nextVehicles,
      comparison: nextComparison,
      totalInsuredValue: nextTotalInsuredValue,
    };
  };

  const persistCurrentComparisonHistory = async (snapshot: {
    vehicles: VehicleEntry[];
    comparison: ReturnType<typeof buildVehicleComparison>;
    totalInsuredValue: number;
  }) => {
    if (savedHistoryRecord) {
      return savedHistoryRecord;
    }

    try {
      const createdRecord = await VehiculosService.createHistory({
        mode,
        customerName: customerName.trim(),
        vehicles: snapshot.vehicles,
        quotes: snapshot.comparison.quotes,
        totalInsuredValue: snapshot.totalInsuredValue,
      });
      setSavedHistoryRecord(createdRecord);
      await onHistoryChanged?.();
      return createdRecord;
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el historial de la cotización",
        "error",
      );
      return null;
    }
  };

  const validateClaimsIncrease = () => {
    if (!hasClaimsIncrease) return true;

    if (!claimsIncreaseCompanyId) {
      toast(
        "Selecciona la aseguradora que aplica el incremento por siniestralidad",
        "error",
      );
      return false;
    }

    if (
      !Number.isFinite(parsedClaimsIncreasePercentage) ||
      parsedClaimsIncreasePercentage <= 0
    ) {
      toast("Ingresa un porcentaje de incremento valido", "error");
      return false;
    }

    return true;
  };

  const generateComparison = async () => {
    if (ratesLoading) {
      toast("Espera a que carguen las tasas configuradas", "error");
      return;
    }

    if (selectedCompanyIds.length === 0) {
      toast("Selecciona al menos una compañía para cotizar", "error");
      return;
    }

    if (configuredProviders.length === 0) {
      toast("No hay tasas configuradas para esta modalidad", "error");
      return;
    }

    if (!validateClaimsIncrease()) {
      return;
    }

    if (!validateForm()) {
      toast(
        "Completa la informacion requerida para generar el cuadro",
        "error",
      );
      return;
    }

    const snapshot = buildComparisonSnapshot();
    setHasGenerated(true);
    await persistCurrentComparisonHistory(snapshot);
    toast("Cuadro comparativo generado", "success");
  };

  const downloadComparisonPdf = async () => {
    if (ratesLoading) {
      toast("Espera a que carguen las tasas configuradas", "error");
      return;
    }

    if (selectedCompanyIds.length === 0) {
      toast("Selecciona al menos una compañía para cotizar", "error");
      return;
    }

    if (configuredProviders.length === 0) {
      toast("No hay tasas configuradas para esta modalidad", "error");
      return;
    }

    if (!validateClaimsIncrease()) {
      return;
    }

    if (!validateForm()) {
      toast(
        "Completa la informacion requerida antes de descargar el PDF",
        "error",
      );
      return;
    }

    const snapshot = buildComparisonSnapshot();
    const historyRecord = await persistCurrentComparisonHistory(snapshot);

    generateVehicleComparisonPdf({
      mode,
      customerName: customerName.trim(),
      vehicles: snapshot.vehicles,
      quotes: snapshot.comparison.quotes,
      totalInsuredValue: snapshot.totalInsuredValue,
      baseCoverages:
        mode === "individual"
          ? INDIVIDUAL_BASE_COVERAGES
          : COLLECTIVE_COVERAGES,
      specialCoverages:
        mode === "individual" ? INDIVIDUAL_SPECIAL_COVERAGES : undefined,
      coverageCompanies,
      vehicleBreakdowns:
        mode === "colectivo"
          ? buildCollectiveVehicleBreakdowns(
              snapshot.vehicles,
              activeRates,
              claimsIncrease,
            )
          : undefined,
      generatedByName: historyRecord?.createdByName ?? user?.name,
      generatedByEmail: historyRecord?.createdByEmail ?? user?.email,
      generatedAt: historyRecord?.createdAt,
    });

    setHasGenerated(true);
    toast("PDF descargado", "success");
  };

  const resumen = [
    { label: "Modalidad", value: mode === "individual" ? "Individual" : "Colectivo" },
    { label: "Vehículos", value: formatNumber(scopedVehicles.length) },
    { label: "Valor asegurado", value: formatCurrency(totalInsuredValue, "L") },
    {
      label: `Aseguradoras (${formatNumber(configuredProviders.length)})`,
      value:
        configuredProviders.map((provider) => VEHICLE_COMPANY_LABELS[provider.id]).join(", ") ||
        "Ninguna seleccionada",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <Section title="Datos de la cotización" bodyClassName="space-y-5 p-4">
            <div>
              <p className={fieldStyles.label}>Modalidad</p>
              <SegmentedControl
                ariaLabel="Modalidad"
                options={MODE_OPTIONS}
                value={mode}
                onChange={handleModeChange}
              />
              <p className={fieldStyles.hint}>
                {MODE_OPTIONS.find((option) => option.value === mode)?.description}
              </p>
            </div>

            <div className="max-w-md">
              <InputField
                label={mode === "individual" ? "Asegurado" : "Cliente / empresa"}
                value={customerName}
                onChange={(event) => {
                  setCustomerName(event.target.value);
                  setErrors((currentErrors) => ({
                    ...currentErrors,
                    customerName: undefined,
                  }));
                }}
                error={errors.customerName}
                required
              />
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] leading-4 tracking-[0.32px] text-slate-600">
                  Compañías a cotizar
                  {selectedCompanyIds.length > 0
                    ? ` (${selectedCompanyIds.length} de ${availableProviders.length})`
                    : ""}
                </p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={selectAllCompanies}
                    disabled={availableProviders.length === 0}
                    className={buttonStyles.link}
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={clearCompanies}
                    disabled={selectedCompanyIds.length === 0}
                    className={buttonStyles.link}
                  >
                    Ninguna
                  </button>
                </div>
              </div>
              {availableProviders.length === 0 ? (
                <p className="text-[13px] leading-5 text-slate-500">
                  {ratesLoading
                    ? "Cargando tasas..."
                    : "No hay compañías con tasas configuradas para esta modalidad."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableProviders.map((provider) => {
                    const isSelected = selectedCompanyIds.includes(provider.id);
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => toggleCompany(provider.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600",
                          isSelected
                            ? "border-primary-600 bg-primary-50 font-medium text-primary-800"
                            : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50",
                        )}
                      >
                        {isSelected ? <Check size={14} /> : null}
                        {VEHICLE_COMPANY_LABELS[provider.id]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 pt-4">
              <CheckboxField
                label="Incluir incremento por siniestralidad"
                hint="Para comparar una renovación cuya aseguradora subió la tasa contra una cotización nueva, en un solo cuadro."
                checked={hasClaimsIncrease}
                onChange={(event) => {
                  setHasClaimsIncrease(event.target.checked);
                  setHasGenerated(false);
                }}
              />

              {hasClaimsIncrease &&
                (selectedCompanyIds.length === 0 ? (
                  <div className="mt-3">
                    <Notice tone="warning">
                      Selecciona primero las compañías a cotizar para indicar cuál tiene el incremento.
                    </Notice>
                  </div>
                ) : (
                  <div className="mt-3 grid max-w-xl gap-4 sm:grid-cols-2">
                    <SelectField
                      label="Aseguradora con incremento"
                      value={claimsIncreaseCompanyId}
                      onChange={(event) => {
                        setClaimsIncreaseCompanyId(event.target.value as VehicleCompanyId | "");
                        setHasGenerated(false);
                      }}
                      options={selectedCompanyIds.map((id) => ({
                        value: id,
                        label: VEHICLE_COMPANY_LABELS[id],
                      }))}
                    />
                    <InputField
                      label="Incremento (%)"
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Ej. 20"
                      value={claimsIncreasePercentage}
                      onChange={(event) => {
                        setClaimsIncreasePercentage(event.target.value);
                        setHasGenerated(false);
                      }}
                    />
                  </div>
                ))}
            </div>
          </Section>

          <Section
            title={mode === "individual" ? "Vehículo" : "Vehículos"}
            count={mode === "individual" ? undefined : scopedVehicles.length}
            bodyClassName="divide-y divide-slate-200"
            actions={
              mode === "colectivo" ? (
                <button type="button" onClick={handleAddVehicle} className={buttonStyles.secondary}>
                  <Plus size={15} />
                  Agregar vehículo
                </button>
              ) : undefined
            }
          >
            {scopedVehicles.map((vehicle, index) => (
              <div key={vehicle.id} className="p-4">
                {mode === "colectivo" && (
                  <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
                    <p className="min-w-0 text-[14px] leading-5 text-slate-900">
                      <span className="text-slate-500">{index + 1}.</span>{" "}
                      {vehicle.brand.trim() || vehicle.model.trim()
                        ? `${vehicle.brand || "Marca"} ${vehicle.model || "Modelo"}`
                        : "Vehículo sin datos"}
                    </p>
                    {scopedVehicles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveVehicle(vehicle.id)}
                        className={buttonStyles.iconDanger}
                        title="Quitar vehículo"
                        aria-label={`Quitar vehículo ${index + 1}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <SelectField
                    label="Agencia o importado"
                    value={vehicle.origin}
                    onChange={(event) =>
                      setVehicleField(vehicle.id, "origin", event.target.value as VehicleEntry["origin"])
                    }
                    options={VEHICLE_ORIGIN_OPTIONS}
                    error={errors.vehicles[vehicle.id]?.origin}
                  />
                  <InputField
                    label="Marca"
                    value={vehicle.brand}
                    onChange={(event) => setVehicleField(vehicle.id, "brand", event.target.value)}
                    error={errors.vehicles[vehicle.id]?.brand}
                  />
                  <SelectField
                    label="Tipo"
                    value={vehicle.type}
                    onChange={(event) =>
                      setVehicleField(vehicle.id, "type", event.target.value as VehicleEntry["type"])
                    }
                    options={VEHICLE_TYPE_OPTIONS}
                    error={errors.vehicles[vehicle.id]?.type}
                  />
                  <InputField
                    label="Modelo"
                    value={vehicle.model}
                    onChange={(event) => setVehicleField(vehicle.id, "model", event.target.value)}
                    error={errors.vehicles[vehicle.id]?.model}
                  />
                  <InputField
                    label="Año"
                    type="number"
                    min={1950}
                    max={currentYear + 1}
                    value={vehicle.year}
                    onChange={(event) => setVehicleField(vehicle.id, "year", event.target.value)}
                    error={errors.vehicles[vehicle.id]?.year}
                  />
                  <InputField
                    label="Valor asegurado (L)"
                    type="number"
                    min={0}
                    step="0.01"
                    value={vehicle.insuredValue}
                    onChange={(event) => setVehicleField(vehicle.id, "insuredValue", event.target.value)}
                    error={errors.vehicles[vehicle.id]?.insuredValue}
                  />
                </div>
              </div>
            ))}
          </Section>
        </div>

        <Section title="Resumen" className="xl:sticky xl:top-28" bodyClassName="p-4">
          <dl className="space-y-3">
            {resumen.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-[12px] leading-4 tracking-[0.32px] text-slate-600">{label}</dt>
                <dd className="text-[14px] leading-5 text-slate-900 tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={generateComparison} className={buttonStyles.primary}>
              Generar cuadro comparativo
            </button>
            <button type="button" onClick={downloadComparisonPdf} className={buttonStyles.secondary}>
              <FileDown size={15} />
              Descargar PDF
            </button>
            <button type="button" onClick={resetForm} className={buttonStyles.ghost}>
              Limpiar
            </button>
          </div>
        </Section>
      </div>

      {hasGenerated && (
        <>
          <Section
            title={`Cuadro comparativo para ${customerName}`}
            description={
              mode === "individual"
                ? "Comparativo de primas para un vehículo individual."
                : `Comparativo consolidado para ${formatNumber(scopedVehicles.length)} vehículos.`
            }
            bodyClassName="overflow-x-auto"
          >
            {comparison.quotes.length === 0 ? (
              <EmptyNotice
                title="No hay aseguradoras configuradas para esta modalidad"
                description="Crea o ajusta tasas en la pestaña Tasas para habilitar el comparativo."
              />
            ) : (
              <table className={tableStyles.table}>
                <thead>
                  <tr>
                    <th className={tableStyles.th}>Aseguradora</th>
                    {PRIMA_COLUMNS.map((column) => (
                      <th key={column.label} className={cn(tableStyles.th, "text-right")}>
                        {column.label}
                      </th>
                    ))}
                    <th className={tableStyles.th}>Estado</th>
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>td]:border-b-0">
                  {comparison.quotes.map((quote) => (
                    <tr key={quote.id} className={tableStyles.row}>
                      <td className={tableStyles.td}>
                        <p className="text-slate-900">{quote.name}</p>
                        {quote.increasedForClaims && (
                          <p className="text-[12px] leading-4 text-slate-500">
                            Incluye siniestralidad (+{formatNumber(quote.claimsIncreasePercentage ?? 0)}%)
                          </p>
                        )}
                      </td>
                      {PRIMA_COLUMNS.map((column) => (
                        <td
                          key={column.label}
                          className={cn(
                            tableStyles.td,
                            tableStyles.num,
                            "whitespace-nowrap",
                            column.label === "Total" && "font-semibold text-slate-900",
                          )}
                        >
                          {quote.supported ? (
                            formatCurrency(column.value(quote) ?? 0, "L")
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      ))}
                      <td className={tableStyles.td}>
                        {quote.supported ? (
                          <StatusText kind="full" tone="positive">Disponible</StatusText>
                        ) : (
                          <StatusText kind="triangle" tone="critical">{quote.unavailableReason}</StatusText>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <div
            className={cn(
              "grid items-start gap-4",
              // Con más de tres compañías no caben dos tablas lado a lado.
              coverageCompanies.length <= 3 && "xl:grid-cols-2",
            )}
          >
            <CoverageTable
              title="Coberturas principales"
              rows={baseCoverages}
              companies={coverageCompanies}
            />
            {mode === "individual" ? (
              <CoverageTable
                title="Coberturas especiales"
                rows={INDIVIDUAL_SPECIAL_COVERAGES}
                companies={coverageCompanies}
              />
            ) : (
              <Notice tone="info">
                En colectivo solo hay coberturas principales; las especiales no están definidas.
              </Notice>
            )}
          </div>
        </>
      )}
    </div>
  );
};

type VehicleQuote = ReturnType<typeof buildVehicleComparison>["quotes"][number];

const PRIMA_COLUMNS: { label: string; value: (quote: VehicleQuote) => number | null | undefined }[] = [
  { label: "Prima bruta", value: (quote) => quote.grossPremium },
  { label: "Descuento", value: (quote) => quote.discount },
  { label: "Prima neta", value: (quote) => quote.netPremium },
  { label: "ISV", value: (quote) => quote.tax },
  { label: "Gastos de emisión", value: (quote) => quote.emission },
  { label: "Total", value: (quote) => quote.total },
];

const CoverageTable = ({
  title,
  rows,
  companies,
}: {
  title: string;
  rows: CoverageRow[];
  companies: VehicleCompanyId[];
}) => (
  <Section title={title} description="Coberturas de referencia" bodyClassName="overflow-x-auto">
    <table className={tableStyles.table}>
      <thead>
        <tr>
          <th className={tableStyles.th}>Cobertura</th>
          {companies.map((companyId) => (
            <th key={companyId} className={cn(tableStyles.th, "text-right")}>
              {VEHICLE_COMPANY_LABELS[companyId]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="[&>tr:last-child>td]:border-b-0">
        {rows.map((row) => (
          <tr key={row.label} className={tableStyles.row}>
            <td className={tableStyles.td}>{row.label}</td>
            {companies.map((companyId) => (
              <td
                key={companyId}
                className={cn(tableStyles.td, tableStyles.num, "whitespace-nowrap text-slate-900")}
              >
                {renderCoverageValue(row[companyId])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </Section>
);

const renderCoverageValue = (value: CoverageValue | undefined) =>
  value === undefined ? "—" : typeof value === "number" ? formatCurrency(value, "L") : value;
