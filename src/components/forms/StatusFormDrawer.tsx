import { useEffect, useState } from "react";
import { Drawer, FormActions, FormSection } from "./Drawer";
import { CheckboxField, InputField, SelectField } from "./FormFields";
import {
  StatusArea,
  StatusGestion,
  StatusGestionInput,
  StatusGestionTipo,
  ResultadoComercial,
} from "../../types/models";

interface StatusFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: StatusGestionInput) => Promise<void> | void;
  initialData?: StatusGestion;
  /** Área activa en la sección. Determina los campos disponibles. */
  area: StatusArea;
  /** Etapas ya existentes en el área, para sugerirlas. */
  etapaSuggestions?: string[];
}

export const StatusFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  area,
  etapaSuggestions = [],
}: StatusFormDrawerProps) => {
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<StatusGestionTipo>("prospecto");
  const [etapa, setEtapa] = useState("");
  const [esCierre, setEsCierre] = useState(false);
  const [resultado, setResultado] = useState<ResultadoComercial>("pendiente");
  const [marcaCotizacion, setMarcaCotizacion] = useState(false);
  const [marcaIngresoCompania, setMarcaIngresoCompania] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNombre(initialData?.nombre ?? "");
    setTipo((initialData?.tipo as StatusGestionTipo) ?? "prospecto");
    setEtapa(initialData?.etapa ?? "");
    setEsCierre(initialData?.esCierre ?? false);
    setResultado(initialData?.resultado ?? "pendiente");
    setMarcaCotizacion(initialData?.marcaCotizacion ?? false);
    setMarcaIngresoCompania(initialData?.marcaIngresoCompania ?? false);
  }, [isOpen, initialData]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nombre.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmit({
        area,
        nombre: nombre.trim(),
        tipo: area === "comercial" ? tipo : "gestion",
        etapa: etapa.trim() || null,
        resultado,
        marcaCotizacion,
        marcaIngresoCompania,
        esCierre,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = initialData ? "Editar status" : "Nuevo status";

  return (
    <Drawer dismissible={false} isOpen={isOpen} onClose={onClose} title={title} width="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <InputField
            label="Etapa"
            placeholder="Ej: ETAPA COTIZACIÓN"
            value={etapa}
            maxLength={120}
            onChange={(event) => setEtapa(event.target.value)}
            list="etapa-suggestions"
            required
          />
          <datalist id="etapa-suggestions">
            {etapaSuggestions.map((e) => <option key={e} value={e} />)}
          </datalist>
        </div>

        <InputField
          label="Nombre del status"
          value={nombre}
          maxLength={80}
          onChange={(event) => setNombre(event.target.value)}
          required
        />

        <SelectField
          label="Resultado comercial"
          value={resultado}
          onChange={(event) => setResultado(event.target.value as ResultadoComercial)}
          options={[
            { value: "pendiente", label: "Pendiente" },
            { value: "ganada", label: "Ganada" },
            { value: "perdida", label: "Perdida" },
            { value: "cancelada", label: "Cancelada" },
          ]}
        />

        <FormSection title="Al llegar a este status">
          <CheckboxField
            label="Registrar la fecha de cotización"
            checked={marcaCotizacion}
            onChange={(event) => setMarcaCotizacion(event.target.checked)}
          />
          <CheckboxField
            label="Registrar la fecha de ingreso a compañía"
            checked={marcaIngresoCompania}
            onChange={(event) => setMarcaIngresoCompania(event.target.checked)}
          />
          <CheckboxField
            label="Cerrar la gestión"
            hint="Llena la fecha de cierre automáticamente."
            checked={esCierre}
            onChange={(event) => setEsCierre(event.target.checked)}
          />
        </FormSection>

        <FormActions
          onCancel={onClose}
          submitLabel={initialData ? "Guardar cambios" : "Crear status"}
          isSubmitting={isSubmitting}
        />
      </form>
    </Drawer>
  );
};
