// Detección de prospectos duplicados (Portal ISSA). Compara teléfono, correo y
// nombre contra los prospectos registrados y, por nombre, contra los asegurados
// de las gestiones. Es sensible a propósito: prefiere avisar de más.

// ── Teléfonos ───────────────────────────────────────────────────────────────

const PREFIJO_HN = "504";
const MIN_DIGITOS = 8;
const MAX_DIGITOS = 15;

/** Números de un campo ("9999-8888 / +504 2233-4455"), solo dígitos y sin 504. */
export const normalizarTelefonos = (valor) =>
  String(valor ?? "")
    .split(/[/,;|]|\s+[yo]\s+/i)
    .map((parte) => {
      let digitos = parte.replace(/ext.*$/i, "").replace(/\D/g, "").replace(/^00/, "");
      if (digitos.length === 11 && digitos.startsWith(PREFIJO_HN)) digitos = digitos.slice(3);
      return digitos;
    })
    .filter(Boolean);

export const telefonoValido = (valor) => {
  const numeros = normalizarTelefonos(valor);
  return (
    numeros.length > 0 &&
    numeros.every((n) => n.length >= MIN_DIGITOS && n.length <= MAX_DIGITOS && !/^(\d)\1+$/.test(n))
  );
};

// ── Nombres ─────────────────────────────────────────────────────────────────

// Partículas, tratamientos y formas societarias: no distinguen a nadie.
const IGNORADAS = new Set(
  "de del la las el los y e san santa sr sra srta don dona lic licda ing dr dra abg sa s a srl rl cv c v ltda cia inc corp"
    .split(" "),
);

const sinAcentos = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Letras que suenan igual y se escriben distinto: González/Gonzales,
// Yessenia/Yesenia, Vásquez/Basques, Hernández/Ernandez.
const fonetica = (palabra) =>
  palabra
    .replace(/ch/g, "#")
    .replace(/h/g, "")
    .replace(/#/g, "ch")
    .replace(/v/g, "b")
    .replace(/z/g, "s")
    .replace(/c(?=[ei])/g, "s")
    .replace(/qu(?=[ei])/g, "k")
    .replace(/c(?!h)/g, "k")
    .replace(/ll/g, "i")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");

const palabrasDe = (valor) => sinAcentos(valor).split(/[^a-z0-9]+/).filter(Boolean);

export const normalizarNombre = (valor) => {
  const todas = palabrasDe(valor);
  const utiles = todas.filter((palabra) => !IGNORADAS.has(palabra));
  return {
    palabras: (utiles.length ? utiles : todas).map(fonetica),
    junto: fonetica(todas.join("")),
  };
};

/** Distancia de edición con trasposición de letras vecinas. */
const distancia = (a, b) => {
  if (a === b) return 0;
  const filas = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) filas[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      filas[i][j] = Math.min(
        filas[i - 1][j] + 1,
        filas[i][j - 1] + 1,
        filas[i - 1][j - 1] + costo,
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
          ? filas[i - 2][j - 2] + 1
          : Infinity,
      );
    }
  }
  return filas[a.length][b.length];
};

const palabrasIguales = (a, b) => {
  if (a === b) return true;
  // Inicial: "J. Pérez" y "Juan Pérez".
  if (a.length === 1 || b.length === 1) return a[0] === b[0];
  const largo = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > 2 || largo < 4) return false;
  return distancia(a, b) <= (largo >= 8 ? 2 : 1);
};

/** "igual", "parecido" o null, sin importar el orden de las palabras. */
export const compararNombres = (a, b) => {
  if (a.palabras.length === 0 || b.palabras.length === 0) return null;
  if (a.junto === b.junto) return "igual";

  const [corto, largo] =
    a.palabras.length <= b.palabras.length ? [a.palabras, b.palabras] : [b.palabras, a.palabras];
  const libres = [...largo];
  let comunes = 0;
  let exactas = 0;
  // Primero las idénticas, para que una parecida no ocupe su lugar.
  const pendientes = corto.filter((palabra) => {
    const i = libres.indexOf(palabra);
    if (i < 0) return true;
    libres.splice(i, 1);
    comunes += 1;
    if (palabra.length > 1) exactas += 1;
    return false;
  });
  for (const palabra of pendientes) {
    const i = libres.findIndex((otra) => palabrasIguales(palabra, otra));
    if (i < 0) continue;
    libres.splice(i, 1);
    comunes += 1;
  }

  if (comunes === corto.length && corto.length === largo.length && exactas === comunes) return "igual";
  // Una sola palabra en común ("María") no dice nada frente a un nombre completo.
  if (corto.length === 1) {
    return largo.length === 1 && comunes === 1 && corto[0].length > 1 ? "parecido" : null;
  }
  if (comunes >= 2 && comunes / corto.length >= 0.75) return "parecido";
  // Palabras pegadas o separadas: "De la Cruz" y "Delacruz".
  const total = Math.max(a.junto.length, b.junto.length);
  if (total >= 8 && distancia(a.junto, b.junto) / total <= 0.15) return "parecido";
  return null;
};

// ── Evaluación ──────────────────────────────────────────────────────────────

export const prepararContacto = ({ nombre, telefono, correo }) => ({
  nombre: normalizarNombre(nombre),
  telefonos: normalizarTelefonos(telefono).filter((n) => n.length >= MIN_DIGITOS),
  correo: sinAcentos(correo).trim(),
});

const compararTelefonos = (a, b) => {
  if (a.some((n) => b.includes(n))) return "igual";
  return a.some((n) => b.some((m) => Math.abs(n.length - m.length) <= 1 && distancia(n, m) === 1))
    ? "parecido"
    : null;
};

/**
 * Coincidencia entre dos contactos ya preparados, o null. `seguro` = es la
 * misma persona casi con certeza (mismo teléfono o correo y nombre parecido).
 */
export const compararContactos = (a, b) => {
  const nombre = compararNombres(a.nombre, b.nombre);
  const telefono = compararTelefonos(a.telefonos, b.telefonos);
  const correo = Boolean(a.correo) && a.correo === b.correo;
  if (!nombre && !telefono && !correo) return null;

  const motivos = [];
  if (telefono === "igual") motivos.push("Mismo teléfono");
  if (telefono === "parecido") motivos.push("Teléfono casi igual");
  if (correo) motivos.push("Mismo correo");
  if (nombre === "igual") motivos.push("Mismo nombre");
  if (nombre === "parecido") motivos.push("Nombre parecido");

  return {
    motivos,
    seguro: Boolean(nombre) && (telefono === "igual" || correo),
    peso:
      (telefono === "igual" ? 4 : telefono ? 2 : 0) +
      (correo ? 4 : 0) +
      (nombre === "igual" ? 3 : nombre ? 1 : 0),
  };
};
