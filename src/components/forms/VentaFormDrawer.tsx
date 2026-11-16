import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "./Drawer";
import { InputField, SelectField } from "./FormFields";
import {
  ALIANZA_TIPO_OPTIONS,
  AlianzaTipo,
  Venta,
  VentaMutationInput,
  VentaStatus,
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
import { CANCELLATION_REASONS, DATE_LABELS, LOSS_REASONS } from "../../utils/commercialWorkflow";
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
  status: VentaStatus.PRIMER_CONTACTO_REALIZADO,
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
}: VentaFormDrawerProps) => {
  const { user } = useAuth();
  const isElevated =
    user?.role === "admin" || user?.role === "gerente_comercial";

  const [formData, setFormData] = useState<VentaMutationInput>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statuses, setStatuses] = useState<StatusGestion[]>([]);
  const [productos, setProductos] = useState<CatalogItem[]>([]);
  const [companias, setCompanias] = useState<CatalogItem[]>([]);
  const [canales, setCanales] = useState<CatalogItem[]>([]);
  const [vendedores, setVendedores] = useState<CatalogItem[]>([]);
  const [formError, setFormError] = useState("");
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  // El error queda al final de un formulario largo: llevarlo a la vista.
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [formError]);
  // Compañía elegida entre las cotizaciones: fija compañía/producto de la gestión.
  const [companiaElegida, setCompaniaElegida] = useState<string | null>(null);
  const userNameRef = useRef<string | undefined>(undefined);
  userNameRef.current = user?.name ?? undefined;

  useEffect(() => {
    setFormError("");
    setCompaniaElegida(null);
    if (initialData) {
      setFormData({
        no: initialData.no,
        fechaIngreso: toDateKey(initialData.fechaIngreso),
        fechaVigencia: initialData.fechaVigencia,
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
    // Producto y compañía se exigen desde la etapa de cotización (el servidor
    // valida lo mismo); en etapa de contacto pueden quedar vacíos.
    const status = statuses.find((item) => item.nombre === formData.status);
    const requiresData =
      status?.marcaCotizacion && ["pendiente", "ganada"].includes(status.resultado);
    if (requiresData && (!formData.producto || !formData.compania)) {
      setFormError(
        `Para el status "${formData.status}" debes indicar producto y compañía. En etapa de contacto (primer contacto, cita, presentación) pueden quedar vacíos.`,
      );
      return;
    }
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

  const statusGroups = useMemo(() => {
    const groups = new Map<string, StatusGestion[]>();
    for (const status of statuses) {
      const etapa = status.etapa || "Sin etapa";
      groups.set(etapa, [...(groups.get(etapa) ?? []), status]);
    }
    return Array.from(groups.entries());
  }, [statuses]);

  const currentStatusIsMissing = Boolean(
    formData.status && !statuses.some((status) => status.nombre === formData.status),
  );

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
      title={initialData ? "Editar Gestión / Venta" : "Nueva Gestión / Venta"}
      width="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Solo con el drawer abierto: se monta de nuevo en cada apertura y así
            toma los datos actuales de la gestión (y no los de la vez anterior). */}
        {isOpen && initialData && (
          <CotizacionesPanel
            service={cotizacionesService}
            registroId={initialData.id}
            catalogArea="comercial"
            canEdit
            resultado={initialData.resultadoComercial}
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
              if (elegida) {
                setFormData((current) => ({
                  ...current,
                  compania: elegida.compania,
                  producto: elegida.producto ?? current.producto,
                  moneda: elegida.moneda,
                  sumaAsegurada: elegida.sumaAsegurada ?? current.sumaAsegurada,
                  primaNetaAnual: elegida.prima ?? current.primaNetaAnual,
                }));
              }
            }}
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label="No. Póliza / Referencia"
            type="text"
            value={formData.no}
            onChange={(event) => handleChange("no", event.target.value)}
            maxLength={120}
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
            disabled={Boolean(companiaElegida)}
          />
        </div>
        <p className="-mt-2 text-xs text-slate-500">
          {companiaElegida
            ? `Compañía y producto vienen de la cotización elegida (${companiaElegida}).`
            : "Producto y compañía son opcionales mientras es prospecto; se piden al pasar a cotización."}
        </p>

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
          <div className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <h3 className="text-sm font-semibold text-slate-700">
              Datos de la alianza (Fusiona2)
            </h3>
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
            className="col-span-1"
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
            className="col-span-1"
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
            className="col-span-1"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Status
          </label>
          <select
            value={formData.status}
            onChange={(event) => handleChange("status", event.target.value)}
            required
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Seleccionar...</option>
            {currentStatusIsMissing && (
              <optgroup label="Status histórico">
                <option value={formData.status}>{formData.status}</option>
              </optgroup>
            )}
            {statusGroups.length > 0 ? (
              statusGroups.map(([etapa, items]) => (
                <optgroup key={etapa} label={etapa}>
                  {items.map((status) => (
                    <option key={status.id} value={status.nombre}>
                      {status.nombre}
                    </option>
                  ))}
                </optgroup>
              ))
            ) : (
              <optgroup label="Status">
                {Object.values(VentaStatus).map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label={DATE_LABELS.ingreso}
            type="date"
            title="Se llena sola cuando el prospecto pasa a cotización"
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
        </div>
        <p className="-mt-2 text-xs text-slate-500">
          La fecha de ingreso se llena sola al pasar a cotización y la de cierre al cerrar; ambas se pueden corregir.
        </p>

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

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Observaciones
          </label>
          <textarea
            className="w-full rounded-lg border border-slate-200 p-2 focus:border-primary focus:ring-1 focus:ring-primary"
            rows={3}
            maxLength={5000}
            value={formData.observaciones || ""}
            onChange={(event) =>
              handleChange("observaciones", event.target.value)
            }
          />
        </div>

        {formError && (
          <p ref={formErrorRef} role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-200 px-4 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-primary px-4 py-2 text-white shadow-lg shadow-primary/30 hover:bg-primary-dark disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting
              ? (initialData ? "Guardando..." : "Creando...")
              : (initialData ? "Actualizar" : "Crear Gestión")}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
