import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2, Pencil } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { ProspectosBitacoraService } from "../../services/bitacoraGestion.service";
import { ProspectosService } from "../../services/prospectos.service";
import { useNotificationStore } from "../../stores/notifications.store";
import type {
  EntradaBitacoraGestion,
  Prospecto,
  ProspectoContacto,
  ProspectoLinea,
} from "../../types/models";
import { DATE_LABELS, LOSS_REASONS } from "../../utils/commercialWorkflow";
import { formatDate } from "../../utils/dates";
import {
  ESTADOS_CONTACTO,
  LINEAS,
  lineaLabel,
  lineasParaConvertir,
  prospectoMark,
  tieneGestion,
} from "../../utils/prospectos";
import { gestionMark } from "../../utils/statusTone";
import { Dato, HistorialPanel, type NuevaActividad } from "../drawers/HistorialPanel";
import { Drawer } from "../forms/Drawer";
import { InputField, SelectField } from "../forms/FormFields";
import { Notice } from "../ui/Notice";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatusText } from "../ui/StatusText";
import { buttonStyles, surface, textStyles } from "../ui/styles";

interface ProspectoDetailDrawerProps {
  prospecto: Prospecto | null;
  onClose: () => void;
  onChange: (prospecto: Prospecto) => void;
  onEdit: (prospecto: Prospecto) => void;
  onConvert: (prospecto: Prospecto) => void;
}

type Filtro = "all" | "estado" | "actividad";
type Panel = "enviar" | "perder" | null;

const FILTROS: { value: Filtro; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "estado", label: "Cambios de estado" },
  { value: "actividad", label: "Actividades" },
];

const CONTACTO_OPTIONS = ESTADOS_CONTACTO.map((value) => ({ value, label: value }));
const MOTIVOS = LOSS_REASONS.comercial.map((value) => ({ value, label: value }));

