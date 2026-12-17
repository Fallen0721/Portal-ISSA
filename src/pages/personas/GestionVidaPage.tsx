import { GestionModule } from "../../components/gestion/GestionModule";
import { VentasVidaService } from "../../services/ventasVida.service";
import { VentasVidaBitacoraService } from "../../services/bitacoraGestion.service";

export const GestionVidaPage = () => (
  <GestionModule
    module="ventas_vida"
    title="Gestión Vida"
    formLabel="Vida"
    statusArea="personas"
    productArea="vida"
    service={VentasVidaService}
    storageKey="pvida"
    bitacoraService={VentasVidaBitacoraService}
  />
);
