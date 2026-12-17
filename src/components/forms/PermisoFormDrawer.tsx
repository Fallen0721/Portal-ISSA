import { useEffect, useState } from "react";
import { Drawer, FormActions } from "./Drawer";
import { InputField, SelectField, TextAreaField } from "./FormFields";
import { Notice } from "../ui/Notice";
import {
  PERMISO_STATUS_LABELS,
  PERMISO_TIPO_LABELS,
  PermisoLaboral,
  PermisoMutationInput,
  PermisoTipo,
  PermisoStatus,
} from "../../types/models";
import { calculateDays, toDateKey, todayKey } from "../../utils/dates";
import { useAuth } from "../../hooks/useAuth";
import { can } from "../../utils/permissions";

interface PermisoFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Devuelve false si el guardado falló: el panel queda abierto. */
  onSubmit: (permiso: PermisoMutationInput) => Promise<boolean> | boolean;
  initialData?: PermisoLaboral;
}

export const PermisoFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
}: PermisoFormDrawerProps) => {
  const { user } = useAuth();
  // Quien aprueba también registra solicitudes a nombre de otros.
  const canApprove = user !== null && can(user, "permisos", "total");

  const buildEmptyForm = (): PermisoMutationInput => ({
    empleado: user?.name ?? "",
    departamento: "",
    tipo: PermisoTipo.PERMISO,
    fechaInicio: todayKey(),
    fechaFin: todayKey(),
    dias: 1,
    motivo: "",
    status: PermisoStatus.SOLICITADO,
    observaciones: "",
    ownerUserId: user?.id,
  });

  const [formData, setFormData] = useState<PermisoMutationInput>(buildEmptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setFormError("");
    if (initialData) {
      setFormData({
        empleado: initialData.empleado,
        departamento: initialData.departamento || "",
        tipo: initialData.tipo,
        fechaInicio: toDateKey(initialData.fechaInicio),
        fechaFin: toDateKey(initialData.fechaFin),
        dias: initialData.dias,
        motivo: initialData.motivo,
        status: initialData.status,
        observaciones: initialData.observaciones || "",
        ownerUserId: initialData.ownerUserId ?? user?.id,
      });
      return;
    }

    setFormData(buildEmptyForm());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, isOpen]);

  useEffect(() => {
    if (!formData.fechaInicio || !formData.fechaFin) return;

    const days = calculateDays(formData.fechaInicio, formData.fechaFin);
    if (days === formData.dias) return;

    setFormData((current) => ({
      ...current,
      dias: days > 0 ? days : 0,
    }));
  }, [formData.fechaInicio, formData.fechaFin, formData.dias]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (formData.fechaFin < formData.fechaInicio) {
      setFormError("La fecha \"Hasta\" no puede ser anterior a la fecha \"Desde\".");
      return;
    }
    setFormError("");
    setIsSubmitting(true);
    const saved = await onSubmit(formData);
    setIsSubmitting(false);
    if (saved) onClose();
  };

  const handleChange = <K extends keyof PermisoMutationInput>(
    field: K,
    value: PermisoMutationInput[K],
  ) => {
    setFormData((current) => ({ ...current, [field]: value }));
  };

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Editar solicitud" : "Nueva solicitud"}
      width="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          label="Empleado"
          value={formData.empleado}
          onChange={(event) => handleChange("empleado", event.target.value)}
          disabled={!canApprove}
          maxLength={190}
          required
        />

        <InputField
          label="Departamento"
          value={formData.departamento || ""}
          onChange={(event) =>
            handleChange("departamento", event.target.value)
          }
          maxLength={190}
        />

        <SelectField
          label="Tipo de solicitud"
          value={formData.tipo}
          onChange={(event) =>
            handleChange("tipo", event.target.value as PermisoTipo)
          }
          options={Object.values(PermisoTipo).map((tipo) => ({
            value: tipo,
            label: PERMISO_TIPO_LABELS[tipo],
          }))}
        />

        <div className="grid grid-cols-2 gap-4">
          <InputField
            label="Desde"
            type="date"
            value={formData.fechaInicio}
            onChange={(event) =>
              handleChange("fechaInicio", event.target.value)
            }
            required
          />
          <InputField
            label="Hasta"
            type="date"
            value={formData.fechaFin}
            min={formData.fechaInicio}
            onChange={(event) => handleChange("fechaFin", event.target.value)}
            required
          />
        </div>

        <InputField
          label="Días (calculado)"
          type="number"
          value={formData.dias}
          readOnly
          disabled
        />

        <TextAreaField
          label="Motivo"
          rows={3}
          maxLength={5000}
          value={formData.motivo}
          onChange={(event) => handleChange("motivo", event.target.value)}
          required
        />

        {canApprove && (
          <SelectField
            label="Estado"
            value={formData.status}
            onChange={(event) =>
              handleChange("status", event.target.value as PermisoStatus)
            }
            options={Object.values(PermisoStatus).map((status) => ({
              value: status,
              label: PERMISO_STATUS_LABELS[status],
            }))}
          />
        )}

        {formError && <Notice tone="error">{formError}</Notice>}

        <FormActions
          onCancel={onClose}
          submitLabel={initialData ? "Guardar cambios" : "Enviar solicitud"}
          isSubmitting={isSubmitting}
        />
      </form>
    </Drawer>
  );
};
