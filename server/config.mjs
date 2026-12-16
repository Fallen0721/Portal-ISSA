import dotenv from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(serverDir, "..");

// ENV_FILE permite apuntar a otro archivo (p. ej. la base de Vercel) sin tocar
// el .env de siempre.
const envCandidates = process.env.ENV_FILE
  ? [resolve(process.env.ENV_FILE)]
  : [resolve(projectRoot, ".env"), resolve(serverDir, ".env")];

for (const envPath of envCandidates) {
  if (!existsSync(envPath)) {
    continue;
  }

  dotenv.config({ path: envPath, override: true, quiet: true });
  break;
}

const parseNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
};

const parseList = (value) =>
  String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const parseSameSite = (value, fallback) => {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (normalized === "strict" || normalized === "lax" || normalized === "none") {
    return normalized;
  }

  return fallback;
};

const parseTrustProxy = (value, fallback) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["false", "no", "off", "0"].includes(normalized)) return false;
  if (["true", "yes", "on"].includes(normalized)) return 1;

  const parsed = Number(value);
  if (Number.isInteger(parsed) && parsed >= 0) {
    return parsed;
  }

  return fallback;
};

const nodeEnv = process.env.NODE_ENV ?? "development";

// Vercel define VERCEL=1. Ahí cada petición la atiende una función que puede
// apagarse: no hay conexiones permanentes ni archivos estáticos que servir.
const isServerless = parseBoolean(process.env.VERCEL, false);

// Zona horaria del negocio. Se fija en el proceso para que guardar y leer
// fechas no dependa de la zona del equipo donde se despliegue: con el servidor
// en UTC, un "2026-10-20" quedaba como medianoche UTC y el navegador (UTC-6)
// lo mostraba como el 19. Va aquí porque config.mjs es lo primero que se
// importa, antes de cualquier manejo de fechas.
const appTimeZone = process.env.APP_TIMEZONE?.trim() || "America/Tegucigalpa";
process.env.TZ = appTimeZone;

// Offset actual de esa zona ("-06:00"), para alinear la sesión de MySQL y que
// NOW() coincida con los DATETIME que escribe Node.
const offsetMinutes = -new Date().getTimezoneOffset();
const offsetAbs = Math.abs(offsetMinutes);
const appUtcOffset = `${offsetMinutes < 0 ? "-" : "+"}${String(Math.floor(offsetAbs / 60)).padStart(2, "0")}:${String(offsetAbs % 60).padStart(2, "0")}`;

export const config = {
  nodeEnv,
  isServerless,
  appTimeZone,
  appUtcOffset,
  mysqlHost: process.env.MYSQL_HOST ?? "127.0.0.1",
  mysqlPort: parseNumber(process.env.MYSQL_PORT, 3306),
  mysqlUser: process.env.MYSQL_USER ?? "root",
  mysqlPassword: process.env.MYSQL_PASSWORD ?? "",
  mysqlDatabase: process.env.MYSQL_DATABASE ?? "PortalIssa",
  // Las bases en la nube exigen conexión cifrada. MYSQL_SSL_CA es el
  // certificado (texto PEM) cuando el proveedor usa uno propio.
  mysqlSsl: parseBoolean(process.env.MYSQL_SSL, false),
  mysqlSslCa: process.env.MYSQL_SSL_CA?.replace(/\\n/g, "\n").trim() || undefined,
  dbBootstrapEnabled: parseBoolean(
    process.env.DB_BOOTSTRAP_ENABLED,
    nodeEnv !== "production",
  ),
  port: parseNumber(process.env.PORT, 3001),
  publicAppUrl: process.env.PUBLIC_APP_URL?.trim() ?? "",
  publicApiUrl: process.env.PUBLIC_API_URL?.trim() ?? "",
  publicIpUrl: process.env.PUBLIC_IP_URL?.trim() ?? "",
  serveStaticFiles: parseBoolean(
    process.env.SERVE_STATIC_FILES,
    nodeEnv === "production" && !isServerless,
  ),
  trustProxy: parseTrustProxy(
    process.env.TRUST_PROXY,
    nodeEnv === "production" ? 1 : false,
  ),
  corsAllowedOrigins: parseList(process.env.CORS_ALLOWED_ORIGINS),
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? "portal_issa_sid",
  sessionTtlDias: parseNumber(process.env.SESSION_TTL_DIAS, 7),
  sessionCookieSecure: parseBoolean(
    process.env.SESSION_COOKIE_SECURE,
    isServerless,
  ),
  sessionCookieSameSite: parseSameSite(
    process.env.SESSION_COOKIE_SAME_SITE,
    "lax",
  ),
  sessionCookieDomain: process.env.SESSION_COOKIE_DOMAIN?.trim() || undefined,
};
