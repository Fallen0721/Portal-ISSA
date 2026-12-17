import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer, DrawerFooter, FormSection } from "./Drawer";
import { FieldHint, InputField, SelectField, StatusSelectField, TextAreaField } from "./FormFields";
import { cn } from "../ui/cn";
import { Notice } from "../ui/Notice";
import { buttonStyles } from "../ui/styles";
import {
  ALIANZA_TIPO_OPTIONS,
  AlianzaTipo,
  CatalogItem,
  CurrencyCode,
  Gestion,
  GestionMutationInput,
  StatusArea,
  StatusGestion,
} from "../../types/models";
import { ProductosService } from "../../services/productos.service";
import { CompaniasService } from "../../services/companias.service";
import { CanalesService } from "../../services/canales.service";
import { TiposGestionService } from "../../services/tiposGestion.service";
import { StatusesService } from "../../services/statuses.service";
import { VendedoresService } from "../../services/vendedores.service";
import { useAuth } from "../../hooks/useAuth";
import { CANCELLATION_REASONS, DATE_LABELS, LOSS_REASONS, requierePoliza } from "../../utils/commercialWorkflow";
import { toDateKey, toNullableDateKey } from "../../utils/dates";
import { CotizacionesPanel } from "../gestion/CotizacionesPanel";
import {
  CotizacionesGestionService,
  createCotizacionesGestionService,
} from "../../services/cotizacionesGestion.service";

// Cotizaciones por compañía: todas las gestiones de ISSA y FIA.
const COTIZACIONES_SERVICES: Record<string, CotizacionesGestionService> = {
  vida: createCotizacionesGestionService("/api/ventas-vida"),
  salud: createCotizacionesGestionService("/api/ventas-salud"),
  "daños": createCotizacionesGestionService("/api/ventas-generales"),
  fia_vida: createCotizacionesGestionService("/api/ventas-fia-vida"),
  fia_salud: createCotizacionesGestionService("/api/ventas-fia-salud"),
  fia_viaje: createCotizacionesGestionService("/api/ventas-fia-viaje"),
};

interface GestionFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** true/void = guardado; false = falló (ya avisado); string = mensaje de error a mostrar. */
  onSubmit: (input: GestionMutationInput) => Promise<boolean | string> | boolean | string;
  initialData?: Gestion;
  /** Área del catálogo de productos: "vida" | "salud" | "daños" | "fia_salud" | "fia_vida" | "fia_viaje". */
  productArea: string;
  /** Área de los status: "personas" | "danos" | "fia" | "fia_viaje". */
  statusArea: StatusArea;
  /** Etiqueta del submódulo para el título ("Vida", "Salud", "Riesgos Generales", "FIA Salud"...). */
  titleLabel: string;
  /** Activa los campos propios de FIA (Deducible/Renovación en salud, detalle de producto en vida, campos de viaje). */
  lineaFia?: "salud" | "vida" | "viaje";
  /** Abre directamente una cotización nueva con otra compañía (solo ISSA). */
  autoNewCotizacion?: boolean;
  /** Las cotizaciones cambiaron desde el panel (se guardan al momento). */
  onCotizacionesSaved?: () => void;
}

const PRODUCTO_DETALLE_INDEXADO = ["NASDAQ", "S&P 500"];
const PRODUCTO_DETALLE_TERMINO = ["5 años", "10 años", "15 años", "20 años", "25 años", "30 años"];
const TIPO_POLIZA_OPTIONS = [
  { value: "Por viaje", label: "Por viaje" },
  { value: "Anual multiviajes", label: "Anual multiviajes" },
];

// Agrega el valor guardado si ya no está en el catálogo (renombrado o eliminado)
// para que el select no aparezca vacío ni bloquee el guardado al editar.
const withCurrent = (
  options: { value: string; label: string }[],
  current: string | null | undefined,
  suffix = " (histórico)",
) =>
  current && !options.some((option) => option.value === current)
    ? [{ value: current, label: `${current}${suffix}` }, ...options]
    : options;

// Máximo de una columna DECIMAL(15,2) en la base de datos.
const MAX_AMOUNT = 9999999999999.99;

