import { Routes, Route, Navigate } from "react-router-dom";
import { Shell } from "../components/layout/Shell";
import { RequireAuth } from "../components/auth/RequireAuth";
import { InicioPage } from "../pages/InicioPage";
import { DashboardPage } from "../pages/DashboardPage";
import { ProspectosPage } from "../pages/ProspectosPage";
import { VentasPage } from "../pages/VentasPage";
import { CotizacionesPage } from "../pages/CotizacionesPage";
import { CotizadorPage } from "../pages/CotizadorPage";
import { LoginPage } from "../pages/LoginPage";
import { RolesPage } from "../pages/RolesPage";
import { UsuariosPage } from "../pages/UsuariosPage";
import { VehicleComparisonPage } from "../pages/VehicleComparisonPage";
import { OpcionesPage } from "../pages/OpcionesPage";
import { PersonasLayout } from "../pages/personas/PersonasLayout";
import { GestionVidaPage } from "../pages/personas/GestionVidaPage";
import { GestionSaludPage } from "../pages/personas/GestionSaludPage";
import { RiesgosGeneralesPage } from "../pages/danos/RiesgosGeneralesPage";
import { FiaLayout } from "../pages/fia/FiaLayout";
import { GestionFiaSaludPage } from "../pages/fia/GestionFiaSaludPage";
import { GestionFiaVidaPage } from "../pages/fia/GestionFiaVidaPage";
import { GestionFiaViajePage } from "../pages/fia/GestionFiaViajePage";
import { OpcionesFiaPage } from "../pages/OpcionesFiaPage";
import { PermisosPage } from "../pages/PermisosPage";
import { canOpenProspectos } from "../utils/permissions";

export const AppRouter = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<Shell />}>
          <Route path="/" element={<InicioPage />} />

          <Route element={<RequireAuth modules={["dashboard"]} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route element={<RequireAuth modules={["permisos"]} />}>
            <Route path="/permisos" element={<PermisosPage />} />
          </Route>

          {/* ── Portal ISSA ── */}
          <Route element={<RequireAuth portal="issa" />}>
            <Route element={<RequireAuth allow={canOpenProspectos} />}>
              <Route path="/prospectos" element={<ProspectosPage />} />
            </Route>

            <Route element={<RequireAuth modules={["ventas_vida", "ventas_salud"]} />}>
              <Route path="/personas" element={<PersonasLayout />}>
                <Route path="vida" element={<GestionVidaPage />} />
                <Route path="salud" element={<GestionSaludPage />} />
              </Route>
            </Route>

            <Route element={<RequireAuth modules={["ventas_generales"]} />}>
              <Route path="/danos" element={<RiesgosGeneralesPage />} />
            </Route>

            <Route element={<RequireAuth modules={["ventas"]} />}>
              <Route path="/ventas" element={<VentasPage />} />
            </Route>

            {/* Cada rol ve las cotizaciones de sus líneas (lo decide el API). */}
            <Route element={<RequireAuth modules={["cotizaciones"]} />}>
              <Route path="/cotizaciones" element={<CotizacionesPage />} />
            </Route>

            <Route element={<RequireAuth modules={["cotizador_viaje"]} />}>
              <Route path="/cotizador" element={<CotizadorPage />} />
            </Route>

            <Route element={<RequireAuth modules={["cotizador_vehiculo"]} />}>
              <Route
                path="/cuadro-vehiculos"
                element={<Navigate to="/cuadro-vehiculos/cotizador" replace />}
              />
              <Route
                path="/cuadro-vehiculos/:section"
                element={<VehicleComparisonPage />}
              />
            </Route>

            <Route element={<RequireAuth adminOnly />}>
              <Route path="/usuarios" element={<UsuariosPage />} />
              <Route path="/usuarios/roles" element={<RolesPage />} />
            </Route>

            <Route element={<RequireAuth modules={["catalogos"]} />}>
              <Route path="/metas" element={<Navigate to="/opciones/metas" replace />} />
              <Route path="/opciones" element={<Navigate to="/opciones/metas" replace />} />
              <Route path="/opciones/:section" element={<OpcionesPage />} />
            </Route>
          </Route>

          {/* ── Portal FIA ── */}
          <Route element={<RequireAuth portal="fia" />}>
            <Route
              element={
                <RequireAuth modules={["ventas_fia_salud", "ventas_fia_vida", "ventas_fia_viaje"]} />
              }
            >
              <Route path="/fia" element={<FiaLayout />}>
                <Route path="salud" element={<GestionFiaSaludPage />} />
                <Route path="vida" element={<GestionFiaVidaPage />} />
                <Route path="viaje" element={<GestionFiaViajePage />} />
              </Route>
            </Route>

            <Route element={<RequireAuth adminOnly />}>
              <Route path="/fia/usuarios" element={<UsuariosPage />} />
              <Route path="/fia/usuarios/roles" element={<RolesPage />} />
            </Route>

            <Route element={<RequireAuth modules={["catalogos"]} />}>
              <Route
                path="/fia/opciones"
                element={<Navigate to="/fia/opciones/metas" replace />}
              />
              <Route path="/fia/opciones/:section" element={<OpcionesFiaPage />} />
            </Route>
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
