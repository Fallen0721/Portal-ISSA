import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer, DrawerFooter, FormSection } from "./Drawer";
import { FieldHint, InputField, SelectField, StatusSelectField, TextAreaField } from "./FormFields";
import { Notice } from "../ui/Notice";
import { buttonStyles } from "../ui/styles";
import {
  ALIANZA_TIPO_OPTIONS,
  AlianzaTipo,
  Venta,
  VentaMutationInput,
  Canal,
  StatusGestion,
  CatalogItem,
} from "../../types/models";
import { StatusesService } from "../../services/statuses.service";
import { ProductosService } from "../../services/productos.service";
import { CompaniasService } from "../../services/companias.service";
import { CanalesService } from "../../services/canales.service";
import { VendedoresService } from "../../services/vendedores.service";
import { useAuth } from "../../hooks/useAuth";
import { canManageAll } from "../../utils/permissions";
import { CANCELLATION_REASONS, DATE_LABELS, LOSS_REASONS, requierePoliza } from "../../utils/commercialWorkflow";
import { toDateKey, toNullableDateKey } from "../../utils/dates";
import { CotizacionesPanel } from "../gestion/CotizacionesPanel";
import { createCotizacionesGestionService } from "../../services/cotizacionesGestion.service";

const cotizacionesService = createCotizacionesGestionService("/api/ventas");

interface VentaFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** true/void = guardado; false = falló (ya avisado); string = mensaje de error a mostrar. */
  onSubmit: (venta: VentaMutationInput) => Promise<boolean | string> | boolean | string;
  initialData?: Venta;
  /** Abre directamente una cotización nueva con otra compañía. */
  autoNewCotizacion?: boolean;
  /** Las cotizaciones cambiaron desde el panel (se guardan al momento). */
  onCotizacionesSaved?: () => void;
}

const localDateString = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const emptyForm: VentaMutationInput = {
  no: "",
  fechaIngreso: "",
  fechaVigencia: null,
  fechaCierre: null,
  fechaCotizacion: null,
  fechaIngresoCompania: null,
  resultadoComercial: "pendiente",
  motivoPerdida: null,
  motivoCancelacion: null,
  asegurado: "",
  vendedor: "",
  tipo: "Nueva",
  producto: "",
  compania: "",
  status: "Cotización en proceso",
  moneda: "L",
  sumaAsegurada: 0,
  primaNetaAnual: 0,
  canal: Canal.VENTA_DIRECTA,
  alianza: "",
  alianzaOrigen: null,
  alianzaUbicacion: null,
  alianzaTipo: null,
  diasProceso: 0,
  observaciones: "",
};

// Máximo de una columna DECIMAL(15,2) en la base de datos.
const MAX_AMOUNT = 9999999999999.99;

// Agrega el valor guardado si ya no está en el catálogo, para que el select
// no aparezca vacío ni bloquee el guardado al editar.
const withCurrent = (
  options: { value: string; label: string }[],
  current: string | null | undefined,
  suffix = " (histórico)",
) =>
  current && !options.some((option) => option.value === current)
    ? [{ value: current, label: `${current}${suffix}` }, ...options]
    : options;

