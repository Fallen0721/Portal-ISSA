import { useEffect, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import {
  AppUser,
  FIA_META_TIPOS,
  Gestion,
  MetaMensual,
  MetaMensualInput,
  MetaTipo,
} from "../types/models";
import {
  MetasFiaService,
  ProduccionFia,
  calcProduccionFia,
  getFiaTier,
  prodForTipoFia,
  tiersForTipo,
} from "../services/metasFia.service";
import { VentasFiaSaludService } from "../services/ventasFiaSalud.service";
import { VentasFiaVidaService } from "../services/ventasFiaVida.service";
import { VentasFiaViajeService } from "../services/ventasFiaViaje.service";
import { UsersService } from "../services/auth.service";
import { MetasBoard, type MetaResultado } from "../components/metas/MetasBoard";
import { useToast } from "../hooks/useToast";
import { isSeller } from "../utils/permissions";

const emptyProduccion = (): ProduccionFia => ({
  vida: { directa: 0, alianzas: 0 },
  salud: { directa: 0, alianzas: 0 },
  viaje: { directa: 0, alianzas: 0 },
});

const monedaDe = () => "$" as const;

export const MetasFiaSection = () => {
  const { toast } = useToast();
  const now = new Date();

  const [mes, setMes] = useState(now.getMonth() + 1);
  const [año, setAño] = useState(now.getFullYear());
  const [vendedores, setVendedores] = useState<AppUser[]>([]);
  const [metas, setMetas] = useState<MetaMensual[]>([]);
  const [loading, setLoading] = useState(true);
  const [produccionMap, setProduccionMap] = useState<Record<string, ProduccionFia>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [allUsers, allMetas, salud, vida, viaje] = await Promise.all([
        UsersService.getAll(),
        MetasFiaService.getAll(),
        VentasFiaSaludService.getAll().catch(() => [] as Gestion[]),
        VentasFiaVidaService.getAll().catch(() => [] as Gestion[]),
        VentasFiaViajeService.getAll().catch(() => [] as Gestion[]),
      ]);

      const ejecutivos = allUsers.filter(
        (u) =>
          isSeller(u, ["ventas_fia_salud", "ventas_fia_vida", "ventas_fia_viaje"]) && u.isActive,
      );
      setVendedores(ejecutivos);
      setMetas(allMetas);

      const refDate = new Date(año, mes - 1, 1);
      const inMonth = (list: Gestion[]) =>
        list.filter((g) => {
          const d = parseISO(g.fechaIngreso);
          return isSameMonth(d, refDate) && isSameYear(d, refDate);
        });
      const gestionesMes = {
        salud: inMonth(salud),
        vida: inMonth(vida),
        viaje: inMonth(viaje),
      };

      const map: Record<string, ProduccionFia> = {};
      for (const v of ejecutivos) {
        map[v.id] = calcProduccionFia(v.id, gestionesMes);
      }
      setProduccionMap(map);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al cargar datos", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes, año]);

  const handleAssign = async (input: MetaMensualInput) => {
    try {
      await MetasFiaService.assign(input);
      await loadData();
      toast("Meta asignada", "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo asignar la meta", "error");
      return false;
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await MetasFiaService.remove(id);
      await loadData();
      toast("Meta removida", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al remover", "error");
    }
  };

  const resultadoDe = (tipo: MetaTipo, vendedorId: string): MetaResultado => {
    const produccion = prodForTipoFia(produccionMap[vendedorId] ?? emptyProduccion(), tipo);
    const tier = getFiaTier(produccion, tiersForTipo(tipo));
    return {
      escala: tier ? `${tier.pct}%` : "< 80%",
      produccion,
      bono: tier ? tier.bonificacion : null,
    };
  };

  return (
    <MetasBoard
      title="Metas FIA"
      description="Asigna metas por sublínea y canal a cada ejecutivo comercial."
      personaLabel="Ejecutivo"
      tipoLabel="Sublínea y canal"
      formTitle="Asignar meta FIA"
      emptyMessage="No hay ejecutivos comerciales FIA activos"
      tipos={FIA_META_TIPOS}
      monedaDe={monedaDe}
      resultadoDe={resultadoDe}
      vendedores={vendedores}
      metas={metas}
      loading={loading}
      mes={mes}
      año={año}
      onMesChange={setMes}
      onAñoChange={setAño}
      onAssign={handleAssign}
      onRemove={handleRemove}
    />
  );
};

export const MetasFiaPage = MetasFiaSection;
