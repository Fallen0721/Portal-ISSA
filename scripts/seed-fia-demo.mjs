// Datos de prueba del Portal FIA.
//   node scripts/seed-fia-demo.mjs
// Idempotente: crea usuarios / catálogos / 12 gestiones solo si no existen ya.

import { randomUUID } from "node:crypto";
import { initializeDatabase, getPool } from "../server/db.mjs";
import { hashPassword } from "../server/helpers.mjs";

const pad2 = (n) => String(n).padStart(2, "0");
const nowStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};
// fecha_ingreso dentro del mes actual (día 10) para que caiga en el período de metas.
const ingresoStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-10 09:00:00`;
};

const PASSWORD = "Portal2026.";
const MARKER = "Seed FIA";

const run = async () => {
  await initializeDatabase();
  const pool = getPool();

  // ── 1. Usuarios FIA ────────────────────────────────────────────────────────
  const users = [
    { username: "fiagerente", name: "Gerente FIA (demo)", email: "fiagerente@portalissa.local", rol: "fia_gerente" },
    { username: "fiacomercial", name: "Ejecutivo FIA (demo)", email: "fiacomercial@portalissa.local", rol: "fia_comercial" },
  ];
  const userIds = {};
  for (const u of users) {
    const [rows] = await pool.query(
      "SELECT id FROM usuarios WHERE nombre_usuario = ? LIMIT 1",
      [u.username],
    );
    if (rows[0]) {
      userIds[u.username] = rows[0].id;
      console.log(`usuario ${u.username}: ya existe`);
      continue;
    }
    const id = randomUUID();
    const ts = nowStr();
    await pool.query(
      `INSERT INTO usuarios
        (id, nombre_usuario, nombre_completo, correo, rol, portal, hash_contrasena, activo, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, 'fia', ?, 1, ?, ?)`,
      [id, u.username, u.name, u.email, u.rol, hashPassword(PASSWORD), ts, ts],
    );
    userIds[u.username] = id;
    console.log(`usuario ${u.username}: creado (contraseña ${PASSWORD})`);
  }
  const ownerId = userIds.fiacomercial;

  // ── 2. Catálogos FIA mínimos ──────────────────────────────────────────────
  const upsertCatalog = async (table, nombre, extraCols = {}) => {
    // Los catálogos con `portal` se deduplican por (nombre, portal): así una
    // entrada FIA puede coexistir con una ISSA del mismo nombre.
    const dupSql = extraCols.portal
      ? `SELECT id FROM ${table} WHERE LOWER(nombre) = LOWER(?) AND portal = ? LIMIT 1`
      : `SELECT id FROM ${table} WHERE LOWER(nombre) = LOWER(?) LIMIT 1`;
    const dupParams = extraCols.portal ? [nombre, extraCols.portal] : [nombre];
    const [rows] = await pool.query(dupSql, dupParams);
    if (rows[0]) return;
    const cols = ["id", "nombre", ...Object.keys(extraCols), "creado_en", "actualizado_en"];
    const ts = nowStr();
    const vals = [randomUUID(), nombre, ...Object.values(extraCols), ts, ts];
    await pool.query(
      `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      vals,
    );
    console.log(`  + ${table}: ${nombre}`);
  };

  for (const c of ["Venta Directa", "Venta Cruzada", "Referidos", "Redes Sociales"]) {
    await upsertCatalog("catalogo_canales", c, { portal: "fia" });
  }
  for (const t of ["Negocio Nuevo", "Renovación"]) {
    await upsertCatalog("catalogo_tipos_gestion", t, { portal: "fia" });
  }
  const FIA_AREAS = "fia_salud,fia_vida,fia_viaje";
  for (const co of ["BUPA", "VUMI", "BMI", "REDBRIDGE"]) {
    await upsertCatalog("catalogo_companias", co, { area: FIA_AREAS });
  }
  await upsertCatalog("catalogo_productos", "Salud Internacional", { area: "fia_salud" });
  await upsertCatalog("catalogo_productos", "Vida Universal FIA", { area: "fia_vida" });
  await upsertCatalog("catalogo_productos", "Viaje Individual", { area: "fia_viaje" });

  // ── 3. Gestiones (4 por sub-línea) ────────────────────────────────────────
  const seedGestiones = async (table, rows, extraColsPerRow) => {
    const [existing] = await pool.query(
      `SELECT COUNT(*) c FROM ${table} WHERE creado_por_nombre = ?`,
      [MARKER],
    );
    if (existing[0].c > 0) {
      console.log(`${table}: ya tiene datos de demo (${existing[0].c}), se omite`);
      return;
    }
    const ts = nowStr();
    const ingreso = ingresoStr();
    for (const r of rows) {
      const base = {
        id: randomUUID(),
        numero_poliza: r.poliza,
        fecha_ingreso: ingreso,
        fecha_cierre: r.estado === "Cerrado" ? ingreso : null,
        resultado_comercial: r.estado === "Cerrado" ? "ganada" : "pendiente",
        asegurado: r.asegurado,
        tipo: "Negocio Nuevo",
        tipo_gestion: "Negocio Nuevo",
        producto: r.producto,
        compania: r.compania,
        estado: r.estado,
        moneda: "$",
        suma_asegurada: r.suma ?? 0,
        prima_neta: r.primaNeta ?? null,
        prima_planeada: r.primaPlaneada ?? 0,
        prima_basica: r.primaBasica ?? null,
        canal: r.canal,
        vendedor_nombre: "Ejecutivo FIA (demo)",
        creado_por_nombre: MARKER,
        usuario_propietario_id: ownerId,
        creado_en: ts,
        actualizado_en: ts,
        ...extraColsPerRow(r),
      };
      const cols = Object.keys(base);
      await pool.query(
        `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        Object.values(base),
      );
    }
    console.log(`${table}: ${rows.length} gestiones creadas`);
  };

  await seedGestiones(
    "ventas_fia_salud",
    [
      { poliza: "FIA-S-001", asegurado: "Carlos Mejía", producto: "Salud Internacional", compania: "BUPA", canal: "Venta Directa", estado: "Cerrado", primaNeta: 2600, suma: 500000, deducible: 1000 },
      { poliza: "FIA-S-002", asegurado: "Ana Rodríguez", producto: "Salud Internacional", compania: "BMI", canal: "Venta Cruzada", estado: "Cerrado", primaNeta: 2500, suma: 500000, deducible: 2500 },
      { poliza: "FIA-S-003", asegurado: "Luis Paz", producto: "Salud Internacional", compania: "BUPA", canal: "Redes Sociales", estado: "Cerrado", primaNeta: 4200, suma: 1000000, deducible: 5000 },
      { poliza: "FIA-S-004", asegurado: "María Flores", producto: "Salud Internacional", compania: "VUMI", canal: "Referidos", estado: "Ingresado a Compañía", primaNeta: 1800, suma: 300000, deducible: 1000 },
    ],
    (r) => ({ deducible: r.deducible ?? null, fecha_renovacion: null }),
  );

  await seedGestiones(
    "ventas_fia_vida",
    [
      { poliza: "FIA-V-001", asegurado: "Jorge Andino", producto: "Vida Universal FIA", compania: "REDBRIDGE", canal: "Venta Directa", estado: "Cerrado", primaBasica: 3200, primaPlaneada: 3200, suma: 250000 },
      { poliza: "FIA-V-002", asegurado: "Patricia Cruz", producto: "Vida Universal FIA", compania: "BMI", canal: "Venta Cruzada", estado: "Cerrado", primaBasica: 2900, primaPlaneada: 2900, suma: 200000 },
      { poliza: "FIA-V-003", asegurado: "Óscar Reyes", producto: "Vida Universal FIA", compania: "REDBRIDGE", canal: "Referidos", estado: "Cerrado", primaBasica: 3100, primaPlaneada: 3100, suma: 220000 },
      { poliza: "FIA-V-004", asegurado: "Sofía Lanza", producto: "Vida Universal FIA", compania: "BMI", canal: "Redes Sociales", estado: "Cotización Solicitada", primaBasica: 0, primaPlaneada: 0, suma: 150000 },
    ],
    () => ({ fecha_renovacion: null, producto_detalle: "Universal" }),
  );

  await seedGestiones(
    "ventas_fia_viaje",
    [
      { poliza: "FIA-T-001", asegurado: "Diego Cálix", producto: "Viaje Individual", compania: "VUMI", canal: "Venta Directa", estado: "Cerrado", primaNeta: 400, suma: 100000 },
      { poliza: "FIA-T-002", asegurado: "Rosa Núñez", producto: "Viaje Individual", compania: "REDBRIDGE", canal: "Venta Cruzada", estado: "Cerrado", primaNeta: 380, suma: 100000 },
      { poliza: "FIA-T-003", asegurado: "Marco Tulio", producto: "Viaje Individual", compania: "VUMI", canal: "Referidos", estado: "Cerrado", primaNeta: 780, suma: 150000 },
      { poliza: "FIA-T-004", asegurado: "Elena Bonilla", producto: "Viaje Individual", compania: "REDBRIDGE", canal: "Redes Sociales", estado: "Cotización Recibida", primaNeta: 250, suma: 80000 },
    ],
    () => ({
      tipo_poliza: "Por viaje",
      destino: "Estados Unidos",
      fecha_salida: ingresoStr(),
      fecha_regreso: ingresoStr(),
      cantidad_viajeros: 1,
    }),
  );

  console.log("\nListo. Login demo: fiagerente / fiacomercial  —  contraseña " + PASSWORD);
  process.exit(0);
};

run().catch((err) => {
  console.error("Error en el seed:", err);
  process.exit(1);
});
