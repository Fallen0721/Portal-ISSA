import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MainNav } from "./MainNav";
import { ShellBar } from "./ShellBar";
import { useAuth } from "../../hooks/useAuth";
import { useSseNotifications } from "../../hooks/useSseNotifications";

export const Shell = () => {
  const { portal } = useAuth();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useSseNotifications();

  // Aplica el tema del portal activo y el título de la pestaña al documento.
  useEffect(() => {
    document.documentElement.dataset.portal = portal;
    document.title = portal === "fia" ? "Portal FIA" : "Portal ISSA";
    return () => {
      delete document.documentElement.dataset.portal;
      document.title = "Portal ISSA";
    };
  }, [portal]);

  // Cada sección empieza arriba.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pathname]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-50">
      <ShellBar />
      <MainNav />
      <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
        {/* El inicio va a todo el ancho por su banda de bienvenida. */}
        {pathname === "/" ? (
          <Outlet />
        ) : (
          <div className="mx-auto w-full max-w-[1480px] p-4 sm:p-6">
            <Outlet />
          </div>
        )}
      </main>
    </div>
  );
};
