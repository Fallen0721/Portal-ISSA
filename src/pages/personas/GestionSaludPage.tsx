import { GestionModule } from "../../components/gestion/GestionModule";
import { VentasSaludService } from "../../services/ventasSalud.service";
import { VentasSaludBitacoraService } from "../../services/bitacoraGestion.service";

export const GestionSaludPage = () => (
  <GestionModule
    module="ventas_salud"
    title="Gestión Salud (Gastos Médicos)"
    formLabel="Salud"
    statusArea="personas"
    productArea="salud"
    service={VentasSaludService}
    storageKey="psalud"
    bitacoraService={VentasSaludBitacoraService}
  />
);
