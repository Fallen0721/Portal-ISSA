import { useEffect, useMemo, useState } from "react";
import { Drawer } from "../forms/Drawer";
import { cn } from "../ui/cn";
import { fieldStyles } from "../ui/styles";
import type { BitacoraGestionService } from "../../services/bitacoraGestion.service";
import type { EntradaBitacoraGestion, Gestion } from "../../types/models";
import { GestionResumen, HistorialPanel, type NuevaActividad } from "./HistorialPanel";

interface Props {
  gestion: Gestion | null;
  isOpen: boolean;
  onClose: () => void;
  service: BitacoraGestionService;
  /** La línea trabaja con prima básica (Vida). */
  isVida?: boolean;
  esFia?: boolean;
  /** Solo consulta: sin alta de actividades. */
  readOnly?: boolean;
}

type FiltroTipo = "all" | "estado" | "cotizacion" | "actividad";

const FILTROS: { value: FiltroTipo; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "estado", label: "Cambios de status" },
  { value: "actividad", label: "Actividades" },
];
// Solo ISSA deja los movimientos de cotizaciones en el historial.
const FILTROS_ISSA: typeof FILTROS = [
  ...FILTROS.slice(0, 2),
  { value: "cotizacion", label: "Cotizaciones" },
  ...FILTROS.slice(2),
];

export const GestionDetailDrawer = ({ gestion, isOpen, onClose, service, isVida = false, esFia = false, readOnly = false }: Props) => {
  const [entradas, setEntradas] = useState<EntradaBitacoraGestion[]>([]);
  const [filtro, setFiltro] = useState<FiltroTipo>("all");
  const [vendedorFiltro, setVendedorFiltro] = useState("all");
  const [loading, setLoading] = useState(false);

  const cargarBitacora = async () => {
    if (!gestion) return;
    setLoading(true);
    try {
      const data = await service.getAll(gestion.id);
      setEntradas(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !gestion) return;
    setFiltro("all");
    setVendedorFiltro("all");
    void cargarBitacora();
  }, [isOpen, gestion?.id]);

  const vendedores = useMemo(
    () =>
      Array.from(
        new Set(
          entradas
            .map((e) => e.nombreUsuario)
            .filter((nombre): nombre is string => Boolean(nombre)),
        ),
      ).sort(),
    [entradas],
  );

  if (!gestion) return null;

  const handleCrear = async (actividad: NuevaActividad) => {
    await service.create(gestion.id, actividad);
    await cargarBitacora();
  };

  const handleFinalizar = async (entradaId: string) => {
    const updated = await service.finalizar(gestion.id, entradaId);
    setEntradas((prev) => prev.map((e) => (e.id === entradaId ? updated : e)));
  };

  const entradasFiltradas = entradas
    .filter((e) => filtro === "all" || e.tipo === filtro)
    .filter((e) => vendedorFiltro === "all" || e.nombreUsuario === vendedorFiltro);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={gestion.asegurado}
      subtitle={gestion.no || "Sin número de póliza"}
      width="lg"
    >
      <GestionResumen
        gestion={{
          ...gestion,
          labelIngreso: esFia ? "Fecha de registro" : undefined,
          prima: isVida ? (gestion.primaBasica ?? 0) : (gestion.primaNeta ?? gestion.primaPlaneada),
        }}
      />
      <HistorialPanel
        entradas={entradasFiltradas}
        loading={loading}
        filtros={esFia ? FILTROS : FILTROS_ISSA}
        filtro={filtro}
        onFiltroChange={setFiltro}
        readOnly={readOnly}
        onCrear={handleCrear}
        onFinalizar={handleFinalizar}
        extraFilter={
          vendedores.length > 0 ? (
            <select
              aria-label="Filtrar por vendedor"
              value={vendedorFiltro}
              onChange={(e) => setVendedorFiltro(e.target.value)}
              className={cn(fieldStyles.select, "w-auto max-w-[13rem] text-[13px]")}
            >
              <option value="all">Todos los vendedores</option>
              {vendedores.map((nombre) => (
                <option key={nombre} value={nombre}>
                  {nombre}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />
    </Drawer>
  );
};
