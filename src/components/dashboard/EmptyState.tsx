import { EmptyNotice } from "../ui/EmptyNotice";
import { surface } from "../ui/styles";

interface EmptyStateProps {
  title?: string;
  subtitle?: string;
}

export const EmptyState = ({
  title = "Sin datos disponibles",
  subtitle = "No se encontraron registros para el periodo seleccionado.",
}: EmptyStateProps) => (
  <div className={surface} data-pdf-page-section>
    <EmptyNotice title={title} description={subtitle} />
  </div>
);