const localDateString = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const emptyForm: GestionMutationInput = {
  no: null,
  fechaIngreso: "",
  fechaVigencia: null,
  fechaCierre: null,
  fechaCotizacion: null,
  fechaIngresoCompania: null,
  resultadoComercial: "pendiente",
  motivoPerdida: null,
  motivoCancelacion: null,
  asegurado: "",
  tipo: "",
  tipoGestion: "",
  producto: "",
  ramo: "",
  compania: "",
  status: "",
  moneda: "L",
  sumaAsegurada: 0,
  primaNeta: null,
  primaPlaneada: 0,
  primaBasica: null,
  agente: null,
  alianza: null,
  alianzaOrigen: null,
  alianzaUbicacion: null,
  alianzaTipo: null,
  oficialNegocios: "",
  canal: "",
  observaciones: "",
  deducible: null,
  fechaRenovacion: null,
  productoDetalle: null,
  tipoPoliza: null,
  destino: null,
  fechaSalida: null,
  fechaRegreso: null,
  cantidadViajeros: null,
};

export const GestionFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  productArea,
  statusArea,
  titleLabel,
  lineaFia,
  autoNewCotizacion = false,
  onCotizacionesSaved,
}: GestionFormDrawerProps) => {
  // Portal ISSA: fecha de prospecto editable y producto/compañía obligatorios
  // al cotizar. Las cotizaciones por compañía aplican a ISSA y FIA.
  const prospectMode = !lineaFia;
  const cotizacionesService = COTIZACIONES_SERVICES[productArea];
  const [companiaElegida, setCompaniaElegida] = useState<string | null>(null);
  // ISSA: con cotizaciones registradas, la compañía se maneja en ellas.
  const [conCotizaciones, setConCotizaciones] = useState(false);
  const { user } = useAuth();
  // Vida (ISSA y FIA) usa Prima Planeada + Prima Básica; Salud, Riesgos y
  // FIA Viaje usan Prima Neta directa.
  const isVida = productArea === "vida" || productArea === "fia_vida";

  const [formData, setFormData] = useState<GestionMutationInput>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const formErrorRef = useRef<HTMLDivElement>(null);
  // El error queda al final de un formulario largo: llevarlo a la vista.
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [formError]);
  const [productos, setProductos] = useState<CatalogItem[]>([]);
  const [companias, setCompanias] = useState<CatalogItem[]>([]);
  const [canales, setCanales] = useState<CatalogItem[]>([]);
  const [tiposGestion, setTiposGestion] = useState<CatalogItem[]>([]);
  const [statuses, setStatuses] = useState<StatusGestion[]>([]);
  const [vendedores, setVendedores] = useState<CatalogItem[]>([]);
  // Ref so the form-reset effect doesn't re-run on user name changes.
  const userNameRef = useRef<string | undefined>(undefined);
  userNameRef.current = user?.name;

  // Plan filtrado por compañía: solo aplica a FIA Salud y Viaje (el docx pide
  // que el gerente cargue los planes por compañía en Catálogos). Vida no
  // escoge Plan por compañía, usa su propio "detalle de producto" más abajo.
  const filterProductoByCompania = lineaFia === "salud" || lineaFia === "viaje";
  const companiaSeleccionada = formData.compania;
  // Los catálogos están aislados por portal; el área del producto lo indica.
  const portal = productArea.startsWith("fia_") ? "fia" : "issa";

  useEffect(() => {
    if (!isOpen) return;
    CompaniasService.getAll(productArea, portal).then(setCompanias).catch(() => setCompanias([]));
    CanalesService.getAll(portal).then(setCanales).catch(() => setCanales([]));
    TiposGestionService.getAll(portal).then(setTiposGestion).catch(() => setTiposGestion([]));
    StatusesService.getAll(statusArea).then(setStatuses).catch(() => setStatuses([]));
    VendedoresService.getAll(portal).then(setVendedores).catch(() => setVendedores([]));
  }, [isOpen, productArea, portal, statusArea]);

  useEffect(() => {
    if (!isOpen) return;
    ProductosService.getAll(
      productArea,
      filterProductoByCompania ? companiaSeleccionada : undefined,
      portal,
    )
      .then(setProductos)
      .catch(() => setProductos([]));
  }, [isOpen, productArea, portal, filterProductoByCompania, companiaSeleccionada]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError("");
    setCompaniaElegida(null);
    setConCotizaciones(false);
    if (initialData) {
      setFormData({
        no: initialData.no,
        fechaIngreso: toDateKey(initialData.fechaIngreso),
        fechaVigencia: initialData.fechaVigencia
          ? toDateKey(initialData.fechaVigencia)
          : null,
        fechaCierre: initialData.fechaCierre
          ? toDateKey(initialData.fechaCierre)
          : null,
        fechaCotizacion: toNullableDateKey(initialData.fechaCotizacion),
        fechaIngresoCompania: toNullableDateKey(initialData.fechaIngresoCompania),
        resultadoComercial: initialData.resultadoComercial,
        motivoPerdida: initialData.motivoPerdida ?? null,
        motivoCancelacion: initialData.motivoCancelacion ?? null,
        asegurado: initialData.asegurado,
        tipo: initialData.tipo,
        tipoGestion: initialData.tipoGestion ?? "",
        producto: initialData.producto,
        ramo: initialData.ramo ?? "",
        compania: initialData.compania,
        status: initialData.status,
        moneda: initialData.moneda,
        sumaAsegurada: initialData.sumaAsegurada,
        primaNeta: initialData.primaNeta ?? null,
        primaPlaneada: initialData.primaPlaneada,
        primaBasica: initialData.primaBasica ?? null,
        agente: initialData.agente ?? null,
        alianza: initialData.alianza ?? null,
        alianzaOrigen: initialData.alianzaOrigen ?? null,
        alianzaUbicacion: initialData.alianzaUbicacion ?? null,
        alianzaTipo: initialData.alianzaTipo ?? null,
        oficialNegocios: initialData.oficialNegocios ?? "",
        canal: initialData.canal,
        ownerUserId: initialData.ownerUserId,
        vendedor: initialData.vendedor,
        observaciones: initialData.observaciones ?? "",
        deducible: initialData.deducible ?? null,
        fechaRenovacion: toNullableDateKey(initialData.fechaRenovacion),
        productoDetalle: initialData.productoDetalle ?? null,
        tipoPoliza: initialData.tipoPoliza ?? null,
        destino: initialData.destino ?? null,
        fechaSalida: toNullableDateKey(initialData.fechaSalida),
        fechaRegreso: toNullableDateKey(initialData.fechaRegreso),
        cantidadViajeros: initialData.cantidadViajeros ?? null,
      });
      return;
    }
    setFormData({
      ...emptyForm,
      fechaIngreso: localDateString(),
      vendedor: userNameRef.current,
      // FIA siempre opera en USD.
      moneda: lineaFia ? "$" : emptyForm.moneda,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, isOpen]);

  const handleChange = <K extends keyof GestionMutationInput>(
    field: K,
    value: GestionMutationInput[K],
  ) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      // Al cambiar canal, limpiar los datos de alianza si no es Fusiona2.
      if (field === "canal" && value !== "Fusiona2") {
        next.alianza = null;
        next.alianzaOrigen = null;
        next.alianzaUbicacion = null;
        next.alianzaTipo = null;
      }
      // Al cambiar compañía en FIA Salud/Viaje, el Plan disponible cambia.
      if (field === "compania" && filterProductoByCompania) {
        next.producto = "";
      }
      // Al cambiar de Producto en FIA Vida, limpiar el detalle (Índice/Plazo)
      // porque las opciones dependen del producto elegido.
      if (field === "producto" && lineaFia === "vida") {
        next.productoDetalle = null;
      }
      if (field === "status") {
        const selected = statuses.find((status) => status.nombre === value);
        if (selected) next.resultadoComercial = selected.resultado;
      }
      return next;
    });
  };

  // Agrupación de status por etapa para el <select>.
  const statusGroups = useMemo((): [string, string[]][] => {
    const groups = new Map<string, string[]>();
    for (const status of statuses) {
      const etapa = status.etapa || "Sin etapa";
      groups.set(etapa, [...(groups.get(etapa) ?? []), status.nombre]);
    }
    return Array.from(groups.entries());
  }, [statuses]);

  const selectedStatus = useMemo(
    () => statuses.find((status) => status.nombre === formData.status),
    [statuses, formData.status],
  );
  const currentResult = selectedStatus?.resultado ?? formData.resultadoComercial;
  // Al cerrar hacen falta los datos de la póliza. Una venta que ya estaba en ese
  // status sin tenerlos se puede seguir editando.
  const exigePoliza = prospectMode && requierePoliza(selectedStatus);
  const entraAlStatus = initialData?.status !== formData.status;
  const polizaRequerida = exigePoliza && (entraAlStatus || Boolean(initialData?.no));
  const vigenciaRequerida = exigePoliza && (entraAlStatus || Boolean(initialData?.fechaVigencia));
  const reasonArea = statusArea;
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (
      formData.fechaSalida &&
      formData.fechaRegreso &&
      formData.fechaRegreso < formData.fechaSalida
    ) {
      setFormError("La fecha de regreso no puede ser anterior a la fecha de salida.");
      return;
    }
    if (prospectMode) {
      // Producto y compañía se exigen desde la etapa de cotización.
      const requiresData =
        selectedStatus?.marcaCotizacion &&
        ["pendiente", "ganada"].includes(selectedStatus.resultado);
      if (requiresData && (!formData.producto || !formData.compania)) {
        setFormError(
          `Para el status "${formData.status}" debes indicar producto y compañía. Si todavía no se cotiza, regístralo en Prospectos.`,
        );
        return;
      }
    }
    setFormError("");
    setIsSubmitting(true);
    try {
      const primaPlaneada = isVida ? (formData.primaPlaneada || 0) : 0;
      const primaBasica   = isVida ? (formData.primaBasica ?? null) : null;
      const primaNeta     = isVida
        ? primaPlaneada + (primaBasica ?? 0)
        : (formData.primaNeta ?? 0);

      const payload: GestionMutationInput = {
        ...formData,
        primaPlaneada,
        primaBasica,
        primaNeta,
      };
      const result = await onSubmit(payload);
      if (typeof result === "string") setFormError(result);
      else if (result !== false) onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const toOptions = (items: CatalogItem[]) =>
    items.map((item) => ({ value: item.nombre, label: item.nombre }));

  const primaNetaField = (
    <InputField
      label="Prima Neta"
      type="number"
      min={0}
      step="0.01"
      max={MAX_AMOUNT}
      value={formData.primaNeta ?? ""}
      onChange={(e) =>
        handleChange(
          "primaNeta",
          e.target.value ? parseFloat(e.target.value) : null,
        )
      }
    />
  );

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? `Editar gestión: ${titleLabel}` : `Nueva gestión: ${titleLabel}`}
      width="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Solo con el drawer abierto: se monta de nuevo en cada apertura y así
            toma los datos actuales de la gestión (y no los de la vez anterior). */}
        {isOpen && initialData && cotizacionesService && (
          <CotizacionesPanel
            service={cotizacionesService}
            registroId={initialData.id}
            catalogArea={productArea}
            portal={portal}
            monedaFija={lineaFia ? "$" : undefined}
            sinSumaAsegurada={lineaFia === "viaje"}
            productosPorCompania={filterProductoByCompania}
            productoLabel={filterProductoByCompania ? "Plan" : "Producto"}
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
              prima: isVida ? (formData.primaBasica ?? null) : (formData.primaNeta ?? null),
            }}
            onChange={(list) => {
              const elegida = list.find((item) => item.elegida);
              setCompaniaElegida(elegida?.compania ?? null);
              setConCotizaciones(prospectMode && list.length > 0);
              // ISSA: la gestión refleja la elegida o la única que tiene. FIA,
              // solo la elegida.
              const principal = elegida ?? (prospectMode && list.length === 1 ? list[0] : null);
              setFormData((current) => {
                const fuente =
                  principal ??
                  (prospectMode &&
                  list.length > 0 &&
                  !list.some((item) => item.compania === current.compania)
                    ? list[0]
                    : null);
                if (!fuente) return current;
                return {
                  ...current,
                  compania: fuente.compania,
                  producto: fuente.producto ?? current.producto,
                  // FIA Vida: el detalle (Índice/Plazo) depende del producto.
                  ...(lineaFia === "vida" && (fuente.producto ?? current.producto) !== current.producto
                    ? { productoDetalle: null }
                    : {}),
                  moneda: fuente.moneda,
                  sumaAsegurada: fuente.sumaAsegurada ?? current.sumaAsegurada,
                  ...(isVida
                    ? { primaBasica: fuente.prima ?? current.primaBasica }
                    : { primaNeta: fuente.prima ?? current.primaNeta }),
                };
              });
            }}
          />
        )}

        <FormSection title="Datos de la gestión">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              label="No. Póliza / Referencia"
              value={formData.no ?? ""}
              onChange={(e) => handleChange("no", e.target.value || null)}
              maxLength={120}
              required={polizaRequerida}
            />
            {prospectMode ? (
              <InputField
                label={DATE_LABELS.prospecto}
                type="date"
                value={formData.fechaIngreso}
                onChange={(e) => handleChange("fechaIngreso", e.target.value)}
                required
              />
            ) : (
              <InputField
                label="Fecha Ingreso"
                type="date"
                value={formData.fechaIngreso}
                disabled
              />
            )}
          </div>

          <InputField
            label="Asegurado"
            value={formData.asegurado}
            onChange={(e) => handleChange("asegurado", e.target.value)}
            maxLength={190}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Vendedor"
              value={formData.vendedor ?? ""}
              onChange={(e) => handleChange("vendedor", e.target.value)}
              options={withCurrent(
                toOptions(vendedores),
                formData.vendedor,
                formData.vendedor === user?.name ? "" : undefined,
              )}
            />
            <SelectField
              label="Tipo"
              value={formData.tipo}
              onChange={(e) => handleChange("tipo", e.target.value)}
              options={[
                { value: "Individual", label: "Individual" },
                { value: "Corporativo", label: "Corporativo" },
              ]}
              required
            />
          </div>


        </FormSection>

        <FormSection title="Producto y montos">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label={lineaFia === "salud" || lineaFia === "viaje" ? "Plan" : "Producto"}
              value={formData.producto}
              onChange={(e) => handleChange("producto", e.target.value)}
              options={withCurrent(toOptions(productos), formData.producto)}
              required={!prospectMode}
              disabled={Boolean(companiaElegida)}
            />
            <SelectField
              label="Tipo Gestión"
              value={formData.tipoGestion ?? ""}
              onChange={(e) => handleChange("tipoGestion", e.target.value)}
              options={withCurrent(toOptions(tiposGestion), formData.tipoGestion)}
            />
          </div>

          {/* FIA Vida: detalle de producto (Índice si Indexado, Plazo si Término) */}
          {lineaFia === "vida" && /indexad/i.test(formData.producto) && (
            <SelectField
              label="Índice"
              value={formData.productoDetalle ?? ""}
              onChange={(e) => handleChange("productoDetalle", e.target.value || null)}
              options={PRODUCTO_DETALLE_INDEXADO.map((v) => ({ value: v, label: v }))}
            />
          )}
          {lineaFia === "vida" && /t[eé]rmino/i.test(formData.producto) && (
            <SelectField
              label="Plazo"
              value={formData.productoDetalle ?? ""}
              onChange={(e) => handleChange("productoDetalle", e.target.value || null)}
              options={PRODUCTO_DETALLE_TERMINO.map((v) => ({ value: v, label: v }))}
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Compañía"
              value={formData.compania}
              onChange={(e) => handleChange("compania", e.target.value)}
              options={withCurrent(toOptions(companias), formData.compania)}
              required={!prospectMode}
              disabled={Boolean(companiaElegida) || conCotizaciones}
            />
            <SelectField
              label="Canal"
              value={formData.canal}
              onChange={(e) => handleChange("canal", e.target.value)}
              options={withCurrent(toOptions(canales), formData.canal)}
              required
            />
          </div>
          {prospectMode && (
            <FieldHint>
              {companiaElegida
                ? `Compañía y producto vienen de la cotización elegida (${companiaElegida}). Para corregirlos, edita esa cotización.`
                : conCotizaciones
                  ? "La compañía se cambia en las cotizaciones de arriba."
                  : "Al guardar con una compañía, su cotización se registra sola."}
            </FieldHint>
          )}

          {/* Datos de alianza: solo visible cuando el canal es Fusiona2 */}
          {formData.canal === "Fusiona2" && (
            <div className="space-y-3 rounded border border-slate-200 bg-slate-50 p-4">
              <p className="text-[13px] font-semibold text-slate-900">Datos de la alianza (Fusiona2)</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  label="Alianza / Nombre del vendedor"
                  value={formData.alianza ?? ""}
                  onChange={(e) => handleChange("alianza", e.target.value || null)}
                  maxLength={190}
                  placeholder="Nombre del vendedor de la alianza"
                />
                <InputField
                  label="De dónde"
                  value={formData.alianzaOrigen ?? ""}
                  onChange={(e) =>
                    handleChange("alianzaOrigen", e.target.value || null)
                  }
                  maxLength={190}
                  placeholder="Ej: Grupo Q"
                />
                <InputField
                  label="Ubicación"
                  value={formData.alianzaUbicacion ?? ""}
                  onChange={(e) =>
                    handleChange("alianzaUbicacion", e.target.value || null)
                  }
                  maxLength={190}
                  placeholder="Ubicación de la alianza"
                />
                <SelectField
                  label="Tipo de alianza"
                  value={formData.alianzaTipo ?? ""}
                  onChange={(e) =>
                    handleChange(
                      "alianzaTipo",
                      (e.target.value || null) as AlianzaTipo | null,
                    )
                  }
                  options={ALIANZA_TIPO_OPTIONS}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {lineaFia ? (
              // FIA siempre opera en USD (ver docx de requerimientos).
              <InputField label="Moneda" value="Dólares ($)" disabled />
            ) : (
              <SelectField
                label="Moneda"
                value={formData.moneda}
                onChange={(e) =>
                  handleChange("moneda", e.target.value as CurrencyCode)
                }
                options={[
                  { value: "L", label: "Lempiras (L)" },
                  { value: "$", label: "Dólares ($)" },
                ]}
              />
            )}
            {lineaFia === "viaje" ? (
              // Viaje no maneja suma asegurada: la prima ocupa ese lugar.
              primaNetaField
            ) : (
              <InputField
                label="Suma Asegurada"
                type="number"
                min={0}
                step="0.01"
                max={MAX_AMOUNT}
                value={formData.sumaAsegurada || ""}
                onChange={(e) =>
                  handleChange("sumaAsegurada", parseFloat(e.target.value) || 0)
                }
              />
            )}
          </div>

          {/* Vida: Prima Planeada + Prima Básica (sin campo calculado) */}
          {isVida ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField
                label="Prima Planeada"
                type="number"
                min={0}
                step="0.01"
                max={MAX_AMOUNT}
                value={formData.primaPlaneada || ""}
                onChange={(e) =>
                  handleChange("primaPlaneada", parseFloat(e.target.value) || 0)
                }
              />
              <InputField
                label="Prima Básica"
                type="number"
                min={0}
                step="0.01"
                max={MAX_AMOUNT}
                value={formData.primaBasica ?? ""}
                onChange={(e) =>
                  handleChange(
                    "primaBasica",
                    e.target.value ? parseFloat(e.target.value) : null,
                  )
                }
              />
            </div>
          ) : (
            /* Salud y Riesgos Generales: Prima Neta directa (Viaje la muestra junto a Moneda) */
            lineaFia !== "viaje" && primaNetaField
          )}

          {/* FIA Salud: Deducible; FIA Salud/Vida: Fecha de Renovación */}
          {(lineaFia === "salud" || lineaFia === "vida") && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {lineaFia === "salud" && (
                <InputField
                  label="Deducible"
                  type="number"
                  min={0}
                  step="0.01"
                  max={MAX_AMOUNT}
                  value={formData.deducible ?? ""}
                  onChange={(e) =>
                    handleChange("deducible", e.target.value ? parseFloat(e.target.value) : null)
                  }
                />
              )}
              <InputField
                label="Fecha de Renovación"
                type="date"
                value={formData.fechaRenovacion ?? ""}
                onChange={(e) => handleChange("fechaRenovacion", e.target.value || null)}
              />
            </div>
          )}
        </FormSection>

        {/* FIA Viaje: campos propios del viaje */}
        {lineaFia === "viaje" && (
          <FormSection title="Viaje">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label="Tipo de Póliza"
                value={formData.tipoPoliza ?? ""}
                onChange={(e) => handleChange("tipoPoliza", e.target.value || null)}
                options={withCurrent(TIPO_POLIZA_OPTIONS, formData.tipoPoliza)}
                required
              />
              <InputField
                label="Destino"
                value={formData.destino ?? ""}
                onChange={(e) => handleChange("destino", e.target.value || null)}
                maxLength={190}
                required
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField
                label="Fecha de Salida"
                type="date"
                value={formData.fechaSalida ?? ""}
                onChange={(e) => handleChange("fechaSalida", e.target.value || null)}
              />
              <InputField
                label="Fecha de Regreso"
                type="date"
                min={formData.fechaSalida ?? undefined}
                value={formData.fechaRegreso ?? ""}
                onChange={(e) => handleChange("fechaRegreso", e.target.value || null)}
              />
              <InputField
                label="Cantidad de Viajeros"
                type="number"
                min={1}
                max={999}
                step={1}
                value={formData.cantidadViajeros ?? ""}
                onChange={(e) =>
                  handleChange("cantidadViajeros", e.target.value ? parseInt(e.target.value, 10) : null)
                }
              />
            </div>
          </FormSection>
        )}

        <FormSection title="Status y fechas">
          <StatusSelectField
            value={formData.status}
            onChange={(value) => handleChange("status", value)}
            groups={statusGroups}
          />

          {currentResult === "perdida" && (
            <SelectField label="Motivo de pérdida" value={formData.motivoPerdida ?? ""}
              onChange={(e) => handleChange("motivoPerdida", e.target.value || null)}
              options={withCurrent(LOSS_REASONS[reasonArea].map((value) => ({ value, label: value })), formData.motivoPerdida)} required />
          )}
          {currentResult === "cancelada" && (
            <SelectField label="Motivo de cancelación" value={formData.motivoCancelacion ?? ""}
              onChange={(e) => handleChange("motivoCancelacion", e.target.value || null)}
              options={withCurrent(CANCELLATION_REASONS[reasonArea].map((value) => ({ value, label: value })), formData.motivoCancelacion)} required />
          )}

          <div className={cn("grid grid-cols-1 gap-4", prospectMode ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            <InputField label={prospectMode ? DATE_LABELS.ingreso : "Fecha de Cotización"} type="date" value={formData.fechaCotizacion ?? ""}
              onChange={(e) => handleChange("fechaCotizacion", e.target.value || null)} />
            <InputField label="Ingreso a Compañía" type="date" value={formData.fechaIngresoCompania ?? ""}
              onChange={(e) => handleChange("fechaIngresoCompania", e.target.value || null)} />
            <InputField label={prospectMode ? DATE_LABELS.cierre : "Fecha de Cierre"} type="date" value={formData.fechaCierre ?? ""}
              onChange={(e) => handleChange("fechaCierre", e.target.value || null)} />
            {prospectMode && (
              <InputField label={DATE_LABELS.vigencia} type="date" value={formData.fechaVigencia ?? ""}
                onChange={(e) => handleChange("fechaVigencia", e.target.value || null)} required={vigenciaRequerida} />
            )}
          </div>
          {prospectMode && (
            <FieldHint>
              La fecha de cotización se llena sola al pasar a cotización y la de cierre al cerrar; ambas se pueden corregir.
              {exigePoliza ? ` Para "${formData.status}" hacen falta el No. de póliza y la vigencia.` : ""}
            </FieldHint>
          )}

          <TextAreaField
            label="Observaciones"
            rows={3}
            maxLength={5000}
            value={formData.observaciones ?? ""}
            onChange={(e) => handleChange("observaciones", e.target.value)}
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
