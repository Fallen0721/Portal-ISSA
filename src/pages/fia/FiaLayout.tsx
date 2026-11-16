import { NavLink, Outlet } from "react-router-dom";
import { HeartPulse, Heart, Plane } from "lucide-react";
import { clsx } from "clsx";

const sections = [
  { to: "/fia/salud", label: "Gestión Salud", icon: HeartPulse },
  { to: "/fia/vida", label: "Gestión Vida", icon: Heart },
  { to: "/fia/viaje", label: "Gestión Viaje", icon: Plane },
];

export const FiaLayout = () => {
  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 px-1">
          <h2 className="text-lg font-bold text-slate-800">Gestión FIA</h2>
        </div>

        <nav className="flex flex-wrap gap-2">
          {sections.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
                  isActive
                    ? "border-primary/20 bg-primary/5 text-primary"
                    : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    size={18}
                    className={isActive ? "text-primary" : "text-slate-400"}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
};