export const VentaFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  autoNewCotizacion = false,
  onCotizacionesSaved,
}: VentaFormDrawerProps) => {
  const { user } = useAuth();
  const isElevated = user !== null && canManageAll(user);

  const [formData, setFormData] = useState<VentaMutationInput>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statuses, setStatuses] = useState<StatusGestion[]>([]);
  const [productos, setProductos] = useState<CatalogItem[]>([]);
  const [companias, setCompanias] = useState<CatalogItem[]>([]);
  const [canales, setCanales] = useState<CatalogItem[]>([]);
  const [vendedores, setVendedores] = useState<CatalogItem[]>([]);
  const [formError, setFormError] = useState("");
  const formErrorRef = useRef<HTMLDivElement>(null);
  // El error queda al final de un formulario largo: llevarlo a la vista.
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [formError]);
  // Compañía elegida entre las cotizaciones: fija compañía/producto de la gestión.
  const [companiaElegida, setCompaniaElegida] = useState<string | null>(null);
  // Con cotizaciones registradas, la compañía se maneja en ellas.
  const [conCotizaciones, setConCotizaciones] = useState(false);
  const userNameRef = useRef<string | undefined>(undefined);
  userNameRef.current = user?.name ?? undefined;

  useEffect(() => {
    setFormError("");
    setCompaniaElegida(null);
    setConCotizaciones(false);
    if (initialData) {
      setFormData({
        no: initialData.no,
        fechaIngreso: toDateKey(initialData.fechaIngreso),
        fechaVigencia: toNullableDateKey(initialData.fechaVigencia),
        fechaCierre: initialData.fechaCierre
          ? toDateKey(initialData.fechaCierre)
          : null,
        fechaCotizacion: toNullableDateKey(initialData.fechaCotizacion),
        fechaIngresoCompania: toNullableDateKey(initialData.fechaIngresoCompania),
        resultadoComercial: initialData.resultadoComercial,
        motivoPerdida: initialData.motivoPerdida ?? null,
        motivoCancelacion: initialData.motivoCancelacion ?? null,
        asegurado: initialData.asegurado,
        vendedor: initialData.vendedor,
        tipo: initialData.tipo,
        producto: initialData.producto,
        compania: initialData.compania,
        status: initialData.status,
        moneda: initialData.moneda,
        sumaAsegurada: initialData.sumaAsegurada,
        primaNetaAnual: initialData.primaNetaAnual,
        canal: initialData.canal,
        alianza: initialData.alianza || "",
        alianzaOrigen: initialData.alianzaOrigen ?? null,
        alianzaUbicacion: initialData.alianzaUbicacion ?? null,
        alianzaTipo: initialData.alianzaTipo ?? null,
        diasProceso: initialData.diasProceso,
        ownerUserId: initialData.ownerUserId,
        observaciones: initialData.observaciones || "",
        source: initialData.source,
        cotizacionId: initialData.cotizacionId,
      });
      return;
    }

    setFormData({ ...emptyForm, fechaIngreso: localDateString(), vendedor: userNameRef.current ?? "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    StatusesService.getAll("comercial")
      .then(setStatuses)
      .catch(() => setStatuses([]));
    // Gestión Comercial es siempre del Portal ISSA.
    ProductosService.getAll(undefined, undefined, "issa")
      .then(setProductos)
      .catch(() => setProductos([]));
    CompaniasService.getAll(undefined, "issa")
      .then(setCompanias)
      .catch(() => setCompanias([]));
    CanalesService.getAll("issa")
      .then(setCanales)
      .catch(() => setCanales([]));
    if (isElevated) {
      VendedoresService.getAll("issa")
        .then(setVendedores)
        .catch(() => setVendedores([]));
    }
  }, [isOpen, isElevated]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    // Producto y compañía son opcionales en cualquier status.
    setFormError("");
    setIsSubmitting(true);
    try {
      const result = await onSubmit(formData);
      if (typeof result === "string") {
        setFormError(result);
      } else if (result !== false) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = <K extends keyof VentaMutationInput>(
    field: K,
    value: VentaMutationInput[K],
  ) => {
    setFormData((current) => {
      const next = { ...current, [field]: value };
      if (field === "status") {
        const selected = statuses.find((status) => status.nombre === value);
        if (selected) next.resultadoComercial = selected.resultado;
      }
      // Limpiar los datos de alianza al cambiar canal si no es Fusiona2.
      if (field === "canal" && value !== Canal.FUSIONA2) {
        next.alianza = "";
        next.alianzaOrigen = null;
        next.alianzaUbicacion = null;
        next.alianzaTipo = null;
      }
      return next;
    });
  };

  const selectedStatus = useMemo(
    () => statuses.find((status) => status.nombre === formData.status),
    [statuses, formData.status],
  );
  const currentResult = selectedStatus?.resultado ?? formData.resultadoComercial;
  // Al cerrar hacen falta los datos de la póliza. Una venta que ya estaba en ese
  // status sin tenerlos se puede seguir editando.
  const exigePoliza = requierePoliza(selectedStatus);
  const entraAlStatus = initialData?.status !== formData.status;
  const polizaRequerida = exigePoliza && (entraAlStatus || Boolean(initialData?.no));
  const vigenciaRequerida = exigePoliza && (entraAlStatus || Boolean(initialData?.fechaVigencia));

  const statusGroups = useMemo((): [string, string[]][] => {
    const groups = new Map<string, string[]>();
    for (const status of statuses) {
      const etapa = status.etapa || "Sin etapa";
      groups.set(etapa, [...(groups.get(etapa) ?? []), status.nombre]);
    }
    return Array.from(groups.entries());
  }, [statuses]);

  const productoOptions = withCurrent(
    productos.map((p) => ({ value: p.nombre, label: p.nombre })),
    formData.producto,
  );

  const companiaOptions = withCurrent(
    companias.map((c) => ({ value: c.nombre, label: c.nombre })),
    formData.compania,
  );

  const canalOptions = withCurrent(
    canales.length > 0
      ? canales.map((c) => ({ value: c.nombre, label: c.nombre }))
      : Object.values(Canal).map((canal) => ({ value: canal, label: canal })),
    formData.canal,
  );

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Editar gestión" : "Nueva gestión"}
      width="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Solo con el drawer abierto: se monta de nuevo en cada apertura y así
            toma los datos actuales de la gestión (y no los de la vez anterior). */}
        {isOpen && initialData && (
          <CotizacionesPanel
            service={cotizacionesService}
            registroId={initialData.id}
            catalogArea="comercial"
            canEdit
            resultado={initialData.resultadoComercial}
            cotizada={Boolean(initialData.fechaCotizacion)}
            onSaved={onCotizacionesSaved}
            autoOpenNew={autoNewCotizacion}
            defaults={{
              asegurado: formData.asegurado,
              vendedor: formData.vendedor,
              producto: formData.producto,
              moneda: formData.moneda,
              sumaAsegurada: formData.sumaAsegurada || null,
              prima: formData.primaNetaAnual || null,
            }}
            onChange={(list) => {
              const elegida = list.find((item) => item.elegida);
              setCompaniaElegida(elegida?.compania ?? null);
              setConCotizaciones(list.length > 0);
              // La gestión refleja la elegida o la única que tiene.
              const principal = elegida ?? (list.length === 1 ? list[0] : null);
              setFormData((current) => {
                const fuente =
                  principal ??
                  (list.length > 0 && !list.some((item) => item.compania === current.compania)
                    ? list[0]
                    : null);
                if (!fuente) return current;
                return {
                  ...current,
                  compania: fuente.compania,
                  producto: fuente.producto ?? current.producto,
                  moneda: fuente.moneda,
                  sumaAsegurada: fuente.sumaAsegurada ?? current.sumaAsegurada,
                  primaNetaAnual: fuente.prima ?? current.primaNetaAnual,
                };
              });
            }}
          />
        )}

        <FormSection title="Datos del asegurado">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              label="No. Póliza / Referencia"
              type="text"
              value={formData.no}
              onChange={(event) => handleChange("no", event.target.value)}
              maxLength={120}
              required={polizaRequerida}
            />
            <InputField
              label={DATE_LABELS.prospecto}
              type="date"
              value={formData.fechaIngreso}
              onChange={(event) => handleChange("fechaIngreso", event.target.value)}
              required
            />
          </div>

          <InputField
            label="Asegurado"
            value={formData.asegurado}
            onChange={(event) => handleChange("asegurado", event.target.value)}
            maxLength={190}
            required
          />

          {/* Vendedor: dropdown del catálogo para roles elevados, input fijo para el resto */}
          {isElevated ? (
            <SelectField
              label="Vendedor"
              value={formData.vendedor || ""}
              onChange={(event) => handleChange("vendedor", event.target.value)}
              options={withCurrent(
                vendedores.map((v) => ({ value: v.nombre, label: v.nombre })),
                formData.vendedor,
                formData.vendedor === user?.name ? "" : undefined,
              )}
            />
          ) : (
            <InputField
              label="Vendedor"
              value={formData.vendedor || user?.name || ""}
              disabled
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Tipo Venta"
              value={formData.tipo}
              onChange={(event) => handleChange("tipo", event.target.value)}
              options={[
                { value: "Nueva", label: "Nueva" },
                { value: "Renovacion", label: "Renovación" },
                { value: "Inclusion", label: "Inclusión" },
                { value: "Asignacion", label: "Asignación" },
              ]}
              required
            />
            <SelectField
              label="Canal"
              value={formData.canal}
              onChange={(event) => {
                handleChange("canal", event.target.value as Canal);
              }}
              options={canalOptions}
              required
            />
          </div>

          {/* Datos de alianza: solo visible cuando el canal es Fusiona2 */}
          {formData.canal === Canal.FUSIONA2 && (
            <div className="space-y-3 rounded border border-slate-200 bg-slate-50 p-4">
              <p className="text-[13px] font-semibold text-slate-900">Datos de la alianza (Fusiona2)</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  label="Alianza / Nombre del vendedor"
                  value={formData.alianza || ""}
                  onChange={(event) => handleChange("alianza", event.target.value)}
                  maxLength={190}
                  placeholder="Nombre del vendedor de la alianza"
                />
                <InputField
                  label="De dónde"
                  value={formData.alianzaOrigen ?? ""}
                  onChange={(event) =>
                    handleChange("alianzaOrigen", event.target.value || null)
                  }
                  maxLength={190}
                  placeholder="Ej: Grupo Q"
                />
                <InputField
                  label="Ubicación"
                  value={formData.alianzaUbicacion ?? ""}
                  onChange={(event) =>
                    handleChange("alianzaUbicacion", event.target.value || null)
                  }
                  maxLength={190}
                  placeholder="Ubicación de la alianza"
                />
                <SelectField
                  label="Tipo de alianza"
                  value={formData.alianzaTipo ?? ""}
                  onChange={(event) =>
                    handleChange(
                      "alianzaTipo",
                      (event.target.value || null) as AlianzaTipo | null,
                    )
                  }
                  options={ALIANZA_TIPO_OPTIONS}
                />
              </div>
            </div>
          )}
        </FormSection>

        <FormSection title="Producto y montos">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Producto"
              value={formData.producto}
              onChange={(event) => handleChange("producto", event.target.value)}
              options={productoOptions}
              disabled={Boolean(companiaElegida)}
            />
            <SelectField
              label="Compañía"
              value={formData.compania}
              onChange={(event) => handleChange("compania", event.target.value)}
              options={companiaOptions}
              disabled={conCotizaciones}
            />
          </div>
          <FieldHint>
            {companiaElegida
              ? `Compañía y producto vienen de la cotización elegida (${companiaElegida}). Para corregirlos, edita esa cotización.`
              : conCotizaciones
                ? "La compañía se cambia en las cotizaciones de arriba."
                : "Al guardar con una compañía, su cotización se registra sola."}
          </FieldHint>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField
              label="Moneda"
              value={formData.moneda}
              onChange={(event) =>
                handleChange("moneda", event.target.value as Venta["moneda"])
              }
              options={[
                { value: "L", label: "Lempiras" },
                { value: "$", label: "Dólares" },
              ]}
              required
            />
            <InputField
              label="Suma Asegurada"
              type="number"
              min={0}
              step="0.01"
              max={MAX_AMOUNT}
              value={formData.sumaAsegurada || ""}
              onChange={(event) =>
                handleChange("sumaAsegurada", parseFloat(event.target.value) || 0)
              }
            />
            <InputField
              label="Prima Neta"
              type="number"
              min={0}
              step="0.01"
              max={MAX_AMOUNT}
              value={formData.primaNetaAnual || ""}
              onChange={(event) =>
                handleChange(
                  "primaNetaAnual",
                  parseFloat(event.target.value) || 0,
                )
              }
            />
          </div>
        </FormSection>

        <FormSection title="Status y fechas">
          <StatusSelectField
            value={formData.status}
            onChange={(value) => handleChange("status", value)}
            groups={statusGroups}
          />

          {currentResult === "perdida" && (
            <SelectField label="Motivo de pérdida" value={formData.motivoPerdida ?? ""}
              onChange={(event) => handleChange("motivoPerdida", event.target.value || null)}
              options={withCurrent(LOSS_REASONS.comercial.map((value) => ({ value, label: value })), formData.motivoPerdida)} required />
          )}
          {currentResult === "cancelada" && (
            <SelectField label="Motivo de cancelación" value={formData.motivoCancelacion ?? ""}
              onChange={(event) => handleChange("motivoCancelacion", event.target.value || null)}
              options={withCurrent(CANCELLATION_REASONS.comercial.map((value) => ({ value, label: value })), formData.motivoCancelacion)} required />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              label={DATE_LABELS.ingreso}
              type="date"
              title="Si la dejas vacía, se usa la de hoy"
              value={toNullableDateKey(formData.fechaCotizacion) ?? ""}
              onChange={(event) => handleChange("fechaCotizacion", event.target.value || null)}
            />
            <InputField
              label="Ingreso a Compañía"
              type="date"
              value={toNullableDateKey(formData.fechaIngresoCompania) ?? ""}
              onChange={(event) => handleChange("fechaIngresoCompania", event.target.value || null)}
            />
            <InputField
              label={DATE_LABELS.cierre}
              type="date"
              value={toNullableDateKey(formData.fechaCierre) ?? ""}
              onChange={(event) =>
                handleChange("fechaCierre", event.target.value || null)
              }
            />
            <InputField
              label={DATE_LABELS.vigencia}
              type="date"
              value={formData.fechaVigencia ?? ""}
              onChange={(event) => handleChange("fechaVigencia", event.target.value || null)}
              required={vigenciaRequerida}
            />
          </div>
          <FieldHint>
            La fecha de cotización se llena sola al pasar a cotización y la de cierre al cerrar; ambas se pueden corregir.
            {exigePoliza ? ` Para "${formData.status}" hacen falta el No. de póliza y la vigencia.` : ""}
          </FieldHint>

          <TextAreaField
            label="Observaciones"
            rows={3}
            maxLength={5000}
            value={formData.observaciones || ""}
            onChange={(event) => handleChange("observaciones", event.target.value)}
          />
        </FormSection>

        {formError && (
          <div ref={formErrorRef}>
            <Notice tone="error">{formError}</Notice>
          </div>
        )}

        <DrawerFooter>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className={buttonStyles.secondary}
          >
            Cancelar
          </button>
          <button type="submit" disabled={isSubmitting} className={buttonStyles.primary}>
            {isSubmitting
              ? (initialData ? "Guardando..." : "Creando...")
              : (initialData ? "Guardar cambios" : "Crear gestión")}
          </button>
        </DrawerFooter>
      </form>
    </Drawer>
  );
};
