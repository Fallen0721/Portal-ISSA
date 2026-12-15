import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Loader2 } from "lucide-react";
import { AppPortal, AppUser, PermissionMap } from "../types/models";
import { AuthService } from "../services/auth.service";

interface AuthContextValue {
  initialized: boolean;
  user: AppUser | null;
  permissions: PermissionMap | null;
  /** Portal efectivo: el del usuario, o el que el admin global tenga activo. */
  portal: AppPortal;
  /** True cuando el usuario puede alternar entre portales (admin global). */
  canSwitchPortal: boolean;
  setActivePortal: (portal: AppPortal) => void;
  login: (username: string, password: string) => Promise<AppUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ACTIVE_PORTAL_KEY = "portal.activePortal";

const readStoredPortal = (): AppPortal => {
  try {
    return localStorage.getItem(ACTIVE_PORTAL_KEY) === "fia" ? "fia" : "issa";
  } catch {
    return "issa";
  }
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [initialized, setInitialized] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [activePortal, setActivePortalState] =
    useState<AppPortal>(readStoredPortal);

  useEffect(() => {
    void (async () => {
      try {
        setUser(await AuthService.getCurrentUser());
      } catch (error) {
        console.error("No se pudo inicializar la sesión", error);
        setUser(null);
      } finally {
        setInitialized(true);
      }
    })();
  }, []);

  const login = async (username: string, password: string) => {
    const nextUser = await AuthService.login(username, password);
    setUser(nextUser);
    return nextUser;
  };

  const logout = async () => {
    await AuthService.logout();
    setUser(null);
  };

  const refreshUser = async () => {
    setUser(await AuthService.getCurrentUser());
  };

  const setActivePortal = (portal: AppPortal) => {
    setActivePortalState(portal);
    try {
      localStorage.setItem(ACTIVE_PORTAL_KEY, portal);
    } catch {
      /* almacenamiento no disponible: se mantiene solo en memoria */
    }
  };

  const canSwitchPortal = user?.role === "admin";
  const portal: AppPortal = canSwitchPortal
    ? activePortal
    : (user?.portal ?? "issa");

  const permissions = useMemo(
    () => (user ? AuthService.getPermissionMap(user.role) : null),
    [user],
  );

  const value = useMemo(
    () => ({
      initialized,
      user,
      permissions,
      portal,
      canSwitchPortal,
      setActivePortal,
      login,
      logout,
      refreshUser,
    }),
    [initialized, permissions, user, portal, canSwitchPortal],
  );

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div role="status" className="flex items-center gap-2.5 text-[14px] text-slate-600">
          <Loader2 size={16} className="animate-spin text-primary-600" />
          Cargando portal…
        </div>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }

  return context;
};
