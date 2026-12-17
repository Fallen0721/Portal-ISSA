import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { CanalesService } from "../../services/canales.service";
import { ProductosService } from "../../services/productos.service";
import { ProspectosService, duplicadosDe } from "../../services/prospectos.service";
import { VendedoresService } from "../../services/vendedores.service";
import type {
  CatalogItem,
  Prospecto,
  ProspectoInput,
  RevisionDuplicados,
} from "../../types/models";
import { DATE_LABELS } from "../../utils/commercialWorkflow";
import { toDateKey, todayKey } from "../../utils/dates";
import { canManageAll } from "../../utils/permissions";
import { Drawer, FormActions, FormSection } from "../forms/Drawer";
import { FieldHint, InputField, SelectField, TextAreaField } from "../forms/FormFields";
import { Notice } from "../ui/Notice";
import { DuplicadosAviso } from "./DuplicadosAviso";

interface ProspectoFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Sin él, registra uno nuevo. */
  prospecto?: Prospecto;
  onSaved: (prospecto: Prospecto) => void;
  /** Abre otro prospecto (uno parecido al que se escribe). */
  onVer: (prospectoId: string) => void;
}

const SIN_PARECIDOS: RevisionDuplicados = { coincidencias: [], bloqueado: false };

const valoresDe = (prospecto?: Prospecto): ProspectoInput => ({
  nombre: prospecto?.nombre ?? "",
  telefono: prospecto?.telefono ?? "",
  correo: prospecto?.correo ?? "",
  canal: prospecto?.canal ?? "",
  productoInteres: prospecto?.productoInteres ?? "",
  fechaIngreso: prospecto ? toDateKey(prospecto.fechaIngreso) : todayKey(),
  observaciones: prospecto?.observaciones ?? "",
  vendedor: prospecto?.vendedor,
  proximaAccion: "",
  proximaAccionFecha: "",
});

// Conserva el valor guardado aunque ya no esté en el catálogo.
const opciones = (items: string[], actual?: string | null) =>
  Array.from(new Set([...(actual ? [actual] : []), ...items])).map((value) => ({
    value,
    label: value,
  }));

