import { useEffect, useState } from "react";
import { Drawer, FormActions } from "./Drawer";
import { FieldHint, InputField, SelectField } from "./FormFields";
import { Notice } from "../ui/Notice";
import { AppUser, META_TIPO_LABELS, MetaMensualInput, MetaTipo } from "../../types/models";
import { monthLabel } from "../../utils/months";

interface MetaFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Devuelve false si el guardado falló: el panel queda abierto. */
  onSubmit: (input: MetaMensualInput) => Promise<boolean> | boolean;
  title: string;
  /** "Vendedor" o "Ejecutivo". */
  personaLabel: string;
  tipoLabel: string;
  vendedor?: AppUser;
  /** Tipos que aún no tiene asignados para este mes. */
  tiposDisponibles: MetaTipo[];
  monedaDe: (tipo: MetaTipo) => "L" | "$";
  mes: number;
  año: number;
}

const parseOptional = (value: string) => (value.trim() === "" ? null : Number.parseFloat(value));

export const MetaFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  title,
  personaLabel,
  tipoLabel,
  vendedor,
  tiposDisponibles,
  monedaDe,
  mes,
  año,
}: MetaFormDrawerProps) => {
  const [tipo, setTipo] = useState<MetaTipo | "">("");
  const [manualPercentage, setManualPercentage] = useState("");
  const [manualValue, setManualValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Solo al abrir: si se repitiera en cada render borraría lo que se escribe.
  useEffect(() => {
    if (!isOpen) return;
    setTipo(tiposDisponibles[0] ?? "");
    setManualPercentage("");
    setManualValue("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, vendedor?.id]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!vendedor || !tipo || isSubmitting) return;
    setIsSubmitting(true);
    const saved = await onSubmit({
      vendedorId: vendedor.id,
      mes,
      año,
      tipo,
      manualPercentage: parseOptional(manualPercentage),
      manualValue: parseOptional(manualValue),
    });
    setIsSubmitting(false);
    if (saved) onClose();
  };

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={`${personaLabel}: ${vendedor?.name ?? "—"} · ${monthLabel(mes)} ${año}`}
      width="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {tiposDisponibles.length === 0 ? (
          <Notice tone="warning">Ya tiene todas las metas asignadas para este periodo.</Notice>
        ) : (
          <SelectField
            label={tipoLabel}
            value={tipo}
            onChange={(event) => setTipo(event.target.value as MetaTipo)}
            options={tiposDisponibles.map((t) => ({ value: t, label: META_TIPO_LABELS[t] }))}
            required
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label="Porcentaje manual (%)"
            type="number"
            min="0"
            step="0.01"
            value={manualPercentage}
            onChange={(event) => setManualPercentage(event.target.value)}
            placeholder="Ej. 100"
          />
          <InputField
            label={`Valor manual (${tipo ? monedaDe(tipo) : "L"})`}
            type="number"
            min="0"
            step="0.01"
            value={manualValue}
            onChange={(event) => setManualValue(event.target.value)}
            placeholder="Ej. 15000"
          />
        </div>
        <FieldHint>Si dejas estos campos vacíos, la meta usa el cálculo automático.</FieldHint>

        <FormActions
          onCancel={onClose}
          submitLabel="Asignar meta"
          isSubmitting={isSubmitting}
          disabled={!tipo}
        />
      </form>
    </Drawer>
  );
};
