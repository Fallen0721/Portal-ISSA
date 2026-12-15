import { Link, useLocation } from "react-router-dom";
import { clsx } from "clsx";
import { useAuth } from "../../hooks/useAuth";
import { useActiveTabInView } from "../ui/SubNav";
import { NAV_BY_PORTAL, isNavItemActive } from "./navigation";

/** Secciones del portal según el rol, bajo la barra superior. */
export const MainNav = () => {
  const { user, portal } = useAuth();
  const { pathname } = useLocation();
  const ref = useActiveTabInView();

  if (!user) return null;

  const items = NAV_BY_PORTAL[portal].filter((item) => item.roles.includes(user.role));

  return (
    <div className="shrink-0 border-b border-slate-200 bg-white">
      <nav
        ref={ref}
        aria-label="Secciones del portal"
        className="no-scrollbar mx-auto -mb-px flex w-full max-w-[1480px] items-stretch gap-1 overflow-x-auto px-1 sm:px-3"
      >
        {items.map((item) => {
          const active = isNavItemActive(item, pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "group inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500",
                active
                  ? "border-primary-600 font-semibold text-slate-900"
                  : "border-transparent font-medium text-slate-500 hover:border-slate-300 hover:text-slate-800",
              )}
            >
              <item.icon
                size={16}
                strokeWidth={1.75}
                className={clsx(
                  "shrink-0",
                  active ? "text-primary-600" : "text-slate-400 group-hover:text-slate-500",
                )}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
};
