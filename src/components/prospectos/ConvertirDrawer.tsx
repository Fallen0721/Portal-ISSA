import { useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { CompaniasService } from "../../services/companias.service";
import { ProductosService } from "../../services/productos.service";
import { ProspectosService } from "../../services/prospectos.service";
import type {
  ConversionInput,
  CurrencyCode,
  Prospecto,
  ProspectoLinea,
} from "../../types/models";
import { DATE_LABELS } from "../../utils/commercialWorkflow";
import { toDateKey, todayKey } from "../../utils/dates";
import { lineaInfo, lineasParaConvertir } from "../../utils/prospectos";
import { MONEDA_OPTIONS } from "../filters/fields";
import { Drawer, FormActions, FormSection } from "../forms/Drawer";
import { CheckboxField, FieldHint, InputField, SelectField } from "../forms/FormFields";
import { Notice } from "../ui/Notice";

interface ConvertirDrawerProps {
  /** null = cerrado. */
  prospecto: Prospecto | null;
  onClose: () => void;
  onConverted: (resultado: { prospecto: Prospecto; ruta: string }) => void;
}

const TIPO_LABELS: Record<string, string> = {
  Renovacion: "Renovación",
  Inclusion: "Inclusión",
  Asignacion: "Asignación",
};

const opciones = (values: string[]) =>
  values.map((value) => ({ value, label: TIPO_LABELS[value] ?? value }));

/** Abre la gestión de un prospecto: línea, producto y las compañías a cotizar. */
export const ConvertirDrawer = ({ prospecto, onClose, onConverted }: ConvertirDrawerProps) => {
  const { user } = useAuth();
  const lineas = user ? lineasParaConvertir(user) : [];
  const [form, setForm] = useState<ConversionInput | null>(null);
  const [productos, setProductos] = useState<string[]>([]);
  const [companias, setCompanias] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const formDeLinea = (item: Prospecto, linea: ProspectoLinea): ConversionInput => ({
    linea,
    tipo: lineaInfo(linea).tipos[0],
    producto: item.productoInteres ?? "",
    companias: item.companiaInteres ? [item.companiaInteres] : [],
    moneda: "L",
    sumaAsegurada: null,
    fechaCotizacion: todayKey(),
  });

  useEffect(() => {
    setError("");
    if (!prospecto || lineas.length === 0) {
      setForm(null);
      return;
    }
    const inicial = lineas.find((linea) => linea.value === prospecto.linea) ?? lineas[0];
    setForm(formDeLinea(prospecto, inicial.value));
    // Solo al abrir con otro prospecto: las líneas dependen del rol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospecto]);

  const linea = form?.linea;
  useEffect(() => {
    if (!linea) return;
    let vigente = true;
    const area = lineaInfo(linea).catalogArea;
    Promise.all([
      ProductosService.getAll(area, undefined, "issa").catch(() => []),
      CompaniasService.getAll(area, "issa").catch(() => []),
    ]).then(([listaProductos, listaCompanias]) => {
      if (!vigente) return;
      const nombresProductos = listaProductos.map((item) => item.nombre);
      const nombresCompanias = listaCompanias.map((item) => item.nombre);
      setProductos(nombresProductos);
      setCompanias(nombresCompanias);
      // Lo que no existe en esta línea no se puede cotizar en ella.
      setForm(
        (actual) =>
          actual && {
            ...actual,
            producto: nombresProductos.includes(actual.producto) ? actual.producto : "",
            companias: actual.companias.filter((item) => nombresCompanias.includes(item)),
          },
      );
    });
    return () => {
      vigente = false;
    };
  }, [linea]);

  const cambiar = (cambios: Partial<ConversionInput>) =>
    setForm((actual) => actual && { ...actual, ...cambios });

  const alternarCompania = (nombre: string, incluida: boolean) =>
    setForm(
      (actual) =>
        actual && {
          ...actual,
          companias: incluida
            ? [...actual.companias, nombre]
            : actual.companias.filter((item) => item !== nombre),
        },
    );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!prospecto || !form || guardando) return;
    if (form.companias.length === 0) {
      setError("Elige al menos una compañía para cotizar.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      onConverted(await ProspectosService.convertir(prospecto.id, form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir la gestión");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Drawer
      isOpen={Boolean(prospecto && form)}
      onClose={onClose}
      title="Convertir a gestión"
      subtitle={prospecto?.nombre}
      dismissible={false}
    >
      {prospecto && form && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection title="Gestión">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label="Línea"
                value={form.linea}
                onChange={(event) =>
                  setForm({
                    ...formDeLinea(prospecto, event.target.value as ProspectoLinea),
                    producto: form.producto,
                    companias: form.companias,
                    moneda: form.moneda,
                    sumaAsegurada: form.sumaAsegurada,
                    fechaCotizacion: form.fechaCotizacion,
                  })
                }
                options={lineas.map(({ value, label }) => ({ value, label }))}
                disabled={lineas.length === 1}
                required
              />
              <SelectField
                label="Tipo"
                value={form.tipo}
                onChange={(event) => cambiar({ tipo: event.target.value })}
                options={opciones(lineaInfo(form.linea).tipos)}
                required
              />
              <SelectField
                label="Producto"
                value={form.producto}
                onChange={(event) => cambiar({ producto: event.target.value })}
                options={opciones(productos)}
                className="sm:col-span-2"
                required
              />
              <SelectField
                label="Moneda"
                value={form.moneda}
                onChange={(event) => cambiar({ moneda: event.target.value as CurrencyCode })}
                options={[...MONEDA_OPTIONS]}
                required
              />
              <InputField
                label="Suma asegurada"
                type="number"
                min={0}
                step="0.01"
                value={form.sumaAsegurada ?? ""}
                onChange={(event) =>
                  cambiar({ sumaAsegurada: event.target.value ? Number(event.target.value) : null })
                }
              />
              <InputField
                label={DATE_LABELS.ingreso}
                type="date"
                min={toDateKey(prospecto.fechaIngreso)}
                max={todayKey()}
                value={form.fechaCotizacion}
                onChange={(event) => cambiar({ fechaCotizacion: event.target.value })}
                required
              />
            </div>
          </FormSection>

          <FormSection title="Compañías a cotizar">
            {companias.length === 0 ? (
              <FieldHint>No hay compañías en el catálogo de esta línea.</FieldHint>
            ) : (
              <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {companias.map((nombre) => (
                  <CheckboxField
                    key={nombre}
                    label={nombre}
                    checked={form.companias.includes(nombre)}
                    onChange={(event) => alternarCompania(nombre, event.target.checked)}
                  />
                ))}
              </div>
            )}
            <FieldHint>
              Se registra una cotización solicitada por cada compañía. La prima se agrega cuando
              responda.
            </FieldHint>
          </FormSection>

          {error && <Notice tone="error">{error}</Notice>}

          <FormActions onCancel={onClose} submitLabel="Abrir gestión" isSubmitting={guardando} />
        </form>
      )}
    </Drawer>
  );
};
