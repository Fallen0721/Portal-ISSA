import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { NAV_GROUPS, navItemsFor } from "../components/layout/navigation";
import { BLUEPRINT_STYLE } from "../components/ui/blueprint";
import { textStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
import { ROLE_LABELS } from "../types/models";
import { formatDate, todayKey } from "../utils/dates";

const saludo = () => {
  const hora = new Date().getHours();
  if (hora < 12) return "Buenos días";
  if (hora < 18) return "Buenas tardes";
  return "Buenas noches";
};

/** Inicio del portal: bienvenida y una tarjeta por cada sección disponible para el rol. */
export const InicioPage = () => {
  const { user, portal } = useAuth();
  if (!user) return null;

  const items = navItemsFor(portal, user.role);
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.id),
  })).filter((group) => group.items.length > 0);
  const fecha = formatDate(todayKey(), "EEEE d 'de' MMMM 'de' yyyy");

  return (
    <>
      <section className="relative isolate overflow-hidden bg-shell text-white">
        <div aria-hidden className="absolute inset-0 -z-10" style={BLUEPRINT_STYLE} />
        <div className="mx-auto max-w-[1480px] px-4 py-8 sm:px-6 sm:py-10">
          <h1 className="text-[28px] font-normal leading-tight sm:text-[32px]">
            {saludo()}, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-2 text-[14px] leading-5 text-white/70">
            <span className="inline-block first-letter:uppercase">{fecha}</span> · {ROLE_LABELS[user.role]}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1480px] space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`inicio-${group.id}`}>
            <h2
              id={`inicio-${group.id}`}
              className={`${textStyles.sectionTitle} mb-3 border-b border-slate-200 pb-2`}
            >
              {group.label}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {group.items.map((item) => (
                <li
                  key={item.to}
                  className="animate-sp-rise"
                  style={{ animationDelay: `${items.indexOf(item) * 40}ms` }}
                >
                  <Link
                    to={item.to}
                    className="group flex h-full flex-col rounded border border-slate-200 bg-white p-4 transition-colors hover:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1"
                  >
                    <span className="flex items-center gap-2.5 text-[16px] font-semibold leading-[22px] text-slate-900">
                      <item.icon size={20} strokeWidth={1.75} className="shrink-0 text-primary-700" />
                      {item.label}
                    </span>
                    <span className="mt-1.5 text-[14px] leading-5 text-slate-600">{item.description}</span>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-medium text-primary-700">
                      Abrir
                      <ArrowRight
                        size={14}
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
};
