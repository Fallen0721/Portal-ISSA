import { useMemo, useState, type CSSProperties } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import { cn } from "../components/ui/cn";
import { Notice } from "../components/ui/Notice";
import { buttonStyles, fieldStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
import { getDefaultRoute } from "../services/auth.service";

const CAPABILITIES = [
  "Seguimiento comercial desde el primer contacto hasta el cierre",
  "Cotizaciones por compañía y cuadros comparativos",
  "Metas y compensación por ejecutivo",
];

const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400";

// Retícula fina que se desvanece hacia el texto.
const GRID_STYLE: CSSProperties = {
  backgroundImage: [
    "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px)",
    "linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
    "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
    "linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)",
  ].join(","),
  backgroundSize: "24px 24px, 24px 24px, 120px 120px, 120px 120px",
  WebkitMaskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.5) 35%, #000 75%)",
  maskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.5) 35%, #000 75%)",
};

export const LoginPage = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const redirectPath = useMemo(() => {
    return (location.state as { from?: string } | null)?.from ?? null;
  }, [location.state]);

  if (user) {
    return <Navigate to={redirectPath ?? getDefaultRoute(user)} replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const nextUser = await login(username, password);
      navigate(redirectPath ?? getDefaultRoute(nextUser), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="relative isolate hidden overflow-hidden bg-shell text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div aria-hidden className="absolute inset-0 -z-10" style={GRID_STYLE} />
        <div aria-hidden className="absolute inset-x-0 top-0 flex h-[3px]">
          <span className="flex-1 bg-[#DE5B14]" />
          <span className="flex-1 bg-[#93D500]" />
        </div>

        <p className="text-[15px] text-white/70">Portal corporativo</p>

        <div className="max-w-lg animate-sp-rise">
          <h1 className="text-[40px] font-normal leading-[1.15]">
            Portal ISSA <span className="text-white/40">·</span> FIA
          </h1>
          <p className="mt-4 text-[16px] leading-7 text-white/75">
            Prospectos, cotizaciones y pólizas de ambos portales, con un solo acceso.
          </p>
          <ul className="mt-8 space-y-3 text-[14px] text-white/85">
            {CAPABILITIES.map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-white/50" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[12px] text-white/55">© {new Date().getFullYear()} ISSA · First Insurance Alliance</p>
      </aside>

      <main className="flex min-h-dvh flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <p className="mb-10 text-[16px] font-semibold text-slate-900 lg:hidden">Portal ISSA · FIA</p>

          <h2 className="text-[24px] font-normal leading-8 text-slate-900">Iniciar sesión</h2>
          <p className="mt-1 text-[14px] text-slate-600">Ingresa con tu usuario para continuar.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="login-username" className={fieldStyles.label}>
                Usuario
              </label>
              <div className="relative">
                <User size={16} strokeWidth={1.75} className={iconClass} />
                <input
                  id="login-username"
                  className={cn(fieldStyles.input, "h-10 pl-10")}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className={fieldStyles.label}>
                Contraseña
              </label>
              <div className="relative">
                <Lock size={16} strokeWidth={1.75} className={iconClass} />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  className={cn(fieldStyles.input, "h-10 pl-10 pr-11")}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className={cn(buttonStyles.icon, "absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2")}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <Notice tone="error">{error}</Notice>}

            <button
              type="submit"
              disabled={submitting}
              className={cn(buttonStyles.primary, "h-10 w-full text-[14px]")}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Validando…
                </>
              ) : (
                "Ingresar"
              )}
            </button>
          </form>

          <p className="mt-10 border-t border-slate-200 pt-5 text-[12px] leading-5 text-slate-500">
            ¿Problemas para acceder? Contacta al administrador del portal.
          </p>
        </div>
      </main>
    </div>
  );
};
