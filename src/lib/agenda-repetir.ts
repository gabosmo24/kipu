// Expansión de las repeticiones de la agenda: de una regla guardada
// ("cada 2 semanas, lunes y jueves") a las fechas concretas de un rango.
//
// Puro: sin BD y sin Date local, todo en UTC sobre ISO 'YYYY-MM-DD', para que
// el día no se recorra por el huso horario.
import type { RepetirTipo } from "@/lib/agenda-ui";

export type ReglaRepeticion = {
  /** Primera ocurrencia de la serie. */
  fecha: string;
  repetir_tipo: RepetirTipo;
  repetir_cada: number;
  /** Días de la semana (0=domingo) cuando el tipo es semanal. */
  repetir_dias: number[] | null;
  /** Última fecha en la que se repite; null = sin fin. */
  repetir_hasta: string | null;
  /** Ocurrencias que el usuario quitó una por una. */
  repetir_excepciones: string[] | null;
};

const DIA_MS = 86_400_000;

const aMs = (iso: string): number =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

const aIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Día de la semana, 0=domingo (igual que `repetir_dias`). */
export const diaSemana = (iso: string): number => new Date(aMs(iso)).getUTCDay();

/** ISO del día `d` del mes (m es 0-based), o null si ese mes no llega a ese día. */
function delMes(y: number, m: number, d: number): string | null {
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return d > ultimo ? null : aIso(Date.UTC(y, m, d));
}

/**
 * Fechas en las que cae la serie dentro de [desde, hasta], ordenadas.
 *
 * Un evento sin repetición devuelve su propia fecha si cae en el rango, así que
 * se puede usar para todos por igual. `tope` corta series absurdamente largas.
 */
export function ocurrencias(
  e: ReglaRepeticion,
  desde: string,
  hasta: string,
  tope = 500
): string[] {
  const omitidas = new Set(e.repetir_excepciones ?? []);
  const vivas = (fechas: string[]) => fechas.filter((f) => !omitidas.has(f));

  if (e.repetir_tipo === "no") {
    return e.fecha >= desde && e.fecha <= hasta ? vivas([e.fecha]) : [];
  }

  // El fin de la serie recorta el rango pedido; el inicio nunca es anterior.
  const fin = e.repetir_hasta && e.repetir_hasta < hasta ? e.repetir_hasta : hasta;
  const inicio = desde > e.fecha ? desde : e.fecha;
  if (inicio > fin) return [];

  const cada = Math.max(1, e.repetir_cada);
  const salida: string[] = [];

  if (e.repetir_tipo === "diario") {
    const paso = cada * DIA_MS;
    // Arrancamos en la primera ocurrencia >= inicio en lugar de recorrer desde
    // el principio de la serie, que puede ser de hace años.
    const saltos = Math.ceil((aMs(inicio) - aMs(e.fecha)) / paso);
    let ms = aMs(e.fecha) + Math.max(0, saltos) * paso;
    while (ms <= aMs(fin) && salida.length < tope) {
      salida.push(aIso(ms));
      ms += paso;
    }
    return vivas(salida);
  }

  if (e.repetir_tipo === "semanal") {
    // Sin días marcados se repite el mismo día de la semana en que empezó.
    const dias = e.repetir_dias?.length ? [...e.repetir_dias].sort((a, b) => a - b) : [diaSemana(e.fecha)];
    // Las semanas se cuentan desde el domingo de la semana en que empezó.
    const semana0 = aMs(e.fecha) - diaSemana(e.fecha) * DIA_MS;
    const paso = cada * 7 * DIA_MS;
    const saltos = Math.ceil((aMs(inicio) - 6 * DIA_MS - semana0) / paso);
    let semana = semana0 + Math.max(0, saltos) * paso;
    while (semana <= aMs(fin) && salida.length < tope) {
      for (const d of dias) {
        const iso = aIso(semana + d * DIA_MS);
        // La primera semana puede tener días previos al arranque de la serie.
        if (iso >= inicio && iso <= fin && iso >= e.fecha) salida.push(iso);
      }
      semana += paso;
    }
    return vivas(salida);
  }

  const [y0, m0, d0] = [
    Number(e.fecha.slice(0, 4)),
    Number(e.fecha.slice(5, 7)) - 1,
    Number(e.fecha.slice(8, 10)),
  ];
  const mensual = e.repetir_tipo === "mensual";
  const pasoMeses = mensual ? cada : cada * 12;
  const mesesAlInicio =
    (Number(inicio.slice(0, 4)) - y0) * 12 + (Number(inicio.slice(5, 7)) - 1 - m0);
  let k = Math.max(0, Math.floor(mesesAlInicio / pasoMeses));

  // Un 31 (o un 29 de febrero) se salta los meses que no llegan a ese día, en
  // vez de inventar otra fecha; por eso el tope cuenta intentos, no aciertos.
  for (let intentos = 0; intentos < tope && salida.length < tope; intentos++, k++) {
    const iso = delMes(y0 + Math.floor((m0 + k * pasoMeses) / 12), (m0 + k * pasoMeses) % 12, d0);
    if (iso && iso > fin) break;
    if (iso && iso >= inicio) salida.push(iso);
  }
  return vivas(salida);
}

/** true si la serie sigue viva en algún punto de [desde, hasta]. */
export function repiteEn(e: ReglaRepeticion, desde: string, hasta: string): boolean {
  return ocurrencias(e, desde, hasta, 1).length > 0;
}
