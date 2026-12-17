import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
import { ResultadoComercial } from "../../types/models";
import { DATE_LABELS } from "../../utils/commercialWorkflow";
import { formatDate } from "../../utils/dates";
import { formatCurrency } from "../../utils/format";
import { DrawerFooter } from "../forms/Drawer";
import { InputField, TextAreaField } from "../forms/FormFields";
import { StatusCell } from "../tables/gestionCells";
import { EmptyNotice } from "../ui/EmptyNotice";
import { Notice } from "../ui/Notice";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatusGlyph } from "../ui/StatusText";
import { buttonStyles, textStyles } from "../ui/styles";

const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
};

const formatFecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" });

// ── Resumen de la gestión ────────────────────────────────────────────────

export interface ResumenGestion {
  status: string;
  resultadoComercial: ResultadoComercial;
  motivoPerdida?: string | null;
  motivoCancelacion?: string | null;
  producto: string;
  compania: string;
  vendedor: string;
  canal: string;
  moneda: "L" | "$";
  sumaAsegurada: number;
  prima: number;
  fechaIngreso: string;
  fechaCotizacion?: string | null;
  fechaIngresoCompania?: string | null;
  fechaCierre?: string | null;
  fechaVigencia?: string | null;
  fechaRenovacion?: string | null;
  observaciones?: string;
  /** Enlace al prospecto del que nació la gestión. */
  prospectoId?: string | null;
  /** FIA llama "registro" a la fecha de entrada. */
  labelIngreso?: string;
}

export const Dato = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className={textStyles.label}>{label}</dt>
    <dd className="mt-0.5 text-[14px] leading-[18px] text-slate-900 [overflow-wrap:anywhere]">
      {children || <span className="text-slate-400">—</span>}
    </dd>
  </div>
);

export const GestionResumen = ({ gestion }: { gestion: ResumenGestion }) => {
  const fecha = (value?: string | null) => (value ? formatDate(value) : null);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
      <div className="col-span-2">
        <dt className={textStyles.label}>Status</dt>
        <dd className="mt-0.5 text-[14px] leading-[18px]">
          <StatusCell item={gestion} />
        </dd>
      </div>
      <Dato label="Prima">{formatCurrency(gestion.prima, gestion.moneda)}</Dato>
      <Dato label="Suma asegurada">
        {gestion.sumaAsegurada ? formatCurrency(gestion.sumaAsegurada, gestion.moneda) : null}
      </Dato>
      <Dato label="Producto">{gestion.producto}</Dato>
      <Dato label="Compañía">{gestion.compania}</Dato>
      <Dato label="Vendedor">{gestion.vendedor}</Dato>
      <Dato label="Canal">{gestion.canal}</Dato>
      <Dato label={gestion.labelIngreso ?? DATE_LABELS.prospecto}>{fecha(gestion.fechaIngreso)}</Dato>
      <Dato label={DATE_LABELS.ingreso}>{fecha(gestion.fechaCotizacion)}</Dato>
      <Dato label="Ingreso a compañía">{fecha(gestion.fechaIngresoCompania)}</Dato>
      <Dato label={DATE_LABELS.cierre}>{fecha(gestion.fechaCierre)}</Dato>
      {gestion.fechaVigencia ? (
        <Dato label={DATE_LABELS.vigencia}>{fecha(gestion.fechaVigencia)}</Dato>
      ) : null}
      {gestion.fechaRenovacion ? (
        <Dato label="Fecha de renovación">{fecha(gestion.fechaRenovacion)}</Dato>
      ) : null}
      {gestion.observaciones ? (
        <div className="col-span-full">
          <Dato label="Observaciones">{gestion.observaciones}</Dato>
        </div>
      ) : null}
      {gestion.prospectoId ? (
        <div className="col-span-full">
          <Link to={`/prospectos?id=${gestion.prospectoId}`} className={buttonStyles.link}>
            Ver el prospecto y su seguimiento
          </Link>
        </div>
      ) : null}
    </dl>
  );
};

// ── Historial ────────────────────────────────────────────────────────────

export interface EntradaHistorial {
  id: string;
  nombreUsuario: string | null;
  tipo: "estado" | "actividad" | "cotizacion" | "movimiento";
  contenido: string;
  datosExtra?: { de?: string; a?: string } | null;
  fechaInicio: string | null;
  fechaFinAprox: string | null;
  finalizada: boolean;
  finalizadaEn: string | null;
  creadoEn: string;
}

export interface NuevaActividad {
  contenido: string;
  fechaInicio?: string;
  fechaFinAprox?: string;
}

