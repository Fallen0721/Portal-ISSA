// Prepara una base de PRUEBA: crea tablas y catálogos, y un usuario para entrar.
//   npm run db:preparar -- .env.vercel
//
// El archivo lleva MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD,
// MYSQL_DATABASE y, si la base está en la nube, MYSQL_SSL=true.
// Es obligatorio indicarlo para no tocar por error la base del .env normal.
//
// El usuario es administrador (ve ISSA y FIA). La contraseña sale de
// TEST_USER_PASSWORD o se genera; volver a correr el script la cambia.

import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

const envFile = process.argv[2];
if (!envFile || !existsSync(envFile)) {
  console.error("Indica el archivo con los datos de la base: npm run db:preparar -- .env.vercel");
  process.exit(1);
}
process.env.ENV_FILE = envFile;
process.env.DB_BOOTSTRAP_ENABLED = "true";

const USERNAME = "prueba";
const DEFAULT_ADMIN_PASSWORD = "Passw0rd26.";

const { config } = await import("../server/config.mjs");
const { getPool, initializeDatabase } = await import("../server/db.mjs");
const { assertValidPassword, hashPassword, toDbDateTime, verifyPassword } =
  await import("../server/helpers.mjs");

const run = async () => {
  const password = process.env.TEST_USER_PASSWORD?.trim() || `Issa-${randomBytes(6).toString("hex")}7`;
  assertValidPassword(password);

  console.log(`Preparando ${config.mysqlDatabase} en ${config.mysqlHost}...`);
  await initializeDatabase();
  const pool = getPool();

  const [users] = await pool.query("SELECT id, nombre_usuario, hash_contrasena FROM usuarios");
  const timestamp = toDbDateTime(new Date());
  const existing = users.find((user) => user.nombre_usuario.toLowerCase() === USERNAME);

  if (existing) {
    await pool.query(
      "UPDATE usuarios SET hash_contrasena = ?, activo = 1, actualizado_en = ? WHERE id = ?",
      [hashPassword(password), timestamp, existing.id],
    );
  } else {
    await pool.query(
      `INSERT INTO usuarios
        (id, nombre_usuario, nombre_completo, correo, rol, portal, hash_contrasena, activo, creado_en, actualizado_en)
       VALUES (?, ?, 'Usuario de Prueba', 'prueba@portalissa.local', 'admin', 'issa', ?, 1, ?, ?)`,
      [randomUUID(), USERNAME, hashPassword(password), timestamp, timestamp],
    );
  }

  // En una base recién creada, el arranque agrega un "Admin" con una contraseña
  // que está escrita en el código: se quita para que nadie entre con ella.
  if (
    users.length === 1 &&
    users[0].nombre_usuario === "Admin" &&
    verifyPassword(DEFAULT_ADMIN_PASSWORD, users[0].hash_contrasena)
  ) {
    await pool.query("DELETE FROM usuarios WHERE id = ?", [users[0].id]);
  }

  await pool.end();
  console.log(`\nListo.\n  Usuario:    ${USERNAME}\n  Contraseña: ${password}`);
};

run().catch((error) => {
  console.error("No se pudo preparar la base:", error.message);
  process.exit(1);
});
