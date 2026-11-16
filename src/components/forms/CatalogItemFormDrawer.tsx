import { useEffect, useState } from "react";
import { Drawer } from "./Drawer";
import { InputField, SelectField } from "./FormFields";
import { CatalogItem } from "../../types/models";

interface AreaOption {
  value: string;
  label: string;
}

interface CatalogItemExtra {
  areas?: string[];
  compania?: string | null;
}

interface CatalogItemFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (nombre: string, extra?: CatalogItemExtra) => Promise<void> | void;
  initialData?: CatalogItem;
  entityLabel: string;
  areaOptions?: AreaOption[];
  /**
   * Si es false (ej. Compañías), el área es opcional: no se preselecciona ni
   * se bloquea el guardado sin ella — sin área significa "global/todas las
   * líneas". Default true (ej. Productos, donde siempre debe pertenecer a
   * al menos un área).
   */
  areaRequired?: boolean;
  /** Solo Productos (Plan): permite amarrar el plan a una compañía específica; vacío = genérico. */
  companiaOptions?: AreaOption[];
}

export const CatalogItemFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  entityLabel,
  areaOptions,
  areaRequired = true,
  companiaOptions,
}: CatalogItemFormDrawerProps) => {
  const [nombre, setNombre] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [compania, setCompania] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNombre(initialData?.nombre ?? "");
    // Si hay datos iniciales, usar sus áreas; de lo contrario, si el área es
    // obligatoria, preseleccionar la primera opción para evitar guardar sin
    // ninguna (si es opcional, se deja vacío = global).
    setAreas(
      initialData?.areas && initialData.areas.length > 0
        ? initialData.areas
        : areaRequired && areaOptions?.[0]
          ? [areaOptions[0].value]
          : [],
    );
    setCompania(initialData?.compania ?? "");
  }, [isOpen, initialData, areaOptions, areaRequired]);

  const toggleArea = (value: string) => {
    setAreas((prev) =>
      prev.includes(value) ? prev.filter((a) => a !== value) : [...prev, value],
    );
  };

  const blockedByMissingArea = areaRequired && !!areaOptions && areas.length === 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nombre.trim() || isSubmitting || blockedByMissingArea) return;
    setIsSubmitting(true);
    try {
      const extra: CatalogItemExtra = {};
      if (areaOptions) extra.areas = areas;
      if (companiaOptions) extra.compania = compania || null;
      await onSubmit(nombre.trim(), Object.keys(extra).length ? extra : undefined);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = initialData ? `Editar ${entityLabel}` : `Nuevo ${entityLabel}`;

  return (
    <Drawer dismissible={false} isOpen={isOpen} onClose={onClose} title={title} width="md">
      <form onSubmit={handleSubmit} className="space-y-5">
        <InputField
          label="Nombre"
          value={nombre}
          maxLength={190}
          onChange={(e) => setNombre(e.target.value)}
          required
        />

        {areaOptions && (
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Área(s)
              <span className="ml-1 text-xs font-normal text-slate-400">
                {areaRequired ? "(selecciona una o más)" : "(opcional — vacío = todas las líneas)"}
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {areaOptions.map((opt) => {
                const checked = areas.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleArea(opt.value)}
                    className={`rounded-full border px-3 py-1 text-sm font-medium transition-all ${
                      checked
                        ? "border-primary bg-primary text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:border-primary/50 hover:bg-primary/5"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {blockedByMissingArea && (
              <p className="mt-1.5 text-xs text-rose-500">
                Selecciona al menos un área.
              </p>
            )}
          </div>
        )}

        {/* Solo tiene sentido amarrar el Plan a una compañía en las áreas FIA. */}
        {companiaOptions && areas.some((a) => a.startsWith("fia_")) && (
          <>
            <SelectField
              label="Compañía"
              value={compania}
              onChange={(e) => setCompania(e.target.value)}
              options={companiaOptions}
            />
            <p className="-mt-3 text-xs text-slate-400">
              Déjalo vacío para que el plan aparezca sin importar la compañía elegida.
            </p>
          </>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting || blockedByMissingArea}
            className="rounded-lg bg-primary px-4 py-2 text-white shadow-lg shadow-primary/30 hover:bg-primary-dark disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Guardando..." : (initialData ? "Actualizar" : "Guardar")}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
