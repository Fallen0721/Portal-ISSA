# Gestión Comercial — Portal FIA (Salud / Vida / Viaje)

Documentación del módulo FIA: Dashboard y Gestión Comercial para el rol `fia`,
construido reutilizando el patrón del módulo comercial existente (ver
[`gestion-comercial-personas-danos.md`](./gestion-comercial-personas-danos.md),
que documenta el mismo patrón aplicado a Personas/Daños).

> **Decisión de arquitectura.** FIA tiene equipo y visibilidad **totalmente
> aislados** de `personas`/`daños`/`comercial`: rol propio (`fia`), tablas
> propias (`ventas_fia_salud`, `ventas_fia_vida`, `ventas_fia_viaje`) y
> catálogos con su propia dimensión de línea. Es una sección nueva dentro del
> mismo Portal ISSA (mismo login, mismo sidebar, misma identidad visual) — no
> un portal/deploy separado.

---

## 1. Mapa de áreas y líneas

| Sub-línea  | Ruta         | Tabla              | `area` de status | `area` de producto |
|------------|--------------|--------------------|-------------------|--------------------|
| FIA Salud  | `/fia/salud` | `ventas_fia_salud` | `fia`             | `fia_salud`        |
| FIA Vida   | `/fia/vida`  | `ventas_fia_vida`  | `fia`             | `fia_vida`         |
| FIA Viaje  | `/fia/viaje` | `ventas_fia_viaje` | `fia_viaje`       | `fia_viaje`        |

Salud y Vida comparten área de status `fia` (pipeline idéntico de 5 etapas,
igual que hoy `personas` cubre Vida+Salud con una sola área) pero mantienen
áreas de **producto** separadas porque sus catálogos de compañía/plan
difieren. Viaje tiene su propia área de status (`fia_viaje`, pipeline de 3
etapas: sin Documentación ni Compañía).

---

## 2. Base de datos (`server/db.mjs`)

### Tablas de gestión
`ventas_fia_salud`, `ventas_fia_vida`, `ventas_fia_viaje` comparten la forma
canónica de `ventas_vida`/`ventas_salud`/`ventas_generales` **sin** los campos
de compat `ramo`/`agente`/`alianza*`/`oficial_negocios` (FIA no los usa), más
columnas propias:

| Tabla | Columnas propias |
|---|---|
| `ventas_fia_salud` | `deducible` (DECIMAL), `fecha_renovacion` (DATETIME) |
| `ventas_fia_vida` | `fecha_renovacion` (DATETIME), `producto_detalle` (VARCHAR — Índice o Plazo, según el producto elegido) |
| `ventas_fia_viaje` | `tipo_poliza`, `destino` (VARCHAR), `fecha_salida`, `fecha_regreso` (DATETIME), `cantidad_viajeros` (INT) |

Las 3 tablas + sus bitácoras (`bitacora_fia_salud/vida/viaje`) se crean tanto
en `schemaStatements` (bootstrap de instalaciones nuevas) como directo en
`runMigrations()` (para que un entorno productivo con
`DB_BOOTSTRAP_ENABLED=false` también las reciba al desplegar). De paso se
corrigió un gap heredado: `bitacora_generales/salud/vida` (de Personas/Daños)
solo existían en un script suelto
(`database/migrations/2026-07-20_bitacora_gestiones.sql`); ahora también se
crean en `runMigrations()`.

### Catálogos extendidos
- `catalogo_companias` gana columna `area` (mismo patrón CSV que ya tenía
  `catalogo_productos.area`) — NULL/vacío = visible en todas las líneas (sin
  regresión para lo existente).
- `catalogo_productos` gana columna `compania` (nullable) para que el "Plan"
  se pueda amarrar a una aseguradora específica (pedido explícito del docx de
  requerimientos: "Plan — déjame en opciones para ponerlos manualmente por
  compañía").

### Status/pipeline — **sí se siembra** (a diferencia de Productos/Compañías,
que quedan sin seed para que el gerente los cargue)
21+ estados para `fia` (5 etapas: Cotización → Documentación → Compañía →
Emisión → Final) y 12 para `fia_viaje` (3 etapas: Cotización → Emisión →
Final), tomados literalmente de `PORTAL INTERNO FIA.docx`.

---

## 3. Backend (`server/routes/`)

