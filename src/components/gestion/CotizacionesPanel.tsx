import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { CheckCircle2, Loader2, Lock, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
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

const ESTADOS_EDITABLES: CotizacionEstado[] = ["En revisión interna", "Enviada al cliente", "Rechazada"];

const ESTADO_CLASS: Record<CotizacionEstado, string> = {
  "En revisión interna": "bg-amber-100 text-amber-800",
  "Enviada al cliente": "bg-blue-100 text-blue-800",
  Aceptada: "bg-emerald-100 text-emerald-800",
  Rechazada: "bg-rose-100 text-rose-700",
};

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const labelClass = "mb-1 block text-[11px] font-medium text-slate-500";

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
  /** Abre directamente el formulario de una cotización nueva. */
  autoOpenNew?: boolean;
  /** Se llama con la lista actualizada (para sincronizar la compañía elegida). */
  onChange?: (cotizaciones: CotizacionGestion[]) => void;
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
  autoOpenNew = false,
  onChange,
}: Props) => {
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
      estado: "En revisión interna",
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
  const withValue = (options: string[], value: string) =>
    value && !options.includes(value) ? [value, ...options] : options;

  return (
    <section
      className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.03] p-4"
      // Enter dentro del panel no debe enviar el formulario de la gestión.
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">
            Cotizaciones por compañía{items.length > 0 ? ` (${items.length})` : ""}
          </h3>
          <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
            {defaults.asegurado || "Prospecto"}
            {defaults.vendedor ? ` · ${defaults.vendedor}` : ""}: cotízalo con varias compañías y
            elige con cuál se cierra.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            disabled={busy || loading || Boolean(elegida) || (draft !== null && !editingId)}
            title={elegida ? "Ya se eligió una compañía. Reabre la selección para cotizar con otra." : undefined}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={14} />
            Otra compañía
          </button>
        )}
      </div>

      {elegida && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <span className="flex min-w-0 items-start gap-1.5">
            <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
            <span className="[overflow-wrap:anywhere]">
              Se cierra con <strong>{elegida.compania}</strong>. Las demás cotizaciones quedaron bloqueadas.
            </span>
          </span>
          {canEdit && resultado !== "ganada" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => service.reabrir(registroId))}
              className="flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 font-medium hover:bg-emerald-100 disabled:opacity-50"
            >
              <RotateCcw size={12} />
              Reabrir selección
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {draft && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-xs font-semibold text-slate-700">
            {editingId ? "Editar cotización" : "Nueva cotización con otra compañía"}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Compañía *</label>
              <select className={inputClass} value={draft.compania} onChange={(e) => set("compania", e.target.value)}>
                <option value="">Seleccionar...</option>
                {withValue(companiaOptions, draft.compania).map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>{productoLabel}</label>
              <select className={inputClass} value={draft.producto} onChange={(e) => set("producto", e.target.value)}>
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
              <select className={inputClass} value={draft.tipoCotizacion} onChange={(e) => set("tipoCotizacion", e.target.value)}>
                <option value="">Seleccionar...</option>
                {withValue(tipos.map((t) => t.nombre), draft.tipoCotizacion).map((nombre) => (
                  <option key={nombre} value={nombre}>{nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status de la cotización</label>
              <select
                className={inputClass}
                value={draft.estado}
                onChange={(e) => set("estado", e.target.value as CotizacionEstado)}
              >
                {ESTADOS_EDITABLES.map((estado) => (
                  <option key={estado} value={estado}>{estado}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Moneda</label>
              {monedaFija ? (
                <input className={inputClass} value={monedaFija === "$" ? "Dólares ($)" : "Lempiras (L)"} disabled />
              ) : (
                <select className={inputClass} value={draft.moneda} onChange={(e) => set("moneda", e.target.value as CurrencyCode)}>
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
              className={inputClass}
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
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
            >
              {busy && <Loader2 size={12} className="animate-spin" />}
              Guardar cotización
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-3 text-slate-400">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        !draft && (
          <p className="text-xs text-slate-500">
            Aún no hay cotizaciones con otras compañías. Usa “Otra compañía” para cotizar este mismo
            prospecto con una aseguradora distinta; los datos del prospecto se copian solos.
          </p>
        )
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={clsx(
                "rounded-lg border bg-white p-3",
                item.elegida ? "border-emerald-300 ring-1 ring-emerald-200" : "border-slate-200",
                item.bloqueada && "opacity-70",
              )}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800 [overflow-wrap:anywhere]">{item.compania}</span>
                    <span className={clsx("rounded-full px-2 py-0.5 text-[10px] font-semibold", ESTADO_CLASS[item.estado])}>
                      {item.estado}
                    </span>
                    {item.bloqueada && (
                      <span className="flex items-center gap-1 text-[10px] font-medium text-slate-500">
                        <Lock size={11} /> Bloqueada
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">
                    {[item.producto, item.tipoCotizacion].filter(Boolean).join(" · ") ||
                      `Sin ${productoLabel.toLowerCase()}`}
                    {" · "}
                    {formatDate(item.fechaCotizacion)}
                  </p>
                  {item.observaciones && (
                    <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">{item.observaciones}</p>
                  )}
                </div>
                <div className="shrink-0 text-xs sm:text-right">
                  <div className="font-semibold text-slate-900">
                    {item.prima != null ? formatCurrency(item.prima, item.moneda) : "Prima —"}
                  </div>
                  {!sinSumaAsegurada && Boolean(item.sumaAsegurada) && item.sumaAsegurada != null && (
                    <div className="text-slate-500">SA {formatCurrency(item.sumaAsegurada, item.moneda)}</div>
                  )}
                </div>
              </div>

              {canEdit && !item.bloqueada && !item.elegida && (
                <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEdit(item)}
                    className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                  >
                    <Pencil size={11} /> Editar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => service.remove(registroId, item.id))}
                    className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 size={11} /> Eliminar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmElegir(item)}
                    className="flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={11} /> Elegir esta compañía
                  </button>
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
        message={`La gestión quedará con ${confirmElegir?.compania ?? ""} (${productoLabel.toLowerCase()} y prima de esta cotización) y las demás cotizaciones se bloquearán.`}
        confirmText="Elegir compañía"
      />
    </section>
  );
};
