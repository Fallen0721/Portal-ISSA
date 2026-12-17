import type { AppUser, Prospecto, ProspectoContacto, ProspectoLinea } from "../types/models";
import type { StatusGlyphKind, StatusTone } from "../components/ui/StatusText";
import { todayKey, toDateKey } from "./dates";
import { can } from "./permissions";

export const ESTADOS_CONTACTO: ProspectoContacto[] = [
  "Nuevo",
  "Contactado",
  "Cita programada",
  "Presentación realizada",
];

interface LineaInfo {
  value: ProspectoLinea;
  label: string;
  /** Área de los catálogos de productos y compañías; Comercial los usa todos. */
  catalogArea?: string;
  /** Tipos con que se abre la gestión. */
  tipos: string[];
}

export const LINEAS: LineaInfo[] = [
  { value: "ventas", label: "Comercial", tipos: ["Nueva", "Renovacion", "Inclusion", "Asignacion"] },
  { value: "ventas_vida", label: "Vida", catalogArea: "vida", tipos: ["Individual", "Corporativo"] },
  { value: "ventas_salud", label: "Salud", catalogArea: "salud", tipos: ["Individual", "Corporativo"] },
  {
    value: "ventas_generales",
    label: "Riesgos Generales",
    catalogArea: "daños",
    tipos: ["Individual", "Corporativo"],
  },
];

export const lineaInfo = (linea: ProspectoLinea) =>
  LINEAS.find((item) => item.value === linea) ?? LINEAS[0];
export const lineaLabel = (linea: ProspectoLinea) => lineaInfo(linea).label;

/** Líneas donde el usuario puede abrir gestiones. */
export const lineasParaConvertir = (user: AppUser) =>
  LINEAS.filter((linea) => can(user, linea.value, "editar"));

/** Su avance ya se lleva en gestiones (si la única se eliminó, vuelve a ser prospecto). */
export const tieneGestion = (prospecto: Prospecto) =>
  prospecto.estado === "Convertido" && prospecto.gestiones.length > 0;

/** Sigue en manos de alguien: ni en gestión ni perdido, o enviado y sin atender. */
export const estaAbierto = (prospecto: Prospecto) =>
  prospecto.envioPendiente || (!tieneGestion(prospecto) && prospecto.estado !== "Perdido");

export const prospectoMark = (
  prospecto: Pick<Prospecto, "estado">,
): { kind: StatusGlyphKind; tone: StatusTone } => {
  switch (prospecto.estado) {
    case "Convertido":
      return { kind: "full", tone: "positive" };
    case "Perdido":
      return { kind: "square", tone: "negative" };
    case "Nuevo":
      return { kind: "empty", tone: "neutral" };
    default:
      return { kind: "half", tone: "info" };
  }
};

/** Día en que vence la próxima acción ("YYYY-MM-DD"), si el prospecto sigue abierto. */
const vence = (prospecto: Prospecto) =>
  estaAbierto(prospecto) && prospecto.proximaAccion?.fecha
    ? toDateKey(prospecto.proximaAccion.fecha)
    : null;

export const accionVencida = (prospecto: Prospecto) => {
  const dia = vence(prospecto);
  return dia !== null && dia < todayKey();
};

/**
 * Orden de trabajo: primero lo que vence antes (lo atrasado queda arriba),
 * luego lo enviado al área sin atender y, al final, lo más reciente.
 */
export const ordenarPorSeguimiento = (prospectos: Prospecto[]) =>
  [...prospectos].sort((a, b) => {
    const venceA = vence(a);
    const venceB = vence(b);
    if (venceA !== venceB) {
      if (!venceA) return 1;
      if (!venceB) return -1;
      return venceA.localeCompare(venceB);
    }
    return (
      Number(b.envioPendiente) - Number(a.envioPendiente) ||
      b.fechaIngreso.localeCompare(a.fechaIngreso)
    );
  });

const soloDigitos = (value: string) => value.replace(/\D/g, "");
const sinAcentos = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Busca por nombre (con o sin acentos), correo o teléfono (con o sin guiones). */
export const coincideBusqueda = (prospecto: Prospecto, busqueda: string) => {
  const texto = sinAcentos(busqueda.trim());
  if (!texto) return true;
  const digitos = soloDigitos(texto);
  return (
    [prospecto.nombre, prospecto.correo, prospecto.vendedor, prospecto.productoInteres].some(
      (campo) => campo && sinAcentos(campo).includes(texto),
    ) ||
    (digitos.length >= 3 &&
      digitos.length >= texto.replace(/\s/g, "").length - 3 &&
      soloDigitos(prospecto.telefono).includes(digitos))
  );
};