### `gestion-factory.mjs` — generalizado, no se creó una segunda fábrica
`createGestionRouter({ tableName, area, allowedRoles, bitacoraTable, extraColumns, includeLegacyFields })`:
- `extraColumns`: lista de `{ column, bodyKey, type: "string"|"number"|"date" }`
  que se agregan dinámicamente al INSERT/UPDATE y al mapeo de la fila —
  mecanismo que usan las 3 rutas FIA para sus campos propios.
- `includeLegacyFields: false` (usado por FIA) omite `ramo`/`agente`/`alianza*`/
  `oficial_negocios` del INSERT/UPDATE.
- Con los defaults (`extraColumns: []`, `includeLegacyFields: true`) el
  comportamiento de `ventas-vida`/`ventas-salud`/`ventas-generales` es
  idéntico al anterior (verificado con `node --check` + arranque real).

### Rutas nuevas
`ventas-fia-salud.mjs`, `ventas-fia-vida.mjs`, `ventas-fia-viaje.mjs` —
wrappers de ~15 líneas sobre la fábrica, `allowedRoles: ["admin", "fia"]`
(**sin** `gerente_comercial`, para respetar el aislamiento de datos pedido).

### Catálogos
- `productos.mjs`: `VALID_AREAS` += `fia_salud`, `fia_vida`, `fia_viaje`;
  soporte de `compania` en GET (combinable con `?area=`) y en POST/PUT.
- `companias.mjs`: soporte de `?area=` en GET (`NULL`/vacío = global) y de
  `areas` en POST/PUT; `resolveAreas` se extrajo a `helpers.mjs` para
  reusarla desde ambos catálogos.
- `statuses.mjs`: `VALID_AREAS` += `fia`, `fia_viaje`; el `DELETE` valida
  contra las tablas FIA correspondientes antes de borrar un status en uso.

### Permisos
`server/permissions.mjs`: rol `fia` agregado a `roles` y a `getPermissionMap`
(`dashboard: true`, resto de módulos en `false`, `permisos` igual que otros
roles). La autorización real de las rutas de gestión vive en `allowedRoles`
de la fábrica (no en `PermissionMap`, igual que personas/daños).

---

## 4. Frontend (`src/`)

### Modelo (`types/models.ts`)
`Gestion` gana campos opcionales `deducible`, `fechaRenovacion`,
`productoDetalle`, `tipoPoliza`, `destino`, `fechaSalida`, `fechaRegreso`,
`cantidadViajeros` (mismo patrón que `ramo?`/`agente?` — `undefined` en
personas/daños, no rompe nada). `AppRole`/`StatusArea` incluyen `"fia"` /
`"fia_viaje"`.

### Componentes compartidos (extendidos, no forkeados)
| Componente | Cambio |
|---|---|
| `GestionFormDrawer.tsx` | Nuevo prop opcional `lineaFia?: "salud"\|"vida"\|"viaje"`. Sin el prop, comportamiento idéntico al actual. Con él: Deducible + Fecha Renovación (salud), Fecha Renovación + detalle Índice/Plazo condicional al producto (vida), Tipo de Póliza/Destino/Fechas de viaje/Cantidad de viajeros sin Suma Asegurada ni Prima Planeada-Básica (viaje). Moneda fija a USD. Plan filtrado por compañía elegida (salud/viaje). |
| `GestionTable.tsx` | Sub-líneas condicionadas a la presencia de los campos nuevos (Deducible, Fecha Renovación, Destino) — invisibles en personas/daños porque esos campos son `undefined`. |
| `GestionModule.tsx` | Reenvía `lineaFia` sin cambiar su comportamiento por defecto. |

### Páginas y ruteo
- `pages/fia/FiaLayout.tsx` (análogo a `PersonasLayout.tsx`, 3 tabs).
- `pages/fia/GestionFiaSaludPage.tsx`, `GestionFiaVidaPage.tsx`,
  `GestionFiaViajePage.tsx` — wrappers de `GestionModule`.
- `routes/router.tsx`: `/fia` con `RequireAuth allowedRoles={["fia","admin"]}`.
- `components/layout/Sidebar.tsx`: entrada "Gestión FIA" (`roles: ["fia"]`).
- `services/auth.service.ts`: `getDefaultRouteForRole("fia") → "/fia/salud"`.

