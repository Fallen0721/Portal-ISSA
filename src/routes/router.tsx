import { Routes, Route, Navigate } from "react-router-dom";
import { Shell } from "../components/layout/Shell";
import { RequireAuth } from "../components/auth/RequireAuth";
import { InicioPage } from "../pages/InicioPage";
import { DashboardPage } from "../pages/DashboardPage";
import { VentasPage } from "../pages/VentasPage";
import { CotizacionesPage } from "../pages/CotizacionesPage";
import { CotizadorPage } from "../pages/CotizadorPage";
import { LoginPage } from "../pages/LoginPage";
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

const FIA_GESTION_ROLES = ["fia_admin", "fia_gerente", "fia_comercial", "admin"] as const;

export const AppRouter = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<Shell />}>
          <Route path="/" element={<InicioPage />} />

          <Route
            element={
              <RequireAuth
                allowedRoles={[
                  "admin",
                  "comercial",
                  "gerente_comercial",
                  "personas",
                  "daños",
                  "fia_admin",
                  "fia_gerente",
                  "fia_comercial",
                ]}
              />
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            {/* Permisos y vacaciones: todos los roles de ambos portales; cada
                quien ve las suyas y los admins, las de su equipo. */}
            <Route path="/permisos" element={<PermisosPage />} />
          </Route>

          {/* ── Portal ISSA ── */}
          <Route element={<RequireAuth portal="issa" />}>
            <Route element={<RequireAuth allowedRoles={["personas", "admin"]} />}>
              <Route path="/personas" element={<PersonasLayout />}>
                <Route index element={<GestionVidaPage />} />
                <Route path="vida" element={<GestionVidaPage />} />
                <Route path="salud" element={<GestionSaludPage />} />
              </Route>
            </Route>

            <Route element={<RequireAuth allowedRoles={["daños", "admin"]} />}>
              <Route path="/danos" element={<RiesgosGeneralesPage />} />
            </Route>

            <Route
              element={
                <RequireAuth
                  allowedRoles={["admin", "comercial", "personas", "gerente_comercial"]}
                />
              }
            >
              <Route path="/ventas" element={<VentasPage />} />
            </Route>

            {/* Cada rol ve las cotizaciones de sus líneas (lo decide el API). */}
            <Route
              element={
                <RequireAuth
                  allowedRoles={["admin", "comercial", "gerente_comercial", "personas", "daños"]}
                />
              }
            >
              <Route path="/cotizaciones" element={<CotizacionesPage />} />
            </Route>

            <Route element={<RequireAuth allowedRoles={["admin"]} />}>
              <Route path="/cotizador" element={<CotizadorPage />} />
            </Route>

            <Route element={<RequireAuth allowedRoles={["admin", "daños", "comercial"]} />}>
              <Route
                path="/cuadro-vehiculos"
                element={<Navigate to="/cuadro-vehiculos/cotizador" replace />}
              />
              <Route
                path="/cuadro-vehiculos/:section"
                element={<VehicleComparisonPage />}
              />
            </Route>

            <Route element={<RequireAuth allowedRoles={["admin"]} />}>
              <Route path="/usuarios" element={<UsuariosPage />} />
            </Route>

            <Route element={<RequireAuth allowedRoles={["gerente_comercial", "admin"]} />}>
              <Route path="/metas" element={<Navigate to="/opciones/metas" replace />} />
              <Route path="/opciones" element={<Navigate to="/opciones/metas" replace />} />
              <Route path="/opciones/:section" element={<OpcionesPage />} />
            </Route>
          </Route>

          {/* ── Portal FIA ── */}
          <Route element={<RequireAuth portal="fia" />}>
            <Route element={<RequireAuth allowedRoles={[...FIA_GESTION_ROLES]} />}>
              <Route path="/fia" element={<FiaLayout />}>
                <Route index element={<GestionFiaSaludPage />} />
                <Route path="salud" element={<GestionFiaSaludPage />} />
                <Route path="vida" element={<GestionFiaVidaPage />} />
                <Route path="viaje" element={<GestionFiaViajePage />} />
              </Route>
            </Route>

            <Route element={<RequireAuth allowedRoles={["fia_admin", "admin"]} />}>
              <Route path="/fia/usuarios" element={<UsuariosPage />} />
            </Route>

            <Route
              element={
                <RequireAuth allowedRoles={["fia_gerente", "fia_admin", "admin"]} />
              }
            >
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
