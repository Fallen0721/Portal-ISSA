import { Download } from "lucide-react";
import { EmptyNotice } from "../ui/EmptyNotice";
import { Section } from "../ui/Section";
import { cn } from "../ui/cn";
import { buttonStyles, surface, tableStyles } from "../ui/styles";
import { formatDate } from "../../utils/dates";
import { formatCurrency, formatNumber } from "../../utils/format";
import {
  COLLECTIVE_COVERAGES,
  INDIVIDUAL_BASE_COVERAGES,
  INDIVIDUAL_SPECIAL_COVERAGES,
  VEHICLE_COMPANY_LABELS,
  VEHICLE_ORIGIN_LABELS,
  VEHICLE_TYPE_LABELS,
} from "./constants";
import { generateVehicleComparisonPdf } from "./pdf";
import { VehicleCompanyId, VehicleQuoteHistory } from "./types";

interface VehicleHistorySectionProps {
  history: VehicleQuoteHistory[];
  loading: boolean;
}

const getModeLabel = (mode: VehicleQuoteHistory["mode"]) =>
  mode === "individual" ? "Individual" : "Colectivo";

export const VehicleHistorySection = ({
  history,
  loading,
}: VehicleHistorySectionProps) => {
  const handleDownloadPdf = (item: VehicleQuoteHistory) => {
    const coverageCompanies = (
      Object.keys(VEHICLE_COMPANY_LABELS) as VehicleCompanyId[]
    ).filter((companyId) =>
      item.quotes.some((quote) => quote.id === companyId),
    );

    generateVehicleComparisonPdf({
      mode: item.mode,
      customerName: item.customerName,
      vehicles: item.vehicles,
      quotes: item.quotes,
      totalInsuredValue: item.totalInsuredValue,
      baseCoverages:
        item.mode === "individual"
          ? INDIVIDUAL_BASE_COVERAGES
          : COLLECTIVE_COVERAGES,
      specialCoverages:
        item.mode === "individual" ? INDIVIDUAL_SPECIAL_COVERAGES : undefined,
      coverageCompanies,
      generatedByName: item.createdByName,
      generatedByEmail: item.createdByEmail,
      generatedAt: item.createdAt,
    });
  };

  if (loading) {
    return (
      <div className={`${surface} h-44 animate-pulse bg-slate-100`} aria-busy="true" aria-label="Cargando historial" />
    );
  }

  if (history.length === 0) {
    return (
      <div className={surface}>
        <EmptyNotice
          title="Aún no hay cotizaciones guardadas"
          description="Genera un cuadro comparativo o descarga un PDF para que quede registrado aquí."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {history.map((item) => (
        <Section
          key={item.id}
          title={item.customerName}
          description={`${getModeLabel(item.mode)} · ${formatDate(item.createdAt, "dd/MM/yyyy HH:mm")} · ${item.createdByName} (${item.createdByEmail})`}
          bodyClassName="overflow-x-auto"
          actions={
            <button type="button" onClick={() => handleDownloadPdf(item)} className={buttonStyles.secondary}>
              <Download size={15} />
              Descargar PDF
            </button>
          }
        >
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th className={tableStyles.th}>Vehículo</th>
                <th className={tableStyles.th}>Tipo</th>
                <th className={tableStyles.th}>Origen</th>
                <th className={tableStyles.th}>Año</th>
                <th className={cn(tableStyles.th, "text-right")}>Valor asegurado</th>
              </tr>
            </thead>
            <tbody className="[&>tr:last-child>td]:border-b-0">
              {item.vehicles.map((vehicle, index) => (
                <tr key={`${item.id}-${vehicle.id}-${index}`} className={tableStyles.row}>
                  <td className={cn(tableStyles.td, "text-slate-900")}>
                    {vehicle.brand || "Marca"} {vehicle.model || "Modelo"}
                  </td>
                  <td className={tableStyles.td}>
                    {vehicle.type ? VEHICLE_TYPE_LABELS[vehicle.type] : "Sin tipo"}
                  </td>
                  <td className={tableStyles.td}>
                    {vehicle.origin ? VEHICLE_ORIGIN_LABELS[vehicle.origin] : "No definido"}
                  </td>
                  <td className={cn(tableStyles.td, "tabular-nums")}>{vehicle.year || "—"}</td>
                  <td className={cn(tableStyles.td, tableStyles.num, "whitespace-nowrap")}>
                    {formatCurrency(Number(vehicle.insuredValue || 0), "L")}
                  </td>
                </tr>
              ))}
            </tbody>
            {item.vehicles.length > 1 ? (
              <tfoot>
                <tr>
                  <td className={tableStyles.tfoot} colSpan={4}>
                    Total ({formatNumber(item.vehicles.length)} vehículos)
                  </td>
                  <td className={cn(tableStyles.tfoot, tableStyles.num, "whitespace-nowrap")}>
                    {formatCurrency(item.totalInsuredValue, "L")}
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </Section>
      ))}
    </div>
  );
};
