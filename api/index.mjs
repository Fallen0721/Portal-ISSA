// Entrada de la API en Vercel: todas las rutas /api/* llegan aquí (vercel.json).
// En IIS, PM2 y local se sigue usando server/index.mjs.
import { app } from "../server/app.mjs";
import { cleanupExpiredSessions, connectDatabase } from "../server/db.mjs";

let ready;

const ensureDatabase = () => {
  ready ??= connectDatabase()
    .then(cleanupExpiredSessions)
    .catch((error) => {
      // Se reintenta en la siguiente petición.
      ready = undefined;
      throw error;
    });
  return ready;
};

export default async function handler(req, res) {
  if (!req.url.startsWith("/api/health")) {
    try {
      await ensureDatabase();
    } catch (error) {
      console.error("Sin conexión con la base de datos", error);
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify({ message: "No hay conexión con la base de datos" }));
      return;
    }
  }

  app(req, res);
}
