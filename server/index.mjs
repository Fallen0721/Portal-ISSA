import cookieParser from "cookie-parser";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanupExpiredSessions, initializeDatabase } from "./db.mjs";
import { config } from "./config.mjs";
import { requireAuth, sendError } from "./helpers.mjs";
import { authRouter } from "./routes/auth.mjs";
import { usersRouter } from "./routes/users.mjs";
import { ventasRouter } from "./routes/ventas.mjs";
import { permisosRouter } from "./routes/permisos.mjs";
import { cotizacionesDraftRouter, cotizacionesRouter } from "./routes/cotizaciones.mjs";
import { metasRouter } from "./routes/metas.mjs";
import { statusesRouter } from "./routes/statuses.mjs";
import { notificacionesRouter } from "./routes/notificaciones.mjs";
import { vehiculosRouter } from "./routes/vehiculos.mjs";
import { sseRouter } from "./routes/sse.mjs";
import { bitacoraRouter } from "./routes/bitacora.mjs";
import { productosRouter } from "./routes/productos.mjs";
import { companiasRouter } from "./routes/companias.mjs";
import { canalesRouter } from "./routes/canales.mjs";
import { ramosRouter } from "./routes/ramos.mjs";
import { ventasVidaRouter } from "./routes/ventas-vida.mjs";
import { ventasSaludRouter } from "./routes/ventas-salud.mjs";
import { ventasGeneralesRouter } from "./routes/ventas-generales.mjs";
import { ventasFiaSaludRouter } from "./routes/ventas-fia-salud.mjs";
import { ventasFiaVidaRouter } from "./routes/ventas-fia-vida.mjs";
import { ventasFiaViajeRouter } from "./routes/ventas-fia-viaje.mjs";
import { tiposRouter } from "./routes/tipos.mjs";
import { tiposGestionRouter } from "./routes/tipos-gestion.mjs";
import { vendedoresRouter } from "./routes/vendedores.mjs";
import { tiposCotizacionRouter } from "./routes/tipos-cotizacion.mjs";
import { cotizacionesCompaniasRouter } from "./routes/cotizaciones-companias.mjs";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, "../dist");

const applyCorsHeaders = (req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || config.corsAllowedOrigins.length === 0) {
    return next();
  }

  const allowAll = config.corsAllowedOrigins.includes("*");
  const isAllowed = allowAll || config.corsAllowedOrigins.includes(origin);

  if (!isAllowed) {
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }

    return next();
  }

  res.header("Vary", "Origin");
  res.header("Access-Control-Allow-Origin", origin);
  res.header("Access-Control-Allow-Credentials", "true");
  res.header(
    "Access-Control-Allow-Methods",
    "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  );
  res.header(
    "Access-Control-Allow-Headers",
    req.headers["access-control-request-headers"] ??
      "Content-Type, Authorization",
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
};

app.disable("x-powered-by");
app.set("trust proxy", config.trustProxy);

app.use(applyCorsHeaders);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Prevent IIS / browser from caching API responses
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRouter);
app.use("/api", requireAuth);
app.use("/api/usuarios", usersRouter);
app.use("/api/ventas", ventasRouter);
app.use("/api/permisos", permisosRouter);
app.use("/api/cotizaciones", cotizacionesRouter);
app.use("/api/cotizaciones-borrador", cotizacionesDraftRouter);
app.use("/api/metas", metasRouter);
app.use("/api/statuses", statusesRouter);
app.use("/api/notificaciones", notificacionesRouter);
app.use("/api/vehiculos", vehiculosRouter);
app.use("/api/sse", sseRouter);
app.use("/api/ventas", bitacoraRouter);
app.use("/api/productos", productosRouter);
app.use("/api/companias", companiasRouter);
app.use("/api/canales", canalesRouter);
app.use("/api/ramos", ramosRouter);
app.use("/api/ventas-vida", ventasVidaRouter);
app.use("/api/ventas-salud", ventasSaludRouter);
app.use("/api/ventas-generales", ventasGeneralesRouter);
app.use("/api/ventas-fia-salud", ventasFiaSaludRouter);
app.use("/api/ventas-fia-vida", ventasFiaVidaRouter);
app.use("/api/ventas-fia-viaje", ventasFiaViajeRouter);
app.use("/api/tipos", tiposRouter);
app.use("/api/tipos-gestion", tiposGestionRouter);
app.use("/api/vendedores", vendedoresRouter);
app.use("/api/tipos-cotizacion", tiposCotizacionRouter);
app.use("/api/cotizaciones-companias", cotizacionesCompaniasRouter);
app.use("/api", (_req, res) => {
  sendError(res, 404, "Ruta API no encontrada");
});

if (config.serveStaticFiles) {
  if (existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    console.warn(
      `No se encontró la carpeta dist en ${distPath}. Ejecuta "npm run build" antes de levantar el servidor en IIS.`,
    );
  }
}

// Errores de MySQL causados por datos del cliente → 400/409 con mensaje legible
// (sin exponer nombres de columnas ni detalles internos).
const DB_CLIENT_ERRORS = {
  ER_DATA_TOO_LONG: [400, "Uno de los campos supera la longitud permitida"],
  ER_WARN_DATA_OUT_OF_RANGE: [400, "Uno de los valores numéricos está fuera del rango permitido"],
  ER_TRUNCATED_WRONG_VALUE: [400, "Uno de los valores enviados no es válido"],
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: [400, "Uno de los valores enviados no es válido"],
  ER_BAD_NULL_ERROR: [400, "Falta un campo obligatorio"],
  ER_DUP_ENTRY: [409, "Ya existe un registro con esos datos"],
  ER_NO_REFERENCED_ROW_2: [400, "El registro relacionado no existe"],
  ER_ROW_IS_REFERENCED_2: [409, "No se puede eliminar porque tiene registros asociados"],
};

app.use((error, _req, res, _next) => {
  if (error?.status && error.status < 500) {
    // HttpError propio o error de express.json (JSON mal formado).
    const message =
      error.type === "entity.parse.failed" ? "JSON inválido" : error.message;
    return sendError(res, error.status, message);
  }

  const dbError = DB_CLIENT_ERRORS[error?.code];
  if (dbError) {
    return sendError(res, dbError[0], dbError[1]);
  }

  console.error(error);
  sendError(res, 500, "Error interno del servidor");
});

const start = async () => {
  await initializeDatabase();
  await cleanupExpiredSessions();
  setInterval(() => {
    cleanupExpiredSessions().catch((error) => console.error(error));
  }, 60 * 60 * 1000).unref();

  const localUrl = `http://localhost:${config.port}`;
  const publicUrl = config.publicAppUrl || config.publicIpUrl || localUrl;
  const publicApiUrl =
    config.publicApiUrl || `${publicUrl.replace(/\/$/, "")}/api`;

  app.listen(config.port, () => {
    console.log(`PortalIssa escuchando en ${publicUrl}`);
    console.log(`API disponible en ${publicApiUrl}`);
  });
};

start().catch((error) => {
  console.error("No se pudo iniciar la API PortalIssa", error);
  process.exitCode = 1;
});