/** Alta y edición de un prospecto, con revisión de duplicados mientras se escribe. */
export const ProspectoFormDrawer = ({
  isOpen,
  onClose,
  prospecto,
  onSaved,
  onVer,
}: ProspectoFormDrawerProps) => {
  const { user } = useAuth();
  const asignaVendedor = user !== null && canManageAll(user);
  const [form, setForm] = useState<ProspectoInput>(() => valoresDe(prospecto));
  const [revision, setRevision] = useState(SIN_PARECIDOS);
  const [confirmado, setConfirmado] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [canales, setCanales] = useState<CatalogItem[]>([]);
  const [productos, setProductos] = useState<CatalogItem[]>([]);
  const [vendedores, setVendedores] = useState<CatalogItem[]>([]);
  const avisosRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm({ ...valoresDe(prospecto), vendedor: prospecto?.vendedor ?? user?.name });
    setRevision(SIN_PARECIDOS);
    setConfirmado(false);
    setError("");
  }, [isOpen, prospecto, user?.name]);

  useEffect(() => {
    if (!isOpen) return;
    CanalesService.getAll("issa").then(setCanales).catch(() => setCanales([]));
    ProductosService.getAll(undefined, undefined, "issa")
      .then(setProductos)
      .catch(() => setProductos([]));
    if (asignaVendedor) {
      VendedoresService.getAll("issa").then(setVendedores).catch(() => setVendedores([]));
    }
  }, [isOpen, asignaVendedor]);

  // Al editar solo se revisa si cambió algo que identifica a la persona.
  const { nombre, telefono, correo } = form;
  const cambioContacto =
    !prospecto ||
    nombre.trim() !== prospecto.nombre ||
    telefono.trim() !== prospecto.telefono ||
    correo.trim().toLowerCase() !== (prospecto.correo ?? "");

  useEffect(() => {
    if (!isOpen) return;
    setConfirmado(false);
    const hayDatos = nombre.trim().length >= 3 || telefono.replace(/\D/g, "").length >= 8;
    if (!cambioContacto || !hayDatos) {
      setRevision(SIN_PARECIDOS);
      return;
    }
    let vigente = true;
    const timer = setTimeout(() => {
      ProspectosService.revisarDuplicados({ nombre, telefono, correo, excluirId: prospecto?.id })
        .then((resultado) => {
          if (vigente) setRevision(resultado);
        })
        // Si falla, el servidor vuelve a revisar al guardar.
        .catch(() => undefined);
    }, 450);
    return () => {
      vigente = false;
      clearTimeout(timer);
    };
  }, [isOpen, nombre, telefono, correo, cambioContacto, prospecto?.id]);

  const cambiar =
    (campo: keyof ProspectoInput) =>
    (
      event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
    ) => {
      const { value } = event.target;
      setForm((actual) => ({ ...actual, [campo]: value }));
    };

  const mostrarAvisos = () =>
    requestAnimationFrame(() =>
      avisosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (guardando) return;
    if (revision.coincidencias.length > 0 && !confirmado) {
      mostrarAvisos();
      return;
    }
    setGuardando(true);
    setError("");
    try {
      const body = { ...form, confirmarDuplicado: confirmado };
      onSaved(
        prospecto
          ? await ProspectosService.update(prospecto.id, body)
          : await ProspectosService.create(body),
      );
    } catch (err) {
      const duplicados = duplicadosDe(err);
      if (duplicados) {
        setRevision(duplicados);
        setConfirmado(false);
      } else {
        setError(err instanceof Error ? err.message : "No se pudo guardar el prospecto");
      }
      mostrarAvisos();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={prospecto ? "Editar prospecto" : "Nuevo prospecto"}
      dismissible={false}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <FormSection title="Contacto">
          <InputField
            label="Nombre del prospecto"
            value={form.nombre}
            onChange={cambiar("nombre")}
            maxLength={190}
            autoComplete="off"
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              label="Teléfono"
              type="tel"
              value={form.telefono}
              onChange={cambiar("telefono")}
              maxLength={80}
              autoComplete="off"
              required
            />
            <InputField
              label="Correo"
              type="email"
              value={form.correo}
              onChange={cambiar("correo")}
              maxLength={190}
              autoComplete="off"
            />
          </div>
          <FieldHint>Si tiene varios teléfonos, sepáralos con /.</FieldHint>

          <div ref={avisosRef} className="space-y-3 empty:hidden">
            {revision.coincidencias.length > 0 && (
              <DuplicadosAviso
                revision={revision}
                confirmado={confirmado}
                onConfirmar={setConfirmado}
                onVer={onVer}
              />
            )}
            {error && <Notice tone="error">{error}</Notice>}
          </div>
        </FormSection>

        <FormSection title="Interés">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Canal"
              value={form.canal}
              onChange={cambiar("canal")}
              options={opciones(canales.map((item) => item.nombre), prospecto?.canal)}
              required
            />
            <SelectField
              label="Producto de interés"
              value={form.productoInteres}
              onChange={cambiar("productoInteres")}
              options={opciones(productos.map((item) => item.nombre), prospecto?.productoInteres)}
            />
            <InputField
              label={DATE_LABELS.prospecto}
              type="date"
              value={form.fechaIngreso}
              onChange={cambiar("fechaIngreso")}
              max={todayKey()}
              required
            />
            {asignaVendedor && (
              <SelectField
                label="Vendedor"
                value={form.vendedor ?? ""}
                onChange={cambiar("vendedor")}
                options={opciones(
                  [...(user ? [user.name] : []), ...vendedores.map((item) => item.nombre)],
                  prospecto?.vendedor,
                )}
                required
              />
            )}
          </div>
          <TextAreaField
            label="Observaciones"
            rows={3}
            value={form.observaciones}
            onChange={cambiar("observaciones")}
            maxLength={5000}
          />
        </FormSection>

        {!prospecto && (
          <FormSection title="Próxima acción">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
              <InputField
                label="Qué sigue"
                placeholder="Llamar, visitar, enviar información"
                value={form.proximaAccion}
                onChange={cambiar("proximaAccion")}
                maxLength={500}
                required={Boolean(form.proximaAccionFecha)}
              />
              <InputField
                label="Para cuándo"
                type="date"
                value={form.proximaAccionFecha}
                onChange={cambiar("proximaAccionFecha")}
                min={todayKey()}
                required={Boolean(form.proximaAccion?.trim())}
              />
            </div>
          </FormSection>
        )}

        <FormActions
          onCancel={onClose}
          submitLabel={prospecto ? "Guardar cambios" : "Guardar prospecto"}
          isSubmitting={guardando}
          disabled={revision.bloqueado}
        />
      </form>
    </Drawer>
  );
};