const EntradaItem = ({
  entrada,
  finalizando,
  onFinalizar,
}: {
  entrada: EntradaHistorial;
  finalizando: boolean;
  onFinalizar?: () => void;
}) => {
  const esEstado = entrada.tipo === "estado";
  const esActividad = entrada.tipo === "actividad";
  const fechas = [
    entrada.fechaInicio && `Inicio ${formatFecha(entrada.fechaInicio)}`,
    entrada.fechaFinAprox && `Fin aprox. ${formatFecha(entrada.fechaFinAprox)}`,
    entrada.finalizadaEn && `Completada ${formatFecha(entrada.finalizadaEn)}`,
  ].filter(Boolean);

  return (
    <li className="group relative flex gap-3 pb-5 last:pb-0">
      {/* Línea que une las entradas */}
      <span aria-hidden className="absolute bottom-0 left-[4.5px] top-5 w-px bg-slate-200 group-last:hidden" />
      <StatusGlyph
        kind={!esActividad || entrada.finalizada ? "full" : "empty"}
        tone={esEstado ? "info" : entrada.finalizada ? "positive" : "neutral"}
        className="relative mt-1 bg-white"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          {esEstado && entrada.datosExtra ? (
            <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-[14px] leading-[18px]">
              <span className="text-slate-600">{entrada.datosExtra.de}</span>
              <ArrowRight size={13} className="shrink-0 text-slate-400" />
              <span className="font-medium text-slate-900">{entrada.datosExtra.a}</span>
            </p>
          ) : (
            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-slate-900">
              {entrada.contenido}
            </p>
          )}
          {esActividad && !entrada.finalizada && onFinalizar && (
            <button
              type="button"
              onClick={onFinalizar}
              disabled={finalizando}
              className={buttonStyles.link}
            >
              {finalizando && <Loader2 size={12} className="animate-spin" />}
              Marcar finalizada
            </button>
          )}
        </div>
        <p className="mt-1 text-[12px] leading-4 tracking-[0.32px] text-slate-500">
          {[
            entrada.nombreUsuario ?? "Usuario",
            timeAgo(entrada.creadoEn),
            esActividad && entrada.finalizada ? "Finalizada" : null,
            ...fechas,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </li>
  );
};

interface HistorialPanelProps<F extends string> {
  entradas: EntradaHistorial[];
  loading: boolean;
  filtros: readonly { value: F; label: string }[];
  filtro: F;
  onFiltroChange: (value: F) => void;
  /** Filtro adicional, a la derecha de los tipos. */
  extraFilter?: ReactNode;
  readOnly?: boolean;
  onCrear: (actividad: NuevaActividad) => Promise<void>;
  onFinalizar: (entradaId: string) => Promise<void>;
}

/** Bitácora de una gestión: filtros, línea de tiempo y alta de actividades. */
export const HistorialPanel = <F extends string>({
  entradas,
  loading,
  filtros,
  filtro,
  onFiltroChange,
  extraFilter,
  readOnly = false,
  onCrear,
  onFinalizar,
}: HistorialPanelProps<F>) => {
  const [contenido, setContenido] = useState("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFinAprox, setFechaFinAprox] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [finalizando, setFinalizando] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleGuardar = async () => {
    if (!contenido.trim()) return;
    setGuardando(true);
    setError("");
    try {
      await onCrear({
        contenido: contenido.trim(),
        fechaInicio: fechaInicio || undefined,
        fechaFinAprox: fechaFinAprox || undefined,
      });
      setContenido("");
      setFechaInicio("");
      setFechaFinAprox("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la actividad");
    } finally {
      setGuardando(false);
    }
  };

  const handleFinalizar = async (id: string) => {
    setFinalizando(id);
    setError("");
    try {
      await onFinalizar(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo finalizar la actividad");
    } finally {
      setFinalizando(null);
    }
  };

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h3 className={textStyles.sectionTitle}>Historial</h3>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel="Tipo de registro"
            options={filtros}
            value={filtro}
            onChange={onFiltroChange}
          />
          {extraFilter}
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-8 text-slate-400">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : entradas.length === 0 ? (
          <EmptyNotice compact title="Sin registros en el historial" />
        ) : (
          <ul>
            {entradas.map((entrada) => (
              <EntradaItem
                key={entrada.id}
                entrada={entrada}
                finalizando={finalizando === entrada.id}
                onFinalizar={readOnly ? undefined : () => void handleFinalizar(entrada.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {!readOnly && (
        <>
          <div className="mb-5 mt-6 space-y-3 border-t border-slate-200 pt-4">
            <h3 className={textStyles.sectionTitle}>Nueva actividad</h3>
            <TextAreaField
              label="Descripción"
              rows={3}
              value={contenido}
              onChange={(event) => setContenido(event.target.value)}
            />
            <div className="grid grid-cols-2 gap-4">
              <InputField
                label="Fecha de inicio"
                type="date"
                value={fechaInicio}
                onChange={(event) => setFechaInicio(event.target.value)}
              />
              <InputField
                label="Fecha de fin aprox."
                type="date"
                value={fechaFinAprox}
                onChange={(event) => setFechaFinAprox(event.target.value)}
              />
            </div>
            {error && <Notice tone="error">{error}</Notice>}
          </div>

          <DrawerFooter>
            <button
              type="button"
              onClick={() => void handleGuardar()}
              disabled={!contenido.trim() || !fechaInicio || !fechaFinAprox || guardando}
              className={buttonStyles.primary}
            >
              {guardando && <Loader2 size={14} className="animate-spin" />}
              Guardar actividad
            </button>
          </DrawerFooter>
        </>
      )}
    </>
  );
};
