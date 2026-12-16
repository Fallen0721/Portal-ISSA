export type AppPortal = "issa" | "fia";

export const APP_PORTALS: AppPortal[] = ["issa", "fia"];

export const PORTAL_LABELS: Record<AppPortal, string> = {
  issa: "Portal ISSA",
  fia: "Portal FIA",
};

export type AppRole =
  | "admin"
  | "comercial"
  | "daños"
  | "personas"
  | "gerente_comercial"
  | "fia_admin"
  | "fia_gerente"
  | "fia_comercial";

export const APP_ROLES: AppRole[] = [
  "admin",
  "comercial",
  "daños",
  "personas",
  "gerente_comercial",
  "fia_admin",
  "fia_gerente",
  "fia_comercial",
];

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  comercial: "Comercial",
  daños: "Daños",
  personas: "Personas",
  gerente_comercial: "Gerente Comercial",
  fia_admin: "Admin FIA",
  fia_gerente: "Gerente FIA",
  fia_comercial: "Comercial FIA",
};

/** Roles que pertenecen a cada portal (para formularios y validación). */
export const ROLES_BY_PORTAL: Record<AppPortal, AppRole[]> = {
  issa: ["admin", "comercial", "daños", "personas", "gerente_comercial"],
  fia: ["fia_admin", "fia_gerente", "fia_comercial"],
};

/** Portal al que pertenece un rol. `admin` es global; se ancla a ISSA. */
export const portalForRole = (role: AppRole): AppPortal =>
  ROLES_BY_PORTAL.fia.includes(role) ? "fia" : "issa";

export interface AppUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: AppRole;
  portal: AppPortal;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  userId: string;
  role: AppRole;
  loginAt: string;
}

export interface CrudPermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface PermissionMap {
  dashboard: boolean;
  ventas: CrudPermission;
  cotizador_viaje: {
    view: boolean;
    create: boolean;
    edit: boolean;
    convert: boolean;
  };
  cotizador_vehiculo: {
    view: boolean;
    create: boolean;
    edit: boolean;
    delete: boolean;
    /** Gestionar las tasas del cotizador (crear/editar/eliminar). Solo admin. */
    manageRates: boolean;
  };
  permisos: CrudPermission;
  usuarios: CrudPermission;
  metas: { view: boolean; create: boolean; edit: boolean };
}

export interface CatalogItem {
  id: string;
  nombre: string;
  /** Lista de áreas a las que pertenece el producto (puede estar vacía). */
  areas: string[];
  /** Solo Productos (Plan): compañía específica a la que pertenece, o null si es genérico. */
  compania?: string | null;
  createdAt: string;
}

export type StatusGestionTipo = "prospecto" | "venta" | "gestion";
export type StatusArea = "comercial" | "personas" | "danos" | "fia" | "fia_viaje";
export type ResultadoComercial = "pendiente" | "ganada" | "perdida" | "cancelada";

