// Catálogos de la agenda que usan tanto el servidor como los componentes de
// cliente. Sin dependencias de BD para poder importarse desde ambos lados.

export const COLORES_AGENDA = [
  { key: "indigo", label: "Índigo", punto: "bg-indigo-500", chip: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-300" },
  { key: "azul", label: "Azul", punto: "bg-sky-500", chip: "bg-sky-500/12 text-sky-600 dark:text-sky-300" },
  { key: "verde", label: "Verde", punto: "bg-emerald-500", chip: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300" },
  { key: "ambar", label: "Ámbar", punto: "bg-amber-500", chip: "bg-amber-500/12 text-amber-600 dark:text-amber-300" },
  { key: "rojo", label: "Rojo", punto: "bg-rose-500", chip: "bg-rose-500/12 text-rose-600 dark:text-rose-300" },
  { key: "morado", label: "Morado", punto: "bg-violet-500", chip: "bg-violet-500/12 text-violet-600 dark:text-violet-300" },
  { key: "rosa", label: "Rosa", punto: "bg-pink-500", chip: "bg-pink-500/12 text-pink-600 dark:text-pink-300" },
  { key: "gris", label: "Gris", punto: "bg-slate-400", chip: "bg-slate-400/12 text-slate-600 dark:text-slate-300" },
] as const;

export type ColorAgenda = (typeof COLORES_AGENDA)[number]["key"];

export const COLOR_AGENDA_MAP = new Map(COLORES_AGENDA.map((c) => [c.key as string, c]));

export function colorAgenda(key: string | null | undefined) {
  return COLOR_AGENDA_MAP.get(key ?? "") ?? COLORES_AGENDA[0];
}

/** Antelación del aviso, en minutos. null = sin alerta. */
export const ALERTAS = [
  { minutos: null as number | null, label: "Sin alerta" },
  { minutos: 0, label: "A la hora del evento" },
  { minutos: 10, label: "10 minutos antes" },
  { minutos: 60, label: "1 hora antes" },
  { minutos: 1440, label: "1 día antes" },
];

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
  { key: "diario", label: "Cada X días", unidad: "día(s)" },
  { key: "semanal", label: "Cada X semanas", unidad: "semana(s)" },
  { key: "mensual", label: "Cada X meses", unidad: "mes(es)" },
  { key: "anual", label: "Cada X años", unidad: "año(s)" },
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
  dias: number[] | null
): string {
  if (tipo === "no") return "";
  const n = Math.max(1, cada);
  if (tipo === "diario") return n === 1 ? "Cada día" : `Cada ${n} días`;
  if (tipo === "semanal") {
    const cuales = dias && dias.length > 0 ? ` (${dias.map((d) => NOMBRE_DIA[d]).join(", ")})` : "";
    return (n === 1 ? "Cada semana" : `Cada ${n} semanas`) + cuales;
  }
  if (tipo === "mensual") return n === 1 ? "Cada mes" : `Cada ${n} meses`;
  return n === 1 ? "Cada año" : `Cada ${n} años`;
}
