// Catálogos de la agenda que usan tanto el servidor como los componentes de
// cliente. Sin dependencias de BD para poder importarse desde ambos lados.

// El color se guarda como clave de la paleta ("verde") o como hex propio
// ("#ff8800"), así que todo se pinta con estilos en línea a partir del hex.
export const COLORES_AGENDA = [
  { key: "indigo", label: "Índigo", hex: "#6366f1" },
  { key: "azul", label: "Azul", hex: "#0ea5e9" },
  { key: "verde", label: "Verde", hex: "#10b981" },
  { key: "ambar", label: "Ámbar", hex: "#f59e0b" },
  { key: "rojo", label: "Rojo", hex: "#f43f5e" },
  { key: "morado", label: "Morado", hex: "#8b5cf6" },
  { key: "rosa", label: "Rosa", hex: "#ec4899" },
  { key: "gris", label: "Gris", hex: "#94a3b8" },
] as const;

export type ColorAgenda = (typeof COLORES_AGENDA)[number]["key"];

const COLOR_MAP = new Map(COLORES_AGENDA.map((c) => [c.key as string, c]));

export const ES_HEX = /^#[0-9a-fA-F]{6}$/;

/** true si el color es válido: clave de la paleta o hex propio. */
export function colorValido(key: string): boolean {
  return COLOR_MAP.has(key) || ES_HEX.test(key);
}

/** Hex del color, venga de la paleta o sea personalizado. */
export function hexAgenda(key: string | null | undefined): string {
  if (key && ES_HEX.test(key)) return key;
  return COLOR_MAP.get(key ?? "")?.hex ?? COLORES_AGENDA[0].hex;
}

export function etiquetaColor(key: string | null | undefined): string {
  if (key && ES_HEX.test(key)) return key.toUpperCase();
  return COLOR_MAP.get(key ?? "")?.label ?? COLORES_AGENDA[0].label;
}

/** Estilos del punto y del chip para un color de agenda. */
export function estiloPunto(key: string | null | undefined) {
  return { backgroundColor: hexAgenda(key) };
}

export function estiloChip(key: string | null | undefined) {
  const hex = hexAgenda(key);
  return { backgroundColor: `${hex}1f`, color: hex };
}

/** Antelación del aviso, en minutos. null = sin alerta. */
export const ALERTAS = [
  { minutos: null as number | null, label: "Sin alerta" },
  { minutos: 0, label: "A la hora del evento" },
  { minutos: 10, label: "10 minutos antes" },
  { minutos: 60, label: "1 hora antes" },
  { minutos: 1440, label: "1 día antes" },
];

/** A qué hora se avisa lo que dura todo el día (o no tiene hora puesta). */
export const HORA_SIN_HORA = "09:00";

/**
 * Momento exacto en que toca avisar, en la zona horaria de quien lo lee (por eso
 * se arma con Date local y no en UTC). null si el evento no tiene alerta.
 */
export function instanteAlerta(e: {
  fecha: string;
  hora: string | null;
  todo_el_dia: boolean;
  alerta_minutos: number | null;
}): Date | null {
  if (e.alerta_minutos == null) return null;
  const hhmm = e.todo_el_dia || !e.hora ? HORA_SIN_HORA : e.hora;
  const d = new Date(
    Number(e.fecha.slice(0, 4)),
    Number(e.fecha.slice(5, 7)) - 1,
    Number(e.fecha.slice(8, 10)),
    Number(hhmm.slice(0, 2)),
    Number(hhmm.slice(3, 5))
  );
  d.setMinutes(d.getMinutes() - e.alerta_minutos);
  return d;
}

export function etiquetaAlerta(minutos: number | null): string {
  const fija = ALERTAS.find((a) => a.minutos === minutos);
  if (fija) return fija.label;
  if (minutos == null) return "Sin alerta";
  if (minutos % 1440 === 0) return `${minutos / 1440} día(s) antes`;
  if (minutos % 60 === 0) return `${minutos / 60} hora(s) antes`;
  return `${minutos} minutos antes`;
}

export type RepetirTipo = "no" | "diario" | "semanal" | "mensual" | "anual";

export const REPETIR: Array<{ key: RepetirTipo; label: string; unidad: string }> = [
  { key: "no", label: "No repetir", unidad: "" },
  { key: "diario", label: "Diario", unidad: "día(s)" },
  { key: "semanal", label: "Semanal", unidad: "semana(s)" },
  { key: "mensual", label: "Mensual", unidad: "mes(es)" },
  { key: "anual", label: "Anual", unidad: "año(s)" },
];

export const DIAS_SEMANA = [
  { n: 1, corto: "L" },
  { n: 2, corto: "M" },
  { n: 3, corto: "M" },
  { n: 4, corto: "J" },
  { n: 5, corto: "V" },
  { n: 6, corto: "S" },
  { n: 0, corto: "D" },
];

const NOMBRE_DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export function etiquetaRepeticion(
  tipo: RepetirTipo,
  cada: number,
  dias: number[] | null,
  hasta?: string | null
): string {
  if (tipo === "no") return "";
  const n = Math.max(1, cada);
  const fin = hasta ? `, hasta el ${diaMesCorto(hasta)}` : "";
  if (tipo === "diario") return (n === 1 ? "Cada día" : `Cada ${n} días`) + fin;
  if (tipo === "semanal") {
    const cuales = dias && dias.length > 0 ? ` (${dias.map((d) => NOMBRE_DIA[d]).join(", ")})` : "";
    return (n === 1 ? "Cada semana" : `Cada ${n} semanas`) + cuales + fin;
  }
  if (tipo === "mensual") return (n === 1 ? "Cada mes" : `Cada ${n} meses`) + fin;
  return (n === 1 ? "Cada año" : `Cada ${n} años`) + fin;
}

/** "5 de ago de 2027" — se lee en una línea junto a la repetición. */
function diaMesCorto(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
