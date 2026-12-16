import { app } from "./app.mjs";
import { config } from "./config.mjs";
import { cleanupExpiredSessions, initializeDatabase } from "./db.mjs";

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