### Dashboard
- `components/dashboard/DashboardShared.tsx` (nuevo): `DateRangeFilter`,
  `DownloadSummaryButton`, `makePieOption`, `formatMonth`,
  `WorkflowPerformanceCharts` — extraídos de `DashboardPage.tsx` (antes
  privados al archivo) para que `FiaDashboard` los reuse sin duplicarlos ni
  crear un import circular.
- `pages/dashboard/FiaDashboard.tsx` (nuevo): toggle Salud/Vida/Viaje, KPIs
  (total, cerradas, cotizadas, pendientes, prima), tendencia mensual + pies de
  status/compañía/canal (mismo patrón que `PersonasDashboard`/`DañosDashboard`,
  implementado como componente propio en vez de forkear/tocar esos dos
  dashboards existentes — menor riesgo de regresión).
- `DashboardPage.tsx`: `role === "fia"` → `<FiaDashboard />`.
- **Fuera de alcance deliberado:** no se agregó un "Resumen Detallado" por
  sub-línea (al estilo `VidaDetailedSummary`) ni se agregó FIA como sección
  del `GerenteComercialDashboard` (ese manager no supervisa FIA por diseño
  del aislamiento pedido).

### Catálogos/Opciones (`OpcionesPage.tsx` y componentes genéricos)
- `CatalogSection`/`CatalogItemFormDrawer`: nuevo prop `areaRequired?`
  (default `true`) para que **Compañías** tenga área opcional (sin
  preselección forzada ni bloqueo de guardado) mientras **Productos** sigue
  exigiendo al menos una área, igual que antes.
- Nuevo prop `companiaOptions?` en ambos: habilita el selector "Compañía" en
  el formulario de Producto, visible solo cuando el producto tiene alguna
  área `fia_*` seleccionada (no aparece para comercial/vida/salud/daños).
- `StatusSection.tsx`: nuevas pestañas `fia` y `fia_viaje` en `AREA_TABS`.
- El gerente carga en `/opciones`: Compañías FIA (con su línea), Planes FIA
  por compañía, Status FIA (sembrado, pero editable/ampliable).

---

## 5. Fuera de alcance (esta fase)

- Cotizador FIA y cualquier otro módulo FIA distinto de Dashboard/Gestión
  Comercial.
- Rol `gerente_fia` o visibilidad de `gerente_comercial` sobre datos FIA.
- FIA como sección del `GerenteComercialDashboard`.
- Scoping por línea de `catalogo_tipos_gestion` y `catalogo_vendedores`
  (siguen catálogos globales).
- Importación/backfill de datos históricos.
- Notificaciones push/SSE específicas de FIA.

## 6. Verificación realizada

- `npx tsc -b` y `npm run build` — sin errores.
- `node --check` en todos los `.mjs` nuevos/modificados.
- Servidor levantado contra la base de datos real: migraciones corrieron sin
  error, tablas/columnas/bitácoras/status FIA confirmados por consulta directa
  (22 status en área `fia`, 12 en `fia_viaje`).
- INSERT/SELECT de prueba en `ventas_fia_salud`, `ventas_fia_viaje` y su FK de
  bitácora, dentro de una transacción con `ROLLBACK` (no quedaron datos de
  prueba persistidos).
- Rutas nuevas confirmadas registradas (responden, gated por `requireAuth`).
- **No verificado en vivo**: flujo autenticado end-to-end (login como usuario
  `fia`, crear/editar gestión desde la UI, revisar Dashboard) — no se
  contaba con credenciales de un usuario de prueba en este entorno y no se
  quiso crear una cuenta ni datos de prueba persistentes en la base de datos
  real del proyecto. Pendiente de que el equipo lo pruebe manualmente.

## 7. Próximos pasos sugeridos

1. Como `gerente_comercial`, cargar en Opciones: Compañías FIA (BUPA, BEST
   DOCTOR'S, VUMI, REDBRIDGE, AMERICAN FIDELITY, BMI) con su línea
   correspondiente, Planes por compañía, y revisar/ajustar el pipeline de
   Status sembrado si hace falta.
2. Crear un usuario con rol `fia` y probar el flujo completo: crear gestión
   en cada sub-línea, confirmar filtrado de Plan por Compañía, Prima
   Neta/Planeada+Básica según línea, autollenado de fecha de cierre, bitácora.
3. Confirmar que `personas`/`daños` siguen funcionando exactamente igual
   (regresión) — la fábrica generalizada mantiene su comportamiento con los
   parámetros por defecto, pero vale la pena una pasada manual.
