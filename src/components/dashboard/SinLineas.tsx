import { EmptyNotice } from "../ui/EmptyNotice";
import { PageHeader } from "../ui/PageHeader";
import { surface } from "../ui/styles";

/** El rol ve el dashboard, pero ninguna línea de gestión que resumir. */
export const SinLineas = () => (
  <div className="space-y-4">
    <PageHeader title="Dashboard" />
    <div className={surface}>
      <EmptyNotice
        title="Tu rol no tiene líneas para mostrar aquí"
        description="Pide al administrador acceso a una línea de gestión."
      />
    </div>
  </div>
);
