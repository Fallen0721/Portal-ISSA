import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/ui/PageHeader";
import { SubNav } from "../components/ui/SubNav";
import { VehicleComparisonModule } from "../components/vehiculos/VehicleComparisonModule";
import { VehicleHistorySection } from "../components/vehiculos/VehicleHistorySection";
import { VehicleRatesSection } from "../components/vehiculos/VehicleRatesSection";
import { useToast } from "../hooks/useToast";
import { VehiculosService } from "../services/vehiculos.service";
import {
  VehicleQuoteHistory,
  VehicleRate,
} from "../components/vehiculos/types";

const sections = [
  { key: "cotizador", label: "Cotizador" },
  { key: "tasas", label: "Tasas" },
  { key: "historial", label: "Historial" },
] as const;

type SectionKey = (typeof sections)[number]["key"];

const navItems = sections.map((item) => ({
  to: `/cuadro-vehiculos/${item.key}`,
  label: item.label,
}));

export const VehicleComparisonPage = () => {
  const { section } = useParams<{ section: SectionKey }>();
  const activeSection = sections.find((item) => item.key === section);
  const { toast } = useToast();
  const [rates, setRates] = useState<VehicleRate[]>([]);
  const [history, setHistory] = useState<VehicleQuoteHistory[]>([]);
  const [loadingRates, setLoadingRates] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    void loadRates();
    void loadHistory();
  }, []);

  const loadRates = async () => {
    setLoadingRates(true);

    try {
      setRates(await VehiculosService.getRates());
    } catch (error) {
      setRates([]);
      toast(
        error instanceof Error
          ? error.message
          : "No se pudieron cargar las tasas",
        "error",
      );
    } finally {
      setLoadingRates(false);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);

    try {
      setHistory(await VehiculosService.getHistory());
    } catch (error) {
      setHistory([]);
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo cargar el historial de cotizaciones",
        "error",
      );
    } finally {
      setLoadingHistory(false);
    }
  };

  if (!activeSection) {
    return <Navigate to="/cuadro-vehiculos/cotizador" replace />;
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Cotizador de Vehículo" />
      <SubNav items={navItems} ariaLabel="Secciones del cotizador de vehículo" />

      <section className="min-w-0">
        {activeSection.key === "cotizador" ? (
          <VehicleComparisonModule
            rates={rates}
            ratesLoading={loadingRates}
            onHistoryChanged={loadHistory}
          />
        ) : activeSection.key === "tasas" ? (
          <VehicleRatesSection
            rates={rates}
            loading={loadingRates}
            onRatesChanged={loadRates}
          />
        ) : (
          <VehicleHistorySection history={history} loading={loadingHistory} />
        )}
      </section>
    </div>
  );
};
