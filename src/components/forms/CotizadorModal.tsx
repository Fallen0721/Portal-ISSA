import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileDown,
  RefreshCcw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { addDays, parseISO } from "date-fns";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  ComputedQuote,
  Cotizacion,
  CotizacionFormData,
  CotizacionStatus,
  PlanId,
  QuoteStep,
  TravelerType,
} from "../../types/models";
import { CotizacionesService } from "../../services/cotizaciones.service";
import { useAuth } from "../../hooks/useAuth";
import { can } from "../../utils/permissions";
import { useToast } from "../../hooks/useToast";
import { FormSection } from "./Drawer";
import { InputField, SelectField } from "./FormFields";
import { EmptyNotice } from "../ui/EmptyNotice";
import { PageHeader } from "../ui/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatusText } from "../ui/StatusText";
import { cn } from "../ui/cn";
import { buttonStyles, fieldStyles, surface } from "../ui/styles";
import {
  COUNTRY_OPTIONS,
  INSURANCE_OPTIONS,
  PLAN_OPTIONS,
  statusConfig,
  travelerTypeLabel,
} from "../cotizador/constants";
import {
  calculateAge,
  calculateTripDays,
  createDefaultFormData,
  formatInputDate,
  formatInternationalPhone,
  formatUSD,
  getMainTravelerType,
  getPlanById,
  getRecommendedQuoteId,
  getTravelerCounts,
  hasDraftContent,
  normalizeText,
} from "../cotizador/helpers";
import { generateQuotePdf } from "../cotizador/pdf";
import { HistoryItem } from "../cotizador/HistoryItem";

type ErrorField =
  | "selectedPlan"
  | "fullName"
  | "birthDate"
  | "email"
  | "phone"
  | "destination"
  | "departureDate"
  | "returnDate";

const STEPS = ["Plan", "Viaje", "Resultados"] as const;

const VIEW_OPTIONS = [
  { value: "builder", label: "Nueva cotización" },
  { value: "history", label: "Historial" },
] as const;

