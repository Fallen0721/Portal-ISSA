import { Router } from "express";
import { getPool } from "../db.mjs";
import { asyncHandler, canViewRecord, sendError } from "../helpers.mjs";
import { GESTIONES_ISSA } from "./cotizaciones-gestion.mjs";

// Cotizaciones por compañía del portal ISSA: una fila por cotización, con los
// datos de su gestión. El front agrupa y filtra.

export const cotizacionesCompaniasRouter = Router();

const TODAS = Object.keys(GESTIONES_ISSA);
// Las mismas líneas que cada rol ya ve en sus gestiones.
const TABLAS_POR_ROL = {
  admin: TODAS,
  gerente_comercial: TODAS,
  comercial: ["ventas"],
  personas: ["ventas_vida", "ventas_salud"],
  daños: ["ventas_generales"],
};
// En Gestión Comercial cada quien ve solo lo suyo (igual que GET /ventas).
const SOLO_PROPIAS = ["ventas"];

const iso = (value) => (value ? new Date(value).toISOString() : null);

// Un caso perdido o cancelado descarta las cotizaciones que seguían abiertas,
// sin tocar el registro: si el caso se reabre, vuelven a contar como abiertas.
const estadoEfectivo = (row) => {
  const declinada = "Declinada por la compañía";
  const esDeLaGestion =
    Boolean(row.elegida) ||
    row.compania.toLowerCase() === String(row.compania_gestion ?? "").toLowerCase();
  if (row.resultado_comercial === "cancelada" && esDeLaGestion) return declinada;
  if (row.estado === declinada) return declinada;
  return ["perdida", "cancelada"].includes(row.resultado_comercial) ? "No elegida" : row.estado;
};

cotizacionesCompaniasRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const tablas = TABLAS_POR_ROL[req.user.role];
    if (!tablas) return sendError(res, 403, "No autorizado");

    const grupos = await Promise.all(
      tablas.map(async (tabla) => {
        const statusColumn = tabla === "ventas" ? "estado_venta" : "estado";
        const [rows] = await getPool().query(
          `SELECT c.*, v.asegurado, v.vendedor_nombre, v.usuario_propietario_id,
                  v.compania AS compania_gestion, v.resultado_comercial,
                  v.${statusColumn} AS status_gestion
           FROM cotizaciones_gestion c
           INNER JOIN ${tabla} v ON v.id = c.registro_id
           WHERE c.registro_tabla = ?`,
          [tabla],
        );
        return rows
          .filter(
            (row) =>
              !SOLO_PROPIAS.includes(tabla) || canViewRecord(req.user, row.usuario_propietario_id),
          )
          .map((row) => ({
            id: row.id,
            registroId: row.registro_id,
            linea: GESTIONES_ISSA[tabla].linea,
            asegurado: row.asegurado,
            vendedor: row.vendedor_nombre ?? "",
            statusGestion: row.status_gestion,
            compania: row.compania,
            producto: row.producto ?? "",
            tipoCotizacion: row.tipo_cotizacion ?? null,
            moneda: row.moneda,
            sumaAsegurada: row.suma_asegurada != null ? Number(row.suma_asegurada) : null,
            prima: row.prima != null ? Number(row.prima) : null,
            fechaCotizacion: iso(row.fecha_cotizacion),
            estado: estadoEfectivo(row),
          }));
      }),
    );

    res.json(
      grupos.flat().sort((a, b) => b.fechaCotizacion.localeCompare(a.fechaCotizacion)),
    );
  }),
);
