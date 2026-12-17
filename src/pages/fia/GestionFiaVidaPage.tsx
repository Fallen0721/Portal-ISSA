import { GestionModule } from "../../components/gestion/GestionModule";
import { VentasFiaVidaService } from "../../services/ventasFiaVida.service";
import { VentasFiaVidaBitacoraService } from "../../services/bitacoraGestion.service";

export const GestionFiaVidaPage = () => (
  <GestionModule
    module="ventas_fia_vida"
    title="Gestión FIA Vida"
    formLabel="FIA Vida"
    statusArea="fia"
    productArea="fia_vida"
    service={VentasFiaVidaService}
    storageKey="fiavida"
    bitacoraService={VentasFiaVidaBitacoraService}
    lineaFia="vida"
  />
);
