import { useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import { cn } from "../components/ui/cn";
import { Notice } from "../components/ui/Notice";
import { buttonStyles, fieldStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
// Foto de Héctor J. Rivas en Unsplash (licencia libre): unsplash.com/photos/1FxMET2U5dU
import loginPhoto from "../assets/login-fondo.jpg";

const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400";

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
    return <Navigate to={redirectPath ?? "/"} replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login(username, password);
      navigate(redirectPath ?? "/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="relative isolate hidden overflow-hidden bg-shell text-white lg:flex lg:flex-col lg:justify-end lg:p-10 xl:px-12">
        <img src={loginPhoto} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        {/* Velo suave en toda la foto y más oscuro abajo, donde va el texto. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(13_27_38/0.18)_0%,rgb(13_27_38/0.18)_58%,rgb(13_27_38/0.78)_82%,rgb(13_27_38/0.96)_100%)]"
        />
        <div aria-hidden className="absolute inset-x-0 top-0 flex h-[3px]">
          <span className="flex-1 bg-[#DE5B14]" />
          <span className="flex-1 bg-[#93D500]" />
        </div>

        <div>
          <div className="animate-sp-rise">
            <h1 className="text-[36px] font-normal leading-[1.15]">
              Portal ISSA <span className="text-white/50">·</span> FIA
            </h1>
            <p className="mt-2 text-balance text-[15px] leading-6 text-white/90">
              Prospectos, cotizaciones y pólizas de ambos portales, con un solo acceso.
            </p>
          </div>
          <p className="mt-5 text-[12px] text-white/75">© {new Date().getFullYear()} ISSA · First Insurance Alliance</p>
        </div>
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
