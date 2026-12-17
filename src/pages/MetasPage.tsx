import { useEffect, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import {
  ALL_META_TIPOS,
  AppUser,
  MetaMensual,
  MetaMensualInput,
  MetaTipo,
} from "../types/models";
import {
  MetasService,
  ProduccionPorTipo,
  calcProduccionPorTipo,
  getTierL,
  getTierUsd,
  FUSIONA2_L_TIERS,
  DIRECTA_CRUZADA_L_TIERS,
  prodForTipo,
} from "../services/metas.service";
import { VentasService } from "../services/ventas.service";
import { UsersService } from "../services/auth.service";
import { MetasBoard, type MetaResultado } from "../components/metas/MetasBoard";
import { useToast } from "../hooks/useToast";
import { isSeller } from "../utils/permissions";

const SIN_PRODUCCION: ProduccionPorTipo = { fusiona2L: 0, directaCruzadaL: 0, directaCruzadaUSD: 0 };

const monedaDe = (tipo: MetaTipo) => (tipo === "directa_cruzada_usd" ? "$" : "L");

export const MetasSection = () => {
  const { toast } = useToast();
  const now = new Date();

  const [mes, setMes] = useState(now.getMonth() + 1);
  const [año, setAño] = useState(now.getFullYear());
  const [vendedores, setVendedores] = useState<AppUser[]>([]);
  const [metas, setMetas] = useState<MetaMensual[]>([]);
  const [loading, setLoading] = useState(true);
  const [produccionMap, setProduccionMap] = useState<Record<string, ProduccionPorTipo>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [allUsers, allMetas, allVentas] = await Promise.all([
        UsersService.getAll(),
        MetasService.getAll(),
        VentasService.getAll(),
      ]);

      const comerciales = allUsers.filter((u) => isSeller(u, ["ventas"]) && u.isActive);
      setVendedores(comerciales);
      setMetas(allMetas);

      const refDate = new Date(año, mes - 1, 1);
      const ventasMes = allVentas.filter((v) => {
        const d = parseISO(v.fechaIngreso);
        return isSameMonth(d, refDate) && isSameYear(d, refDate);
      });

      const map: Record<string, ProduccionPorTipo> = {};
      for (const v of comerciales) {
        map[v.id] = calcProduccionPorTipo(ventasMes, v.id);
      }
      setProduccionMap(map);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al cargar datos", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadData(); }, [mes, año]);

  const handleAssign = async (input: MetaMensualInput) => {
    try {
      await MetasService.assign(input);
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
      await MetasService.remove(id);
      await loadData();
      toast("Meta removida", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al remover", "error");
    }
  };

  const resultadoDe = (tipo: MetaTipo, vendedorId: string): MetaResultado => {
    const produccion = prodForTipo(produccionMap[vendedorId] ?? SIN_PRODUCCION, tipo);
    if (tipo === "fusiona2_l") {
      const tier = getTierL(produccion, FUSIONA2_L_TIERS);
      return { escala: tier?.label ?? "< 80%", produccion, bono: tier?.bonificacion || null };
    }
    if (tipo === "directa_cruzada_l") {
      const tier = getTierL(produccion, DIRECTA_CRUZADA_L_TIERS);
      return { escala: tier?.label ?? "< Novato", produccion, bono: tier?.bonificacion || null };
    }
    // En dólares el bono es un porcentaje y ya va en la escala.
    return { escala: getTierUsd(produccion)?.label ?? "< $3,000", produccion, bono: null };
  };

  return (
    <MetasBoard
      title="Metas mensuales"
      description="Asigna metas por canal a cada vendedor."
      personaLabel="Vendedor"
      tipoLabel="Tipo de meta"
      formTitle="Asignar meta"
      emptyMessage="No hay vendedores comerciales activos"
      tipos={ALL_META_TIPOS}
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

export const MetasPage = MetasSection;
