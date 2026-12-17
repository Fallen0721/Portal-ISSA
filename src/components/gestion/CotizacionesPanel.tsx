import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import {
  AppPortal,
  CatalogItem,
  CotizacionEstado,
  CotizacionGestion,
  CotizacionGestionInput,
  CurrencyCode,
  ResultadoComercial,
} from "../../types/models";
import type { CotizacionesGestionService } from "../../services/cotizacionesGestion.service";
import { ProductosService } from "../../services/productos.service";
import { CompaniasService } from "../../services/companias.service";
import { TiposCotizacionService } from "../../services/tiposCotizacion.service";
import { formatCurrency } from "../../utils/format";
import { formatDate, toDateKey, todayKey } from "../../utils/dates";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { RowActionButton } from "../tables/RowActions";
import { Notice } from "../ui/Notice";
import { COTIZACION_MARK } from "../../utils/statusTone";
import { StatusText } from "../ui/StatusText";
import { cn } from "../ui/cn";
import { buttonStyles, fieldStyles, textStyles } from "../ui/styles";

// "Aceptada" no se elige aquí: sale del botón Elegir.
const ESTADOS_EDITABLES: Record<AppPortal, CotizacionEstado[]> = {
  issa: ["Solicitada", "En revisión interna", "Enviada al cliente", "No elegida", "Declinada por la compañía"],
  fia: ["En revisión interna", "Enviada al cliente", "Rechazada"],
};

const inputClass = fieldStyles.input;
const selectClass = fieldStyles.select;
const labelClass = fieldStyles.label;

/** Datos del prospecto que se "jalan" al cotizar con otra compañía. */
export interface CotizacionDefaults {
  asegurado: string;
  vendedor?: string;
  producto: string;
  moneda: CurrencyCode;
  sumaAsegurada: number | null;
  prima: number | null;
}

interface Props {
  service: CotizacionesGestionService;
  registroId: string;
  defaults: CotizacionDefaults;
  /** Área de catálogo de productos/compañías ("comercial", "vida", "salud", "daños", "fia_*"). */
  catalogArea?: string;
  /** Portal de los catálogos (compañías, productos, tipos de cotización). */
  portal?: AppPortal;
  /** Moneda única de la línea (FIA opera solo en dólares). */
  monedaFija?: CurrencyCode;
  /** La línea no maneja suma asegurada (FIA Viaje). */
  sinSumaAsegurada?: boolean;
  /** Los productos (planes) dependen de la compañía (FIA Salud y Viaje). */
  productosPorCompania?: boolean;
  /** Etiqueta del producto ("Producto" o "Plan"). */
  productoLabel?: string;
  canEdit: boolean;
  resultado: ResultadoComercial;
  /** La gestión ya está cotizada: en ISSA conserva al menos una cotización. */
  cotizada?: boolean;
  /** Abre directamente el formulario de una cotización nueva. */
  autoOpenNew?: boolean;
  /** Se llama con la lista actualizada (para sincronizar la compañía elegida). */
  onChange?: (cotizaciones: CotizacionGestion[]) => void;
  /** Se llama solo cuando la persona cambió algo (para refrescar la tabla). */
  onSaved?: () => void;
}

type Draft = {
  tipoCotizacion: string;
  compania: string;
  producto: string;
  moneda: CurrencyCode;
  sumaAsegurada: string;
  prima: string;
  fechaCotizacion: string;
  estado: CotizacionEstado;
  observaciones: string;
};

const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));

