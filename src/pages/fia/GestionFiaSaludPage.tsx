import { GestionModule } from "../../components/gestion/GestionModule";
import { VentasFiaSaludService } from "../../services/ventasFiaSalud.service";
import { VentasFiaSaludBitacoraService } from "../../services/bitacoraGestion.service";

export const GestionFiaSaludPage = () => (
  <GestionModule
    module="ventas_fia_salud"
    title="Gestión FIA Salud"
    formLabel="FIA Salud"
    statusArea="fia"
    productArea="fia_salud"
    service={VentasFiaSaludService}
    storageKey="fiasalud"
    bitacoraService={VentasFiaSaludBitacoraService}
    lineaFia="salud"
  />
);