export const CotizadorModule = () => {
  const destinationRef = useRef<HTMLDivElement | null>(null);
  const { user } = useAuth();
  const canConvert = user !== null && can(user, "ventas", "editar");
  const { toast } = useToast();
  const [activeView, setActiveView] = useState<"builder" | "history">("builder");
  const [step, setStep] = useState<QuoteStep>(1);
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId | "">("");
  const [formData, setFormData] = useState<CotizacionFormData>(createDefaultFormData);
  const [errors, setErrors] = useState<Partial<Record<ErrorField, string>>>({});
  const [isDestinationOpen, setIsDestinationOpen] = useState(false);
  const [history, setHistory] = useState<Cotizacion[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [currentQuoteId, setCurrentQuoteId] = useState<string>();
  const [currentQuoteStatus, setCurrentQuoteStatus] =
    useState<CotizacionStatus | null>(null);

  const selectedPlan = useMemo(
    () => (selectedPlanId ? getPlanById(selectedPlanId) : undefined),
    [selectedPlanId],
  );
  const age = useMemo(() => calculateAge(formData.birthDate), [formData.birthDate]);
  const tripDays = useMemo(() => calculateTripDays(formData), [formData]);
  const { adultCount, childCount } = useMemo(
    () => getTravelerCounts(formData),
    [formData],
  );
  const minDepartureDate = useMemo(
    () => formatInputDate(addDays(parseISO(formData.quoteDate), 5)),
    [formData.quoteDate],
  );
  const filteredCountries = useMemo(() => {
    const query = normalizeText(formData.destination);
    if (!query) return COUNTRY_OPTIONS.slice(0, 90);
    return COUNTRY_OPTIONS.filter((country) =>
      normalizeText(country.label).includes(query),
    ).slice(0, 90);
  }, [formData.destination]);
  const computedQuotes: ComputedQuote[] = useMemo(() => {
    if (!selectedPlan) return [];
    const effectiveDays = Math.max(tripDays, 1);
    const ageFactor = age === null ? 1 : age >= 65 ? 1.35 : age < 18 ? 0.9 : 1;
    const travelersWeight = formData.travelers.reduce(
      (total, traveler) => total + (traveler.type === "adulto" ? 1 : 0.8),
      0,
    );
    return INSURANCE_OPTIONS.map((option) => {
      const base =
        selectedPlan.dailyRate * effectiveDays * ageFactor * travelersWeight * option.factor;
      const price = Number(base.toFixed(2));
      return {
        ...option,
        benefits: [...option.benefits],
        price,
        previousPrice: Number((price * 1.38).toFixed(2)),
        savings: Number((price * 0.38).toFixed(2)),
      };
    });
  }, [selectedPlan, tripDays, age, formData.travelers]);

  const setField = <K extends keyof CotizacionFormData>(
    field: K,
    value: CotizacionFormData[K],
  ) => setFormData((current) => ({ ...current, [field]: value }));

  const updateTravelerType = (index: number, type: TravelerType) => {
    setFormData((current) => ({
      ...current,
      travelers: current.travelers.map((traveler, travelerIndex) =>
        travelerIndex === index ? { ...traveler, type } : traveler,
      ),
    }));
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const items = await CotizacionesService.getAll();
      setHistory(items);
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo cargar el historial", "error");
    } finally {
      setLoadingHistory(false);
    }
  };

  const applyQuote = (quote: Cotizacion) => {
    setFormData(quote.formData);
    setSelectedPlanId(quote.selectedPlanId);
    setStep(3);
    setCurrentQuoteId(quote.id);
    setCurrentQuoteStatus(quote.status);
    setActiveView("builder");
  };

  useEffect(() => {
    if (user) {
      void (async () => {
        const [draft, items] = await Promise.all([
          CotizacionesService.getDraft(),
          CotizacionesService.getAll(),
        ]);
        setHistory(items);
        if (
          draft &&
          hasDraftContent(draft.formData, draft.selectedPlanId, draft.currentQuoteId)
        ) {
          setFormData(draft.formData);
          setSelectedPlanId(draft.selectedPlanId);
          setStep(draft.step);
          setCurrentQuoteId(draft.currentQuoteId);
          setCurrentQuoteStatus(
            items.find((item) => item.id === draft.currentQuoteId)?.status ?? null,
          );
        }
      })().catch(() => undefined);
    }
  }, [user?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!destinationRef.current) return;
      if (destinationRef.current.contains(event.target as Node)) return;
      setIsDestinationOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      if (!hasDraftContent(formData, selectedPlanId, currentQuoteId)) {
        void CotizacionesService.clearDraft();
        return;
      }
      void CotizacionesService.saveDraft({
        formData,
        selectedPlanId,
        step,
        currentQuoteId,
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [formData, selectedPlanId, step, currentQuoteId, user?.id]);

  useEffect(() => {
    setFormData((current) => {
      const next = { ...current };
      if (next.departureDate < minDepartureDate) next.departureDate = minDepartureDate;
      if (next.returnDate < next.departureDate) next.returnDate = next.departureDate;
      if (next.travelers.length !== next.travelersCount) {
        next.travelers = Array.from({ length: next.travelersCount }, (_, index) =>
          next.travelers[index] ?? { id: index + 1, type: "adulto" as TravelerType },
        );
      }
      if (age !== null && next.travelers[0]) {
        next.travelers[0] = { ...next.travelers[0], type: getMainTravelerType(age) };
      }
      return next;
    });
  }, [minDepartureDate, age, formData.travelersCount]);

  const validateStepTwo = () => {
    const nextErrors: Partial<Record<ErrorField, string>> = {};
    if (!formData.fullName.trim()) nextErrors.fullName = "Ingresa el nombre completo";
    if (!formData.birthDate) nextErrors.birthDate = "Selecciona la fecha de nacimiento";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      nextErrors.email = "Ingresa un correo valido";
    }
    if (!formData.phone.trim()) {
      nextErrors.phone = "Ingresa el numero de telefono";
    } else {
      const phone = formData.phone.replace(/[^\d+]/g, "");
      if (phone.startsWith("+")) {
        const parsed = parsePhoneNumberFromString(phone);
        if (!parsed || !parsed.isPossible()) {
          nextErrors.phone = "Ingresa un numero internacional valido";
        }
      }
    }
    if (
      !COUNTRY_OPTIONS.some(
        (country) =>
          normalizeText(country.label) === normalizeText(formData.destination),
      )
    ) {
      nextErrors.destination = "Selecciona un pais valido de la lista";
    }
    if (!formData.departureDate || formData.departureDate < minDepartureDate) {
      nextErrors.departureDate = "La ida debe ser al menos 5 dias después";
    }
    if (!formData.returnDate || formData.returnDate < formData.departureDate) {
      nextErrors.returnDate = "La fecha de regreso debe ser posterior o igual";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const saveQuote = async (status?: CotizacionStatus) => {
    if (!selectedPlan || computedQuotes.length === 0) return null;
    const quote = await CotizacionesService.saveFormalQuote({
      id: currentQuoteId,
      formData,
      selectedPlanId: selectedPlan.id,
      quotes: computedQuotes,
      recommendedQuoteId: getRecommendedQuoteId(computedQuotes),
      status,
    });
    setCurrentQuoteId(quote.id);
    setCurrentQuoteStatus(quote.status);
    await loadHistory();
    return quote;
  };

  const handleNext = async () => {
    if (step === 1) {
      if (!selectedPlanId) {
        setErrors({ selectedPlan: "Selecciona un plan para continuar" });
        return;
      }
      setErrors({});
      setStep(2);
      return;
    }
    if (!validateStepTwo()) return;
    try {
      await saveQuote(currentQuoteStatus ?? "cotizada");
      setStep(3);
      toast("Cotización guardada", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo guardar", "error");
    }
  };

  const handleDownload = (quote?: Cotizacion) => {
    const targetForm = quote?.formData ?? formData;
    const targetPlan = quote ? getPlanById(quote.selectedPlanId) : selectedPlan;
    const targetQuotes = quote?.quotes ?? computedQuotes;
    if (!targetPlan || targetQuotes.length === 0) return;
    generateQuotePdf({ formData: targetForm, selectedPlan: targetPlan, quotes: targetQuotes });
  };

  const handleStatusAction = async (
    status: CotizacionStatus,
    quote?: Cotizacion,
  ) => {
    try {
      const targetId = quote?.id ?? currentQuoteId ?? (await saveQuote("cotizada"))?.id;
      if (!targetId) return;
      if (status === "convertida") {
        await CotizacionesService.convertToVenta(targetId);
        setCurrentQuoteStatus("convertida");
        setActiveView("history");
      } else {
        const updated = await CotizacionesService.updateStatus(targetId, status);
        if (targetId === currentQuoteId) setCurrentQuoteStatus(updated.status);
      }
      await loadHistory();
      toast("Estado actualizado", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo actualizar", "error");
    }
  };

  const currentStatus = currentQuoteStatus ? statusConfig[currentQuoteStatus] : null;
  const isClosed = currentQuoteStatus === "convertida" || currentQuoteStatus === "descartada";
  const recommendedQuoteId = getRecommendedQuoteId(computedQuotes);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cotizador de Viaje"
        actions={
          <SegmentedControl
            ariaLabel="Vista del cotizador"
            options={VIEW_OPTIONS}
            value={activeView}
            onChange={(view) => {
              setActiveView(view);
              if (view === "history") void loadHistory();
            }}
          />
        }
      />

      {activeView === "history" ? (
        loadingHistory ? (
          <div className={cn(surface, "h-44 animate-pulse bg-slate-100")} aria-busy="true" aria-label="Cargando historial" />
        ) : history.length === 0 ? (
          <div className={surface}>
            <EmptyNotice
              title="No hay cotizaciones guardadas todavía"
              description="Las que generes desde Nueva cotización aparecerán aquí."
            />
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((quote) => (
              <HistoryItem
                key={quote.id}
                quote={quote}
                onOpen={applyQuote}
                onDownload={handleDownload}
                onMarkFollowUp={(item) => void handleStatusAction("en_seguimiento", item)}
                onConvert={
                  canConvert ? (item) => void handleStatusAction("convertida", item) : undefined
                }
                onDiscard={(item) => void handleStatusAction("descartada", item)}
              />
            ))}
          </div>
        )
      ) : (
        <div className={surface}>
          <ol className="grid grid-cols-3 border-b border-slate-200" aria-label="Pasos de la cotización">
            {STEPS.map((label, index) => {
              const number = index + 1;
              const isCurrent = step === number;
              const isDone = step > number;
              return (
                <li
                  key={label}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-[13px] leading-5",
                    isCurrent
                      ? "border-primary-600 font-semibold text-slate-900"
                      : isDone
                        ? "border-transparent text-slate-700"
                        : "border-transparent text-slate-500",
                  )}
                >
                  {isDone ? (
                    <Check size={15} className="shrink-0 text-primary-600" aria-label="Completado" />
                  ) : (
                    <span className="tabular-nums">{number}.</span>
                  )}
                  {label}
                </li>
              );
            })}
          </ol>

          <div className="p-4">
            {step === 1 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3" role="group" aria-label="Plan">
                  {PLAN_OPTIONS.map((plan) => {
                    const isSelected = selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedPlanId(plan.id);
                          setErrors((current) => ({ ...current, selectedPlan: undefined }));
                        }}
                        className={cn(
                          "flex flex-col rounded border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600",
                          isSelected
                            ? "border-primary-600 bg-primary-50 ring-1 ring-primary-600"
                            : "border-slate-300 hover:border-slate-400 hover:bg-slate-50",
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-2 text-[14px] font-semibold leading-5 text-slate-900">
                          {plan.name}
                          {isSelected ? <Check size={16} className="shrink-0 text-primary-600" /> : null}
                        </span>
                        <span className="mt-1 text-[13px] leading-5 text-slate-600">{plan.shortDescription}</span>
                        <span className="mt-auto pt-3 text-[20px] leading-7 text-slate-900 tabular-nums">
                          {formatUSD(plan.dailyRate)}
                          <span className="text-[12px] text-slate-500"> por día</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {errors.selectedPlan && <p className={fieldStyles.error}>{errors.selectedPlan}</p>}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <FormSection title="Titular">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InputField label="Nombre completo" value={formData.fullName} onChange={(e) => setField("fullName", e.target.value)} error={errors.fullName} required />
                    <InputField label="Correo" type="email" value={formData.email} onChange={(e) => setField("email", e.target.value)} error={errors.email} required />
                    <div>
                      <InputField label="Nacimiento" type="date" value={formData.birthDate} onChange={(e) => setField("birthDate", e.target.value)} error={errors.birthDate} required />
                      <p className={fieldStyles.hint}>
                        {age !== null ? `${age} años · ` : ""}
                        {legalAge(age)}
                      </p>
                    </div>
                    <InputField label="Teléfono" value={formData.phone} onChange={(e) => setField("phone", formatInternationalPhone(e.target.value))} error={errors.phone} required />
                  </div>
                </FormSection>

                <FormSection title="Viaje">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="relative" ref={destinationRef}>
                      <label htmlFor="cotizador-destino" className={fieldStyles.label}>Destino</label>
                      <input
                        id="cotizador-destino"
                        autoComplete="off"
                        aria-invalid={Boolean(errors.destination)}
                        className={errors.destination ? fieldStyles.inputError : fieldStyles.input}
                        value={formData.destination}
                        onFocus={() => setIsDestinationOpen(true)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setIsDestinationOpen(false);
                        }}
                        onChange={(e) => {
                          setField("destination", e.target.value);
                          setErrors((current) => ({ ...current, destination: undefined }));
                          setIsDestinationOpen(true);
                        }}
                      />
                      {isDestinationOpen && filteredCountries.length > 0 && (
                        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded border border-slate-200 bg-white py-1 shadow-lg">
                          {filteredCountries.map((country) => (
                            <li key={country.value}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setField("destination", country.label);
                                  setErrors((current) => ({ ...current, destination: undefined }));
                                  setIsDestinationOpen(false);
                                }}
                                className="w-full px-3 py-1.5 text-left text-[14px] leading-5 text-slate-800 hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none"
                              >
                                {country.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {errors.destination && <p className={fieldStyles.error}>{errors.destination}</p>}
                    </div>
                    <InputField label="Fecha de ida" type="date" min={minDepartureDate} value={formData.departureDate} onChange={(e) => setField("departureDate", e.target.value)} error={errors.departureDate} required />
                    <InputField label="Fecha de regreso" type="date" min={formData.departureDate} value={formData.returnDate} onChange={(e) => setField("returnDate", e.target.value)} error={errors.returnDate} required />
                    <InputField label="Días" type="number" value={tripDays} readOnly disabled />
                  </div>
                </FormSection>

                <FormSection title="Viajeros">
                  <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                    <div className="w-full sm:w-52">
                      <SelectField label="Cantidad de personas" value={String(formData.travelersCount)} onChange={(e) => setField("travelersCount", Math.max(1, Number(e.target.value) || 1))} options={Array.from({ length: 10 }, (_, index) => ({ value: String(index + 1), label: `${index + 1} persona${index === 0 ? "" : "s"}` }))} />
                    </div>
                    <p className="pb-1.5 text-[13px] leading-5 text-slate-600">
                      Adultos: {adultCount} · Niños: {childCount}
                    </p>
                  </div>
                  <ul className="divide-y divide-slate-100 rounded border border-slate-200">
                    {formData.travelers.map((traveler, index) => {
                      const isMain = index === 0;
                      const mainType = getMainTravelerType(age);
                      return (
                        <li key={traveler.id} className="flex items-center justify-between gap-4 px-3 py-2">
                          <span className="text-[14px] leading-5 text-slate-800">
                            Persona {index + 1}
                            {isMain ? <span className="text-slate-500"> · Titular</span> : null}
                          </span>
                          <select
                            aria-label={`Tipo de la persona ${index + 1}`}
                            className={cn(fieldStyles.select, "w-36")}
                            value={isMain ? mainType : traveler.type}
                            onChange={(e) => updateTravelerType(index, e.target.value as TravelerType)}
                            disabled={isMain}
                          >
                            <option value="adulto">{travelerTypeLabel.adulto}</option>
                            <option value="nino">{travelerTypeLabel.nino}</option>
                          </select>
                        </li>
                      );
                    })}
                  </ul>
                </FormSection>
              </div>
            )}

            {step === 3 && selectedPlan && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold leading-[22px] text-slate-900">{selectedPlan.name}</p>
                    <p className="text-[13px] leading-5 text-slate-600">
                      {formData.fullName} · {tripDays} días · {formData.destination}
                    </p>
                  </div>
                  {currentStatus && (
                    <StatusText kind={currentStatus.kind} tone={currentStatus.tone} className="text-[14px]">
                      {currentStatus.label}
                    </StatusText>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {computedQuotes.map((quote) => {
                    const isRecommended = quote.id === recommendedQuoteId;
                    return (
                      <article
                        key={quote.id}
                        className={cn(
                          "rounded border p-4",
                          isRecommended ? "border-primary-600 ring-1 ring-primary-600" : "border-slate-200",
                        )}
                      >
                        <p className="flex items-baseline justify-between gap-2 text-[12px] leading-4 text-slate-600">
                          {quote.provider}
                          {isRecommended ? <span className="font-semibold text-primary-700">Mejor opción</span> : null}
                        </p>
                        <h3 className="mt-0.5 text-[14px] font-semibold leading-5 text-slate-900">{quote.productName}</h3>
                        <p className="mt-3 text-[20px] leading-7 text-slate-900 tabular-nums">{formatUSD(quote.price)}</p>
                        <p className="text-[12px] leading-4 text-emerald-700 tabular-nums">Ahorro: {formatUSD(quote.savings)}</p>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((current) => (current - 1) as QuoteStep)}
                className={cn(buttonStyles.ghost, "mr-auto")}
              >
                <ArrowLeft size={15} /> Regresar
              </button>
            ) : null}
            {step === 3 ? (
              <>
                {!isClosed && (
                  <button type="button" onClick={() => void handleStatusAction("descartada")} className={buttonStyles.dangerOutline}>
                    <Trash2 size={15} /> Descartar
                  </button>
                )}
                {!isClosed && currentQuoteStatus !== "en_seguimiento" && (
                  <button type="button" onClick={() => void handleStatusAction("en_seguimiento")} className={buttonStyles.secondary}>
                    <RefreshCcw size={15} /> Seguimiento
                  </button>
                )}
                <button type="button" onClick={() => void saveQuote(currentQuoteStatus ?? "cotizada")} className={buttonStyles.secondary}>
                  <Save size={15} /> Guardar
                </button>
                <button type="button" onClick={() => handleDownload()} className={buttonStyles.secondary}>
                  <FileDown size={15} /> Descargar PDF
                </button>
                {!isClosed && canConvert && (
                  <button type="button" onClick={() => void handleStatusAction("convertida")} className={buttonStyles.primary}>
                    <Send size={15} /> Convertir a venta
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={() => void handleNext()} className={cn(buttonStyles.primary, "ml-auto")}>
                Continuar <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const legalAge = (age: number | null) =>
  age === null ? "Completa la fecha de nacimiento" : age >= 18 ? "Mayor de edad" : "Menor de edad";