export const CotizacionesPanel = ({
  service,
  registroId,
  defaults,
  catalogArea,
  portal = "issa",
  monedaFija,
  sinSumaAsegurada = false,
  productosPorCompania = false,
  productoLabel = "Producto",
  canEdit,
  resultado,
  cotizada = false,
  autoOpenNew = false,
  onChange,
  onSaved,
}: Props) => {
  const esIssa = portal === "issa";
  const [items, setItems] = useState<CotizacionGestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmElegir, setConfirmElegir] = useState<CotizacionGestion | null>(null);
  const [productos, setProductos] = useState<CatalogItem[]>([]);
  const [companias, setCompanias] = useState<CatalogItem[]>([]);
  const [tipos, setTipos] = useState<CatalogItem[]>([]);

  const elegida = items.find((item) => item.elegida) ?? null;

  const apply = (list: CotizacionGestion[]) => {
    setItems(list);
    onChange?.(list);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    service
      .getAll(registroId)
      .then((list) => active && apply(list))
      .catch((e: unknown) => active && setError(e instanceof Error ? e.message : "No se pudieron cargar las cotizaciones"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registroId, service]);

  const area = catalogArea === "comercial" ? undefined : catalogArea;
  // Planes por compañía: la lista depende de la compañía de la cotización.
  const companiaDraft = productosPorCompania ? (draft?.compania ?? "") : undefined;

  useEffect(() => {
    if (productosPorCompania && !companiaDraft) {
      setProductos([]);
      return;
    }
    ProductosService.getAll(area, companiaDraft, portal)
      .then(setProductos)
      .catch(() => setProductos([]));
  }, [area, companiaDraft, portal, productosPorCompania]);

  useEffect(() => {
    CompaniasService.getAll(area, portal)
      .then(setCompanias)
      .catch(() => setCompanias([]));
    TiposCotizacionService.getAll(portal).then(setTipos).catch(() => setTipos([]));
  }, [area, portal]);

  // Nueva cotización: toma los datos de la última cotización (o de la gestión)
  // y deja la compañía vacía.
  const newDraft = (): Draft => {
    const last = items[items.length - 1];
    return {
      tipoCotizacion: last?.tipoCotizacion ?? "",
      compania: "",
      // Con planes por compañía, el plan se elige después de la compañía.
      producto: productosPorCompania ? "" : (last?.producto ?? defaults.producto ?? ""),
      moneda: monedaFija ?? last?.moneda ?? defaults.moneda,
      sumaAsegurada: String(last?.sumaAsegurada ?? defaults.sumaAsegurada ?? ""),
      prima: "",
      fechaCotizacion: todayKey(),
      estado: ESTADOS_EDITABLES[portal][0],
      observaciones: "",
    };
  };

  useEffect(() => {
    if (autoOpenNew && !loading && canEdit && !elegida && !draft) {
      setEditingId(null);
      setDraft(newDraft());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNew, loading]);

  const openNew = () => {
    setError("");
    setEditingId(null);
    setDraft(newDraft());
  };

  const openEdit = (item: CotizacionGestion) => {
    setError("");
    setEditingId(item.id);
    setDraft({
      tipoCotizacion: item.tipoCotizacion ?? "",
      compania: item.compania,
      producto: item.producto ?? "",
      moneda: monedaFija ?? item.moneda,
      sumaAsegurada: item.sumaAsegurada != null ? String(item.sumaAsegurada) : "",
      prima: item.prima != null ? String(item.prima) : "",
      fechaCotizacion: toDateKey(item.fechaCotizacion),
      estado: item.estado,
      observaciones: item.observaciones ?? "",
    });
  };

  const run = async (action: () => Promise<CotizacionGestion[]>) => {
    setBusy(true);
    setError("");
    try {
      apply(await action());
      onSaved?.();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.compania) {
      setError("Selecciona la compañía de la cotización");
      return;
    }
    const input: CotizacionGestionInput = {
      tipoCotizacion: draft.tipoCotizacion || null,
      compania: draft.compania,
      producto: draft.producto || null,
      moneda: draft.moneda,
      sumaAsegurada: sinSumaAsegurada ? null : toNumber(draft.sumaAsegurada),
      prima: toNumber(draft.prima),
      fechaCotizacion: draft.fechaCotizacion || null,
      estado: draft.estado,
      observaciones: draft.observaciones || null,
    };
    const ok = await run(() =>
      editingId ? service.update(registroId, editingId, input) : service.create(registroId, input),
    );
    if (ok) {
      setDraft(null);
      setEditingId(null);
    }
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, [key]: value };
      // Otra compañía, otros planes: el plan elegido deja de aplicar.
      if (key === "compania" && productosPorCompania && value !== current.compania) next.producto = "";
      return next;
    });

  // Compañías ya cotizadas (no se repiten), salvo la que se está editando.
  const usedCompanias = useMemo(
    () =>
      new Set(
        items.filter((item) => item.id !== editingId).map((item) => item.compania.toLowerCase()),
      ),
    [items, editingId],
  );
  const companiaOptions = companias
    .map((c) => c.nombre)
    .filter((nombre) => !usedCompanias.has(nombre.toLowerCase()) || nombre === draft?.compania);
  const editandoElegida = Boolean(elegida && editingId === elegida.id);
  const withValue = (options: string[], value: string) =>
    value && !options.includes(value) ? [value, ...options] : options;

  return (
    <section
      className="rounded border border-slate-200"
      // Enter dentro del panel no debe enviar el formulario de la gestión.
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h3 className={textStyles.sectionTitle}>
          Cotizaciones por compañía
          {items.length > 0 && <span className="ml-1.5 font-normal text-slate-500">({items.length})</span>}
        </h3>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            disabled={busy || loading || Boolean(elegida) || (draft !== null && !editingId)}
            title={elegida ? "Ya se eligió una compañía. Reabre la selección para cotizar con otra." : undefined}
            className={cn(buttonStyles.secondary, "h-7 px-2.5 text-[12px]")}
          >
            <Plus size={14} />
            {items.length === 0 && esIssa ? "Agregar cotización" : "Otra compañía"}
          </button>
        )}
      </div>

      {elegida && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 text-[13px] text-slate-800">
          <span className="flex min-w-0 items-start gap-2">
            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-700" />
            <span className="[overflow-wrap:anywhere]">
              Se cierra con <strong>{elegida.compania}</strong>.
              {items.length > 1 && " Las demás quedaron bloqueadas."}
            </span>
          </span>
          {canEdit && resultado !== "ganada" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => service.reabrir(registroId))}
              className={buttonStyles.link}
            >
              Reabrir selección
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="border-b border-slate-200 p-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {draft && (
        <div className="space-y-3 border-b border-slate-200 p-4">
          <p className="text-[13px] font-semibold text-slate-900">
            {editingId
              ? "Editar cotización"
              : items.length === 0 && esIssa
                ? "Nueva cotización"
                : "Nueva cotización con otra compañía"}
          </p>
          {esIssa && editingId && (
            <p className="text-[12px] leading-4 text-slate-500">
              Es un ajuste: no cuenta como otra cotización y queda en el historial.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Compañía *</label>
              <select
                className={selectClass}
                value={draft.compania}
                onChange={(e) => set("compania", e.target.value)}
                disabled={editandoElegida && items.length > 1}
              >
                <option value="">Seleccionar...</option>
                {withValue(companiaOptions, draft.compania).map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>{productoLabel}</label>
              <select className={selectClass} value={draft.producto} onChange={(e) => set("producto", e.target.value)}>
                <option value="">
                  {productosPorCompania && !draft.compania ? "Elige primero la compañía" : "Seleccionar..."}
                </option>
                {withValue(productos.map((p) => p.nombre), draft.producto).map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Tipo de cotización</label>
              <select className={selectClass} value={draft.tipoCotizacion} onChange={(e) => set("tipoCotizacion", e.target.value)}>
                <option value="">Seleccionar...</option>
                {withValue(tipos.map((t) => t.nombre), draft.tipoCotizacion).map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status de la cotización</label>
              <select
                className={selectClass}
                value={draft.estado}
                onChange={(e) => set("estado", e.target.value as CotizacionEstado)}
                disabled={editandoElegida}
              >
                {(editandoElegida ? [draft.estado] : ESTADOS_EDITABLES[portal]).map((estado) => (
                  <option key={estado} value={estado}>{estado}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Moneda</label>
              {monedaFija ? (
                <input className={inputClass} value={monedaFija === "$" ? "Dólares ($)" : "Lempiras (L)"} disabled />
              ) : (
                <select className={selectClass} value={draft.moneda} onChange={(e) => set("moneda", e.target.value as CurrencyCode)}>
                  <option value="L">Lempiras (L)</option>
                  <option value="$">Dólares ($)</option>
                </select>
              )}
            </div>
            <div>
              <label className={labelClass}>Fecha de cotización</label>
              <input type="date" className={inputClass} value={draft.fechaCotizacion} onChange={(e) => set("fechaCotizacion", e.target.value)} />
            </div>
            {!sinSumaAsegurada && (
              <div>
                <label className={labelClass}>Suma asegurada</label>
                <input type="number" min={0} step="0.01" className={inputClass} value={draft.sumaAsegurada} onChange={(e) => set("sumaAsegurada", e.target.value)} />
              </div>
            )}
            <div>
              <label className={labelClass}>Prima</label>
              <input type="number" min={0} step="0.01" className={inputClass} value={draft.prima} onChange={(e) => set("prima", e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Observaciones</label>
            <textarea
              rows={2}
              maxLength={5000}
              className={fieldStyles.textarea}
              value={draft.observaciones}
              onChange={(e) => set("observaciones", e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setEditingId(null);
                setError("");
              }}
              className={buttonStyles.secondary}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className={buttonStyles.primary}
            >
              {busy && <Loader2 size={12} className="animate-spin" />}
              Guardar cotización
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-5 text-slate-400">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        !draft && (
          <p className="px-4 py-4 text-[13px] leading-5 text-slate-500">
            {esIssa
              ? "Aún no hay cotizaciones. Agrega una por cada compañía a la que le pidas precio; los datos de la gestión se copian solos."
              : "Aún no hay cotizaciones. Usa “Otra compañía” para cotizar este mismo prospecto; sus datos se copian solos."}
          </p>
        )
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li
              key={item.id}
              className={cn(
                "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-3",
                item.elegida && "bg-primary-50",
              )}
            >
              <div className={cn("min-w-0 flex-1", item.bloqueada && "opacity-60")}>
                <p className="text-[14px] font-medium leading-[18px] text-slate-900 [overflow-wrap:anywhere]">
                  {item.compania}
                </p>
                <p className="mt-0.5 text-[12px] leading-4 text-slate-500 [overflow-wrap:anywhere]">
                  {[
                    item.producto || `Sin ${productoLabel.toLowerCase()}`,
                    item.tipoCotizacion,
                    formatDate(item.fechaCotizacion),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {item.observaciones && (
                  <p className="mt-0.5 text-[12px] leading-4 text-slate-500 [overflow-wrap:anywhere]">
                    {item.observaciones}
                  </p>
                )}
              </div>

              <div className={cn("text-[13px] leading-[18px] sm:w-[132px]", item.bloqueada && "opacity-60")}>
                <StatusText {...COTIZACION_MARK[item.estado]}>{item.estado}</StatusText>
                {item.bloqueada && (
                  <p className="mt-0.5 flex items-center gap-1 text-[12px] text-slate-500">
                    <Lock size={11} /> Bloqueada
                  </p>
                )}
              </div>

              <div className={cn("text-[14px] leading-[18px] tabular-nums sm:w-28 sm:text-right", item.bloqueada && "opacity-60")}>
                {item.prima != null ? formatCurrency(item.prima, item.moneda) : "Prima —"}
                {!sinSumaAsegurada && item.sumaAsegurada ? (
                  <p className="mt-0.5 text-[12px] leading-4 text-slate-500" title="Suma asegurada">
                    {formatCurrency(item.sumaAsegurada, item.moneda)}
                  </p>
                ) : null}
              </div>

              {canEdit && (
                <div className="flex shrink-0 items-center gap-0.5 sm:w-[124px] sm:justify-end">
                  {!item.bloqueada && !item.elegida && item.estado !== "Declinada por la compañía" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmElegir(item)}
                      title="Cerrar la gestión con esta compañía"
                      className={cn(buttonStyles.secondary, "h-7 px-2 text-[12px]")}
                    >
                      Elegir
                    </button>
                  )}
                  {!item.bloqueada && (!item.elegida || esIssa) && (
                    <RowActionButton icon={Pencil} title="Editar cotización" onClick={() => openEdit(item)} />
                  )}
                  {!item.bloqueada && !item.elegida && !(esIssa && cotizada && items.length === 1) && (
                    <RowActionButton
                      icon={Trash2}
                      danger
                      title="Eliminar cotización"
                      onClick={() => {
                        if (!busy) void run(() => service.remove(registroId, item.id));
                      }}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmElegir)}
        onClose={() => setConfirmElegir(null)}
        onConfirm={() => {
          const target = confirmElegir;
          setConfirmElegir(null);
          if (target) void run(() => service.elegir(registroId, target.id));
        }}
        title="Cerrar con esta compañía"
        message={`La gestión quedará con ${confirmElegir?.compania ?? ""} (${productoLabel.toLowerCase()} y prima de esta cotización)${items.length > 1 ? " y las demás cotizaciones se bloquearán" : ""}.`}
        confirmText="Elegir compañía"
      />
    </section>
  );
};
