// Catálogo de reglas de alerta. Puro (sin BD) porque lo usan los formularios,
// que son componentes de cliente.

export const CLASES_REGLA = [
  {
    clase: "pago_proximo",
    label: "Pagos por vencer",
    detalle: "Avisar antes de cada pago de la agenda.",
    porFecha: true,
  },
  {
    clase: "cobro_proximo",
    label: "Cobros por vencer",
    detalle: "Avisar antes de la fecha en que te deben pagar.",
    porFecha: true,
  },
  {
    clase: "tarjeta_pago",
    label: "Fecha de pago",
    detalle: "Avisar antes de la fecha límite de pago de la tarjeta.",
    porFecha: true,
  },
  {
    clase: "tarjeta_corte",
    label: "Fecha de corte",
    detalle: "Avisar antes del corte, que es cuando conviene dejar de gastar.",
    porFecha: true,
  },
  {
    clase: "credito_pago",
    label: "Mensualidad",
    detalle: "Avisar antes de la fecha de pago del crédito.",
    porFecha: true,
  },
  {
    clase: "tarjeta_uso",
    label: "Uso de la línea",
    detalle:
      "Avisar al pasar cierto porcentaje del límite. Avisa una vez y se apaga: la vuelves a prender cuando quieras.",
    porFecha: false,
  },
] as const;

export type ClaseRegla = (typeof CLASES_REGLA)[number]["clase"];

export const ES_CLASE = new Set<string>(CLASES_REGLA.map((c) => c.clase));

/** Las que se configuran desde la ficha de una tarjeta. */
export const CLASES_TARJETA: ClaseRegla[] = ["tarjeta_pago", "tarjeta_corte", "tarjeta_uso"];

/** Las de un crédito o un préstamo: solo la fecha de pago. */
export const CLASES_CREDITO: ClaseRegla[] = ["credito_pago"];

export type ReglaAlerta = {
  id: number;
  clase: ClaseRegla;
  objetivo_id: string | null;
  dias_antes: number;
  umbral_pct: number | null;
  push: boolean;
  activa: boolean;
};

export function metaDeClase(clase: ClaseRegla) {
  return CLASES_REGLA.find((c) => c.clase === clase)!;
}

/** Cómo se lee una regla ya guardada, en una línea. */
export function resumenRegla(r: ReglaAlerta): string {
  if (!r.activa) return "Desactivada";
  const canal = r.push ? "en Kipu y como notificación" : "solo en Kipu";
  if (r.clase === "tarjeta_uso") {
    return `Al pasar del ${r.umbral_pct ?? 80}% de la línea, una vez · ${canal}`;
  }
  const dias =
    r.dias_antes === 0 ? "El mismo día" : r.dias_antes === 1 ? "1 día antes" : `${r.dias_antes} días antes`;
  return `${dias} · ${canal}`;
}
