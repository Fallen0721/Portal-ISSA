import { Link, useNavigate } from "react-router-dom";
import { AppPortal } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";
import { SegmentedControl } from "../ui/SegmentedControl";
import { NotificationBell } from "./NotificationPanel";
import { PortalName } from "./PortalName";
import { UserMenu } from "./UserMenu";

const PORTALS = [
  { value: "issa", label: "ISSA" },
  { value: "fia", label: "FIA" },
] as const satisfies readonly { value: AppPortal; label: string }[];

/** Barra superior: marca, cambio de portal (admin global), avisos y cuenta. */
export const ShellBar = () => {
  const { portal, canSwitchPortal, setActivePortal } = useAuth();
  const navigate = useNavigate();

  const switchPortal = (next: AppPortal) => {
    if (next === portal) return;
    setActivePortal(next);
    navigate("/", { replace: true });
  };

  return (
    <header className="relative z-30 shrink-0 bg-shell text-white">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-accent" />
      <div className="mx-auto flex h-12 w-full max-w-[1480px] items-center gap-3 px-4 sm:px-6">
        <Link
          to="/"
          title="Ir al inicio"
          className="-ml-1.5 rounded px-1.5 py-2 text-[15px] transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <PortalName portal={portal} />
        </Link>

        {canSwitchPortal ? (
          <SegmentedControl
            onDark
            ariaLabel="Portal activo"
            options={PORTALS}
            value={portal}
            onChange={switchPortal}
          />
        ) : portal === "fia" ? (
          <>
            <span aria-hidden className="hidden h-5 w-px bg-white/15 sm:block" />
            <span className="hidden text-[13px] text-white/70 sm:block">First Insurance Alliance</span>
          </>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
};
