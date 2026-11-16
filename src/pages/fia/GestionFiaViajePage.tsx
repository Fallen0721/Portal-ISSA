import { GestionModule } from "../../components/gestion/GestionModule";
import { VentasFiaViajeService } from "../../services/ventasFiaViaje.service";
import { VentasFiaViajeBitacoraService } from "../../services/bitacoraGestion.service";

export const GestionFiaViajePage = () => (
  <GestionModule
    title="Gestión FIA Viaje"
    formLabel="FIA Viaje"
    statusArea="fia_viaje"
    productArea="fia_viaje"
    service={VentasFiaViajeService}
    storageKey="fiaviaje"
    bitacoraService={VentasFiaViajeBitacoraService}
    lineaFia="viaje"
  />
);