export interface StatusGestion {
  id: string;
  tipo: StatusGestionTipo;
  area: StatusArea;
  etapa?: string | null;
  resultado: ResultadoComercial;
  marcaCotizacion: boolean;
  marcaIngresoCompania: boolean;
  esCierre: boolean;
  nombre: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatusGestionInput {
  tipo?: StatusGestionTipo;
  area?: StatusArea;
  etapa?: string | null;
  resultado?: ResultadoComercial;
  marcaCotizacion?: boolean;
  marcaIngresoCompania?: boolean;
  esCierre?: boolean;
  nombre: string;
}

export enum VentaStatus {
  PRIMER_CONTACTO_REALIZADO = "Primer contacto realizado",
  NO_CONTACTADO = "No contactado",
  NO_INTERESADO = "No interesado",
  CITA_PROGRAMADA = "Cita programada",
  COTIZACION_ENVIADA = "Cotización enviada",
  SEGUIMIENTO_COTIZACION = "Seguimiento de cotización",
  AJUSTES_COTIZACION = "Ajustes de cotización",
  INTERESADO_PENDIENTE_DECISION = "Interesado - pendiente decisión",
  NO_TOMADO_POR_CLIENTE = "No tomado por el cliente",
  SOLICITUD_EN_LLENADO = "Solicitud en llenado",
  DOCUMENTOS_PENDIENTES = "Documentos pendientes",
  EN_REVISION_INTERNA = "En revisión interna",
  INGRESADO_A_COMPANIA = "Ingresado a compañía",
  REQUERIMIENTOS_ADICIONALES = "Requerimientos adicionales (exámenes/documentos)",
  APROBADO_POR_COMPANIA = "Aprobado por la compañía",
  PAGO_PENDIENTE = "Pago pendiente",
  POLIZA_EMITIDA = "Póliza emitida",
  POLIZA_ENTREGADA = "Póliza entregada",
  NUEVO = "Nuevo",
  TRAMITE_CANCELADO_POR_COMPANIA = "Trámite cancelado por la compañía",
}

export type VentaStatusGroupKey =
  | "prospeccion"
  | "gestion_comercial"
  | "decision_cliente"
  | "proceso_emision"
  | "proceso_aseguradora"
  | "cierre"
  | "perdida";

export interface VentaStatusGroup {
  key: VentaStatusGroupKey;
  label: string;
  badgeClassName: string;
  statuses: string[];
}

export const VENTA_STATUS_GROUPS: VentaStatusGroup[] = [
  {
    key: "prospeccion",
    label: "Prospección",
    badgeClassName: "bg-yellow-100 text-yellow-800",
    statuses: [
      VentaStatus.PRIMER_CONTACTO_REALIZADO,
      VentaStatus.NO_CONTACTADO,
    ],
  },
  {
    key: "gestion_comercial",
    label: "Gestión comercial",
    badgeClassName: "bg-blue-100 text-blue-800",
    statuses: [
      VentaStatus.CITA_PROGRAMADA,
      VentaStatus.COTIZACION_ENVIADA,
      VentaStatus.SEGUIMIENTO_COTIZACION,
      VentaStatus.AJUSTES_COTIZACION,
    ],
  },
  {
    key: "decision_cliente",
    label: "Decisión del cliente",
    badgeClassName: "bg-violet-100 text-violet-800",
    statuses: [
      VentaStatus.INTERESADO_PENDIENTE_DECISION,
    ],
  },
  {
    key: "proceso_emision",
    label: "Proceso de emisión",
    badgeClassName: "bg-emerald-100 text-emerald-800",
    statuses: [
      VentaStatus.SOLICITUD_EN_LLENADO,
      VentaStatus.DOCUMENTOS_PENDIENTES,
      VentaStatus.EN_REVISION_INTERNA,
      VentaStatus.INGRESADO_A_COMPANIA,
    ],
  },
  {
    key: "proceso_aseguradora",
    label: "Proceso aseguradora",
    badgeClassName: "bg-orange-100 text-orange-800",
    statuses: [
      VentaStatus.REQUERIMIENTOS_ADICIONALES,
      VentaStatus.APROBADO_POR_COMPANIA,
      VentaStatus.PAGO_PENDIENTE,
    ],
  },
  {
    key: "cierre",
    label: "Cierre",
    badgeClassName: "bg-amber-100 text-amber-900",
    statuses: [
      VentaStatus.POLIZA_EMITIDA,
      VentaStatus.POLIZA_ENTREGADA,
      VentaStatus.NUEVO,
    ],
  },
  {
    key: "perdida",
    label: "Pérdida / cancelación",
    badgeClassName: "bg-rose-100 text-rose-800",
    statuses: [
      VentaStatus.NO_INTERESADO,
      VentaStatus.NO_TOMADO_POR_CLIENTE,
      VentaStatus.TRAMITE_CANCELADO_POR_COMPANIA,
    ],
  },
];

export const VENTA_STATUS_GROUP_BY_STATUS = Object.freeze(
  VENTA_STATUS_GROUPS.reduce<Record<string, VentaStatusGroup>>(
    (accumulator, group) => {
      group.statuses.forEach((status) => {
        accumulator[status] = group;
      });
      return accumulator;
    },
    {} as Record<string, VentaStatusGroup>,
  ),
);

export const VENTA_PERDIDA_STATUSES: string[] = [
  VentaStatus.NO_INTERESADO,
  VentaStatus.NO_TOMADO_POR_CLIENTE,
  VentaStatus.TRAMITE_CANCELADO_POR_COMPANIA,
];

export const VENTA_PRE_CIERRE_STATUSES: string[] = [
  VentaStatus.POLIZA_EMITIDA,
  VentaStatus.POLIZA_ENTREGADA,
];

export const VENTA_CIERRE_TOTAL_STATUSES: string[] = [VentaStatus.NUEVO];

export const VENTA_ACTIVE_PIPELINE_STATUSES: string[] = Object.values(
  VentaStatus,
).filter(
  (status) =>
    !VENTA_PERDIDA_STATUSES.includes(status) &&
    !VENTA_CIERRE_TOTAL_STATUSES.includes(status),
);

export enum Canal {
  VENTA_DIRECTA = "VENTA DIRECTA",
  REFERIDOS = "REFERIDOS",
  REDES_SOCIALES = "REDES SOCIALES",
  VENTA_CRUZADA = "VENTA CRUZADA",
  FUSIONA2 = "Fusiona2",
}

export type CurrencyCode = "L" | "$";
export type RecordSource = "manual" | "cotizacion";
export type CompensationPlan =
  | "none"
  | "fusiona2_lempiras_estandar"
  | "vida_universal_directa_cruzada_usd";

export const COMPENSATION_PLAN_LABELS: Record<CompensationPlan, string> = {
  none: "Sin plan",
  fusiona2_lempiras_estandar: "Fusiona2 estándar (L)",
  vida_universal_directa_cruzada_usd: "Vida Universal Directa/Cruzada (USD)",
};

export interface Venta {
  id: string;
  no: string;
  fechaIngreso: string;
  fechaVigencia?: string | null;
  fechaCierre?: string | null;
  fechaCotizacion?: string | null;
  fechaIngresoCompania?: string | null;
  resultadoComercial: ResultadoComercial;
  motivoPerdida?: string | null;
  motivoCancelacion?: string | null;
  diasProceso: number;
  asegurado: string;
  tipo: string;
  producto: string;
  compania: string;
  status: string;
  moneda: CurrencyCode;
  sumaAsegurada: number;
  primaNetaAnual: number;
  canal: Canal;
  alianza?: string;
  /** Detalle de alianza (solo canal Fusiona2): procedencia, ej. "Grupo Q". */
  alianzaOrigen?: string | null;
  /** Detalle de alianza (solo canal Fusiona2): ubicación. */
  alianzaUbicacion?: string | null;
  /** Detalle de alianza (solo canal Fusiona2): tipo de alianza. */
  alianzaTipo?: AlianzaTipo | null;
  vendedor: string;
  ownerUserId: string;
  observaciones?: string;
  source?: RecordSource;
  cotizacionId?: string;
  compensationPlan?: CompensationPlan;
  primaBasicaCompensable?: number | null;
}

export interface VentaMutationInput
  extends Omit<Venta, "id" | "ownerUserId" | "vendedor"> {
  ownerUserId?: string;
  vendedor?: string;
}

export interface EntradaBitacora {
  id: string;
  ventaId: string;
  usuarioId: string | null;
  nombreUsuario: string | null;
  tipo: "estado" | "actividad" | "cotizacion";
  contenido: string;
  datosExtra?: { de?: string; a?: string; tipoEstado?: "prospecto" | "venta" | null } | null;
  fechaInicio: string | null;
  fechaFinAprox: string | null;
  finalizada: boolean;
  finalizadaEn: string | null;
  creadoEn: string;
}

// Bitácora genérica de gestión (Riesgos Generales, Vida, Salud). Análoga a
// EntradaBitacora pero referenciando el registro por `registroId`.
export interface EntradaBitacoraGestion {
  id: string;
  registroId: string;
  usuarioId: string | null;
  nombreUsuario: string | null;
  tipo: "estado" | "actividad" | "cotizacion";
  contenido: string;
  datosExtra?: { de?: string; a?: string } | null;
  fechaInicio: string | null;
  fechaFinAprox: string | null;
  finalizada: boolean;
  finalizadaEn: string | null;
  creadoEn: string;
}

export enum PermisoTipo {
  PERMISO = "PERMISO",
  VACACIONES = "VACACIONES",
  INCAPACIDAD = "INCAPACIDAD",
  OTRO = "OTRO",
}

export enum PermisoStatus {
  SOLICITADO = "SOLICITADO",
  APROBADO = "APROBADO",
  RECHAZADO = "RECHAZADO",
  CANCELADO = "CANCELADO",
}

export const PERMISO_STATUS_LABELS: Record<PermisoStatus, string> = {
  [PermisoStatus.SOLICITADO]: "Solicitado",
  [PermisoStatus.APROBADO]: "Aprobado",
  [PermisoStatus.RECHAZADO]: "Rechazado",
  [PermisoStatus.CANCELADO]: "Cancelado",
};

export const PERMISO_TIPO_LABELS: Record<PermisoTipo, string> = {
  [PermisoTipo.PERMISO]: "Permiso",
  [PermisoTipo.VACACIONES]: "Vacaciones",
  [PermisoTipo.INCAPACIDAD]: "Incapacidad",
  [PermisoTipo.OTRO]: "Otro",
};

export interface PermisoLaboral {
  id: string;
  empleado: string;
  departamento?: string;
  tipo: PermisoTipo;
  fechaInicio: string;
  fechaFin: string;
  dias: number;
  motivo: string;
  status: PermisoStatus;
  observaciones?: string;
  creadoEn: string;
  ownerUserId?: string;
}

export type PermisoMutationInput = Omit<PermisoLaboral, "id" | "creadoEn">;

export interface DateRange {
  from: string | null;
  to: string | null;
}

export interface GlobalFiltersState {
  search: string;
  dateRange: DateRange;
}

export type QuoteStep = 1 | 2 | 3;
export type PlanId = "estudiantil" | "empresarial" | "personal";
export type TravelerType = "adulto" | "nino";
export type InsuranceProvider = "VUMI" | "BMI" | "RedBridge";
export type CotizacionStatus =
  | "borrador"
  | "cotizada"
  | "en_seguimiento"
  | "convertida"
  | "descartada";

export interface Traveler {
  id: number;
  type: TravelerType;
}

export interface CotizacionFormData {
  quoteDate: string;
  fullName: string;
  birthDate: string;
  email: string;
  departureDate: string;
  returnDate: string;
  destination: string;
  phone: string;
  travelersCount: number;
  travelers: Traveler[];
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  dailyRate: number;
  shortDescription: string;
  benefits: string[];
}

export interface InsuranceOption {
  id: string;
  provider: InsuranceProvider;
  productName: string;
  coverageMedical: number;
  coverageBaggage: number;
  coverageCancellation: number;
  deductible: number;
  factor: number;
  highlight?: string;
  benefits: string[];
}

export interface ComputedQuote extends InsuranceOption {
  price: number;
  previousPrice: number;
  savings: number;
}

export interface Cotizacion {
  id: string;
  ownerUserId: string;
  status: CotizacionStatus;
  formData: CotizacionFormData;
  selectedPlanId: PlanId;
  quotes: ComputedQuote[];
  recommendedQuoteId?: string;
  createdAt: string;
  updatedAt: string;
  convertedVentaId?: string;
}

export interface CotizacionDraft {
  ownerUserId: string;
  step: QuoteStep;
  formData: CotizacionFormData;
  selectedPlanId: PlanId | "";
  updatedAt: string;
  currentQuoteId?: string;
}

export interface ClienteLite {
  id: string;
  email: string;
  phone: string;
  name: string;
  lastActivityAt: string;
  quoteIds: string[];
  ventaIds: string[];
}

export interface UserMutationInput {
  username: string;
  name: string;
  email: string;
  role: AppRole;
  portal: AppPortal;
  password?: string;
  isActive: boolean;
}

export type MetaTipo =
  // ISSA
  | "fusiona2_l"
  | "directa_cruzada_l"
  | "directa_cruzada_usd"
  // FIA (sub-línea × canal) — ver src/services/metasFia.service.ts
  | "fia_vida_directa"
  | "fia_vida_alianzas"
  | "fia_salud_directa"
  | "fia_salud_alianzas"
  | "fia_viaje_directa"
  | "fia_viaje_alianzas";

export const META_TIPO_LABELS: Record<MetaTipo, string> = {
  fusiona2_l: "Canal Fusiona2 (Lempiras)",
  directa_cruzada_l: "Canal Directo/Cruzada (Lempiras)",
  directa_cruzada_usd: "Canal Directo/Cruzada (USD)",
  fia_vida_directa: "FIA Vida · Directa/Cruzada",
  fia_vida_alianzas: "FIA Vida · Alianzas Estratégicas",
  fia_salud_directa: "FIA Salud · Directa/Cruzada",
  fia_salud_alianzas: "FIA Salud · Alianzas Estratégicas",
  fia_viaje_directa: "FIA Viaje · Directa/Cruzada",
  fia_viaje_alianzas: "FIA Viaje · Alianzas Estratégicas",
};

export const ISSA_META_TIPOS: MetaTipo[] = [
  "fusiona2_l",
  "directa_cruzada_l",
  "directa_cruzada_usd",
];

/** @deprecated usar ISSA_META_TIPOS */
export const ALL_META_TIPOS = ISSA_META_TIPOS;

export const FIA_META_TIPOS: MetaTipo[] = [
  "fia_vida_directa",
  "fia_vida_alianzas",
  "fia_salud_directa",
  "fia_salud_alianzas",
  "fia_viaje_directa",
  "fia_viaje_alianzas",
];

export interface MetaMensual {
  id: string;
  vendedorId: string;
  mes: number;
  año: number;
  tipo: MetaTipo;
  manualPercentage?: number | null;
  manualValue?: number | null;
}

export enum VentaVidaStatus {
  INGRESADA = "Ingresada",
  APROBADA = "Aprobada",
  NUEVA = "Nueva",
  TCC = "TCC",
  NT = "NT",
  ASIGNACION = "Asignacion",
}

export enum CanalVida {
  FUSIONA2 = "Fusiona2",
  VENTA_CRUZADA = "Venta Cruzada",
  VENTA_DIRECTA = "Venta Directa",
  REDES_SOCIALES = "Redes Sociales",
  AGENTE_EXTERNO = "Agente Externo",
  REFERIDO = "Referido",
  OFICINA_ISSA = "Oficina / Issa",
}

export const COMPANIAS_VIDA = [
  "PALIG",
  "DAVIVIENDA",
  "MAPFRE",
  "FICOHSA",
  "LAFISE",
  "ATLANTIDA",
  "SEGUROS DEL PAIS",
  "CONTINENTAL",
  "CREFISA",
] as const;

export type GestionArea = "personas" | "danos" | "fia";
export type GestionLinea = "vida" | "salud" | "generales" | "viaje";

// Modelo unificado de gestión usado por los módulos Vida, Salud (Personas),
// Riesgos Generales (Daños) y FIA (Salud, Vida, Viaje). Las tablas comparten
// esta forma; los campos al final son opcionales porque solo aplican a
// algunas líneas (undefined en las demás).
export interface Gestion {
  id: string;
  no: string | null;
  fechaIngreso: string;
  fechaVigencia?: string | null;
  fechaCierre?: string | null;
  fechaCotizacion?: string | null;
  fechaIngresoCompania?: string | null;
  resultadoComercial: ResultadoComercial;
  motivoPerdida?: string | null;
  motivoCancelacion?: string | null;
  asegurado: string;
  tipo: string;
  tipoGestion?: string;
  producto: string;
  ramo?: string;
  compania: string;
  status: string;
  moneda: CurrencyCode;
  sumaAsegurada: number;
  primaNeta?: number | null;
  primaPlaneada: number;
  primaBasica?: number | null;
  creadoPor: string;
  vendedor: string;
  agente?: string | null;
  alianza?: string | null;
  /** Detalle de alianza (solo canal Fusiona2): procedencia, ej. "Grupo Q". */
  alianzaOrigen?: string | null;
  /** Detalle de alianza (solo canal Fusiona2): ubicación. */
  alianzaUbicacion?: string | null;
  /** Detalle de alianza (solo canal Fusiona2): tipo de alianza. */
  alianzaTipo?: AlianzaTipo | null;
  oficialNegocios?: string;
  canal: string;
  ownerUserId: string;
  observaciones?: string;
  /** FIA Salud. */
  deducible?: number | null;
  /** FIA Salud / Vida. */
  fechaRenovacion?: string | null;
  /** FIA Vida: índice (NASDAQ/S&P 500) o plazo (años), según el producto elegido. */
  productoDetalle?: string | null;
  /** FIA Viaje: "Por viaje" | "Anual multiviajes". */
  tipoPoliza?: string | null;
  /** FIA Viaje. */
  destino?: string | null;
  fechaSalida?: string | null;
  fechaRegreso?: string | null;
  cantidadViajeros?: number | null;
}

export type AlianzaTipo =
  | "banca"
  | "bancaauto"
  | "auto"
  | "inmobiliaria"
  | "medico";

export const ALIANZA_TIPO_OPTIONS: { value: AlianzaTipo; label: string }[] = [
  { value: "banca", label: "Banca" },
  { value: "bancaauto", label: "Banca Auto" },
  { value: "auto", label: "Auto" },
  { value: "inmobiliaria", label: "Inmobiliaria" },
  { value: "medico", label: "Médico" },
];

export interface GestionMutationInput
  extends Omit<Gestion, "id" | "ownerUserId" | "creadoPor" | "vendedor"> {
  ownerUserId?: string;
  vendedor?: string;
}

// Alias retrocompatibles: el dashboard y los summaries siguen tipando contra
// VentaVida / VentaSalud, que ahora son el modelo unificado.
export type VentaVida = Gestion;
export type VentaSalud = Gestion;
export type VentaGenerales = Gestion;
export type VentaVidaMutationInput = GestionMutationInput;
export type VentaSaludMutationInput = GestionMutationInput;
export type VentaGeneralesMutationInput = GestionMutationInput;

export const COMPANIAS_SALUD = [
  "PALIG",
  "MAPFRE",
  "LAFISE",
  "DAVIVIENDA",
  "ATLANTIDA",
  "CREFISA",
  "FICOHSA",
  "SEGUROS DEL PAIS",
  "CONTINENTAL",
] as const;

export interface MetaMensualInput {
  vendedorId: string;
  mes: number;
  año: number;
  tipo: MetaTipo;
  manualPercentage?: number | null;
  manualValue?: number | null;
}

// ── Cotizaciones por compañía dentro de una gestión (Portal ISSA) ──────────
// "Rechazada" solo se usa en FIA; ISSA separa "No elegida" (el cliente prefirió
// otra) de "Declinada por la compañía".
export type CotizacionEstado =
  | "Solicitada"
  | "En revisión interna"
  | "Enviada al cliente"
  | "Aceptada"
  | "No elegida"
  | "Declinada por la compañía"
  | "Rechazada";

/** Una cotización con los datos de su gestión (reporte por compañía, ISSA). */
export interface CotizacionCompania {
  id: string;
  registroId: string;
  linea: string;
  asegurado: string;
  vendedor: string;
  statusGestion: string;
  compania: string;
  producto: string;
  tipoCotizacion: string | null;
  moneda: CurrencyCode;
  sumaAsegurada: number | null;
  prima: number | null;
  fechaCotizacion: string;
  estado: CotizacionEstado;
}

export interface CotizacionGestion {
  id: string;
  registroId: string;
  tipoCotizacion: string | null;
  compania: string;
  producto: string | null;
  moneda: CurrencyCode;
  sumaAsegurada: number | null;
  prima: number | null;
  fechaCotizacion: string;
  estado: CotizacionEstado;
  /** Compañía elegida para cerrar la gestión. */
  elegida: boolean;
  /** Bloqueada porque se eligió otra compañía. */
  bloqueada: boolean;
  observaciones: string | null;
  usuarioId: string | null;
  nombreUsuario: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface CotizacionGestionInput {
  tipoCotizacion?: string | null;
  compania: string;
  producto?: string | null;
  moneda: CurrencyCode;
  sumaAsegurada?: number | null;
  prima?: number | null;
  fechaCotizacion?: string | null;
  estado?: CotizacionEstado;
  observaciones?: string | null;
}
