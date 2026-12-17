import { useEffect, useState } from "react";
import { Drawer } from "../forms/Drawer";
import { BitacoraService } from "../../services/bitacora.service";
import { useNotificationStore } from "../../stores/notifications.store";
import type { EntradaBitacora, Venta } from "../../types/models";
import { GestionResumen, HistorialPanel, type NuevaActividad } from "./HistorialPanel";

interface Props {
  sale: Venta | null;
  isOpen: boolean;
  onClose: () => void;
  /** Solo consulta: sin alta de actividades. */
  readOnly?: boolean;
}

type FiltroTipo = "all" | "prospecto" | "venta" | "cotizacion" | "actividad";

const FILTROS: { value: FiltroTipo; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "prospecto", label: "Prospectos" },
  { value: "venta", label: "Ventas" },
  { value: "cotizacion", label: "Cotizaciones" },
  { value: "actividad", label: "Actividades" },
];

export const SaleDetailDrawer = ({ sale, isOpen, onClose, readOnly = false }: Props) => {
  const [entradas, setEntradas] = useState<EntradaBitacora[]>([]);
  const [filtro, setFiltro] = useState<FiltroTipo>("all");
  const [loading, setLoading] = useState(false);

  const { notifications, markAsRead } = useNotificationStore();

  const cargarBitacora = async () => {
    if (!sale) return;
    setLoading(true);
    try {
      const data = await BitacoraService.getAll(sale.id);
      setEntradas(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !sale) return;
    void cargarBitacora();
  }, [isOpen, sale?.id]);

  // Auto-marcar notificaciones de esta venta como leídas
  useEffect(() => {
    if (!isOpen || !sale) return;
    const pendientes = notifications.filter(
      (n) => !n.read && n.linkTo === `/ventas?sale=${sale.id}`,
    );
    pendientes.forEach((n) => void markAsRead(n.id));
  }, [isOpen, sale?.id]);

  if (!sale) return null;

  const handleCrear = async (actividad: NuevaActividad) => {
    await BitacoraService.create(sale.id, actividad);
    await cargarBitacora();
  };

  const handleFinalizar = async (entradaId: string) => {
    const updated = await BitacoraService.finalizar(sale.id, entradaId);
    setEntradas((prev) => prev.map((e) => (e.id === entradaId ? updated : e)));
  };

  const entradasFiltradas =
    filtro === "all"
      ? entradas
      : filtro === "actividad" || filtro === "cotizacion"
        ? entradas.filter((e) => e.tipo === filtro)
        : entradas.filter(
            (e) => e.tipo === "estado" && e.datosExtra?.tipoEstado === filtro,
          );

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={sale.asegurado} subtitle={sale.no || "Sin número de póliza"} width="lg">
      <GestionResumen gestion={{ ...sale, prima: sale.primaNetaAnual }} />
      <HistorialPanel
        entradas={entradasFiltradas}
        loading={loading}
        filtros={FILTROS}
        filtro={filtro}
        onFiltroChange={setFiltro}
        readOnly={readOnly}
        onCrear={handleCrear}
        onFinalizar={handleFinalizar}
      />
    </Drawer>
  );
};