/** Ficha del prospecto: datos, avance, envío a otra área, gestiones e historial. */
export const ProspectoDetailDrawer = ({
  prospecto,
  onClose,
  onChange,
  onEdit,
  onConvert,
}: ProspectoDetailDrawerProps) => {
  const { user } = useAuth();
  const { notifications, markAsRead } = useNotificationStore();
  const [entradas, setEntradas] = useState<EntradaBitacoraGestion[]>([]);
  const [cargando, setCargando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("all");
  const [panel, setPanel] = useState<Panel>(null);
  const [motivo, setMotivo] = useState("");
  const [destino, setDestino] = useState("");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const id = prospecto?.id;
  const cargarHistorial = useCallback(async () => {
    if (!id) return;
    setCargando(true);
    try {
      setEntradas(await ProspectosBitacoraService.getAll(id));
    } catch {
      setEntradas([]);
    } finally {
      setCargando(false);
    }
  }, [id]);

  const cerrarPanel = () => {
    setPanel(null);
    setMotivo("");
    setDestino("");
    setNota("");
    setError("");
  };

  useEffect(() => {
    setFiltro("all");
    setEntradas([]);
    cerrarPanel();
    void cargarHistorial();
  }, [cargarHistorial]);

  // Al abrirlo, sus avisos quedan leídos.
  useEffect(() => {
    if (!id) return;
    notifications
      .filter((item) => !item.read && item.linkTo === `/prospectos?id=${id}`)
      .forEach((item) => void markAsRead(item.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!prospecto || !user) return null;

  const { estado, linea, envioPendiente, puedeAtender } = prospecto;
  const perdido = estado === "Perdido";
  const convertido = tieneGestion(prospecto);
  const puedeConvertir = puedeAtender && !perdido && lineasParaConvertir(user).length > 0;
  // A su área actual solo se reenvía si ya la atendió.
  const destinos = LINEAS.filter(
    (item) => item.value !== linea || (item.value !== "ventas" && !envioPendiente),
  );

  const guardar = async (accion: () => Promise<Prospecto>) => {
    setGuardando(true);
    setError("");
    try {
      const actualizado = await accion();
      cerrarPanel();
      onChange(actualizado);
      if (actualizado.id === id) await cargarHistorial();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el cambio");
    } finally {
      setGuardando(false);
    }
  };

  // La actividad cambia la próxima acción de la lista.
  const refrescar = async () => {
    await cargarHistorial();
    const todos = await ProspectosService.getAll();
    const actual = todos.find((item) => item.id === prospecto.id);
    if (actual) onChange(actual);
  };

  const handleCrear = async (actividad: NuevaActividad) => {
    await ProspectosBitacoraService.create(prospecto.id, actividad);
    await refrescar();
  };

  const handleFinalizar = async (entradaId: string) => {
    await ProspectosBitacoraService.finalizar(prospecto.id, entradaId);
    await refrescar();
  };

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={prospecto.nombre}
      subtitle={`${prospecto.vendedor} · ${prospecto.canal}`}
      width="lg"
    >
      <div className="space-y-4">
        {!prospecto.telefono && (
          <Notice tone="warning">
            Falta el teléfono. Complétalo para poder enviarlo o convertirlo a gestión.
          </Notice>
        )}
        {envioPendiente && linea !== "ventas" && (
          <Notice>En {lineaLabel(linea)}, pendiente de abrir su gestión.</Notice>
        )}

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
          <Dato label="Estado">
            <StatusText {...prospectoMark(prospecto)}>{estado}</StatusText>
          </Dato>
          <Dato label="Teléfono">
            {prospecto.telefono && (
              <a
                href={`tel:${prospecto.telefono.split("/")[0].replace(/[^\d+]/g, "")}`}
                className="text-primary-700 hover:underline"
              >
                {prospecto.telefono}
              </a>
            )}
          </Dato>
          <div className="col-span-2">
            <Dato label="Correo">
              {prospecto.correo && (
                <a href={`mailto:${prospecto.correo}`} className="text-primary-700 hover:underline">
                  {prospecto.correo}
                </a>
              )}
            </Dato>
          </div>
          <Dato label="Lo atiende">{lineaLabel(linea)}</Dato>
          <Dato label="Producto de interés">{prospecto.productoInteres}</Dato>
          <Dato label={DATE_LABELS.prospecto}>{formatDate(prospecto.fechaIngreso)}</Dato>
          <Dato label={perdido ? "Motivo de pérdida" : "Próxima acción"}>
            {perdido
              ? prospecto.motivoPerdida
              : prospecto.proximaAccion &&
                `${prospecto.proximaAccion.contenido} (${formatDate(prospecto.proximaAccion.fecha)})`}
          </Dato>
          {prospecto.observaciones ? (
            <div className="col-span-full">
              <Dato label="Observaciones">{prospecto.observaciones}</Dato>
            </div>
          ) : null}
        </dl>

        {puedeAtender && (
          <div className="flex flex-wrap gap-2">
            {puedeConvertir && (
              <button
                type="button"
                onClick={() => onConvert(prospecto)}
                disabled={!prospecto.telefono}
                className={buttonStyles.primary}
              >
                {convertido ? "Abrir otra gestión" : "Convertir a gestión"}
              </button>
            )}
            {!perdido && (
              <button
                type="button"
                onClick={() => setPanel(panel === "enviar" ? null : "enviar")}
                aria-expanded={panel === "enviar"}
                disabled={!prospecto.telefono}
                className={buttonStyles.secondary}
              >
                Enviar a otra área
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(prospecto)}
              className={buttonStyles.secondary}
            >
              <Pencil size={14} />
              Editar
            </button>
            {perdido ? (
              <button
                type="button"
                disabled={guardando}
                onClick={() =>
                  void guardar(() => ProspectosService.setEstado(prospecto.id, "Contactado"))
                }
                className={buttonStyles.secondary}
              >
                Reabrir
              </button>
            ) : (
              !convertido && (
                <button
                  type="button"
                  onClick={() => setPanel(panel === "perder" ? null : "perder")}
                  aria-expanded={panel === "perder"}
                  className={buttonStyles.ghost}
                >
                  Marcar perdido
                </button>
              )
            )}
          </div>
        )}

        {panel && (
          <form
            className={`${surface} space-y-4 p-4`}
            onSubmit={(event) => {
              event.preventDefault();
              void guardar(() =>
                panel === "enviar"
                  ? ProspectosService.enviar(prospecto.id, destino as ProspectoLinea, nota)
                  : ProspectosService.setEstado(prospecto.id, "Perdido", motivo),
              );
            }}
          >
            {panel === "enviar" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField
                  label="Área"
                  value={destino}
                  onChange={(event) => setDestino(event.target.value)}
                  options={destinos.map(({ value, label }) => ({ value, label }))}
                  required
                />
                <InputField
                  label="Nota para el área"
                  value={nota}
                  onChange={(event) => setNota(event.target.value)}
                  maxLength={500}
                />
              </div>
            ) : (
              <SelectField
                label="Motivo de pérdida"
                value={motivo}
                onChange={(event) => setMotivo(event.target.value)}
                options={MOTIVOS}
                required
              />
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={cerrarPanel} className={buttonStyles.secondary}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className={panel === "perder" ? buttonStyles.danger : buttonStyles.primary}
              >
                {guardando && <Loader2 size={14} className="animate-spin" />}
                {panel === "enviar" ? "Enviar prospecto" : "Marcar perdido"}
              </button>
            </div>
          </form>
        )}

        {error && <Notice tone="error">{error}</Notice>}

        {puedeAtender && !perdido && !convertido && (
          <div>
            <p className={`${textStyles.label} mb-1`}>Avance del contacto</p>
            <SegmentedControl<ProspectoContacto>
              ariaLabel="Avance del contacto"
              options={CONTACTO_OPTIONS}
              value={estado as ProspectoContacto}
              onChange={(value) => {
                if (value !== estado && !guardando) {
                  void guardar(() => ProspectosService.setEstado(prospecto.id, value));
                }
              }}
            />
          </div>
        )}

        {prospecto.gestiones.length > 0 && (
          <section>
            <h3 className={textStyles.sectionTitle}>Gestiones abiertas a partir de él</h3>
            <ul className={`${surface} mt-2 divide-y divide-slate-100`}>
              {prospecto.gestiones.map((gestion) => (
                <li
                  key={gestion.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] leading-[18px] text-slate-900 [overflow-wrap:anywhere]">
                      {gestion.producto}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-4 text-slate-500">
                      {lineaLabel(gestion.linea)} · {gestion.compania} ·{" "}
                      {formatDate(gestion.fechaCotizacion)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[13px]">
                    <StatusText {...gestionMark(gestion)}>{gestion.status}</StatusText>
                    {gestion.ruta && (
                      <Link to={gestion.ruta} className={buttonStyles.link}>
                        Abrir
                        <ArrowRight size={13} />
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <HistorialPanel
        entradas={entradas.filter((entrada) => filtro === "all" || entrada.tipo === filtro)}
        loading={cargando}
        filtros={FILTROS}
        filtro={filtro}
        onFiltroChange={setFiltro}
        readOnly={!puedeAtender}
        onCrear={handleCrear}
        onFinalizar={handleFinalizar}
      />
    </Drawer>
  );
};
