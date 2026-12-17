import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { clsx } from "clsx";

/** Deja a la vista la pestaña activa cuando la tira se desplaza (celular). */
const useActiveTabInView = () => {
  const ref = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const strip = ref.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !active) return;
    const tab = active.getBoundingClientRect();
    const box = strip.getBoundingClientRect();
    if (tab.left < box.left) strip.scrollLeft -= box.left - tab.left + 16;
    else if (tab.right > box.right) strip.scrollLeft += tab.right - box.right + 16;
  }, [pathname]);

  return ref;
};

interface SubNavProps {
  /** `end`: activa solo con la ruta exacta (cuando otra pestaña cuelga de ella). */
  items: readonly { to: string; label: string; end?: boolean }[];
  ariaLabel: string;
}

/** Pestañas de segundo nivel, dentro de una página. */
export const SubNav = ({ items, ariaLabel }: SubNavProps) => {
  const ref = useActiveTabInView();
  return (
    <nav
      ref={ref}
      aria-label={ariaLabel}
      className="no-scrollbar flex gap-5 overflow-x-auto border-b border-slate-200"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            clsx(
              "inline-flex h-9 shrink-0 items-center whitespace-nowrap border-b-2 text-[14px] tracking-[0.16px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600",
              isActive
                ? "border-primary-600 font-semibold text-slate-900"
                : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
};
