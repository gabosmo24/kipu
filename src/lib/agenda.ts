import { query } from "@/lib/db";
import { getBloquesEnRango } from "@/lib/tareas";
import { todayMx } from "@/lib/finanzas/dominio";
import { ocurrencias, type ReglaRepeticion } from "@/lib/agenda-repetir";

export type AgendaEvento = {
  id: number;
  titulo: string;
  tipo: "evento" | "recordatorio";
  color: string;
  /** Día en que cae ESTA ocurrencia (en una serie, no es el de la fila). */
  fecha: string;
  /** Día en que arranca la serie; es el que se edita. */
  fecha_inicio: string;
  hora: string | null;
  hora_fin: string | null;
  todo_el_dia: boolean;
  lugar: string | null;
  alerta_minutos: number | null;
  repetir_tipo: "no" | "diario" | "semanal" | "mensual" | "anual";
  repetir_cada: number;
  repetir_dias: number[] | null;
  repetir_hasta: string | null;
  repetir_excepciones: string[] | null;
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  proyecto_color: string | null;
  notas: string | null;
};

/** Fila tal como vive en la BD: `fecha` es el arranque de la serie. */
type FilaEvento = Omit<AgendaEvento, "fecha_inicio">;

// Columnas de la agenda tal como las consumen los componentes. El proyecto se
// trae con su nombre y color para poder etiquetarlo sin otra consulta.
// Las excepciones van a text[] porque date[] no trae parser a string.
const CAMPOS = `e.id, e.titulo, e.tipo, e.color, e.fecha,
            to_char(e.hora,'HH24:MI') AS hora,
            to_char(e.hora_fin,'HH24:MI') AS hora_fin,
            e.todo_el_dia, e.lugar, e.alerta_minutos,
            e.repetir_tipo, e.repetir_cada, e.repetir_dias, e.repetir_hasta,
            e.repetir_excepciones::text[] AS repetir_excepciones, e.notas,
            e.proyecto_id, p.nombre AS proyecto_nombre, p.color AS proyecto_color`;
const DESDE = `FROM agenda_eventos e LEFT JOIN proyectos p ON p.id = e.proyecto_id`;

// Una serie toca el rango si empezó antes de que termine y no había acabado
// cuando empieza. Los que no se repiten, con que caigan dentro.
const EN_RANGO = `(
     (e.repetir_tipo = 'no' AND e.fecha BETWEEN $1 AND $2)
  OR (e.repetir_tipo <> 'no' AND e.fecha <= $2
      AND (e.repetir_hasta IS NULL OR e.repetir_hasta >= $1))
)`;

/** Ordena por día y, dentro del día, por hora (lo de todo el día va primero). */
function porFechaYHora(a: AgendaEvento, b: AgendaEvento): number {
  if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
  return (a.hora ?? "").localeCompare(b.hora ?? "");
}

/** Convierte cada fila en una entrada por día en que cae dentro del rango. */
function expandir(filas: FilaEvento[], desde: string, hasta: string): AgendaEvento[] {
  const salida: AgendaEvento[] = [];
  for (const f of filas) {
    for (const fecha of ocurrencias(f as ReglaRepeticion, desde, hasta)) {
      salida.push({ ...f, fecha, fecha_inicio: f.fecha });
    }
  }
  return salida.sort(porFechaYHora);
}

/** Eventos y recordatorios que caen entre dos fechas, ya expandidos. */
export async function getEventosEnRango(
  desde: string,
  hasta: string
): Promise<AgendaEvento[]> {
  const filas = await query<FilaEvento>(
    `SELECT ${CAMPOS} ${DESDE} WHERE ${EN_RANGO} ORDER BY e.fecha ASC`,
    [desde, hasta]
  );
  return expandir(filas, desde, hasta);
}

// Hasta dónde se listan las repeticiones en las vistas de "próximos". Más
// adelante que esto ya se ve en el calendario, que sí expande todo el año.
const HORIZONTE_DIAS = 90;

function masDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Lo próximo: todo lo que cae en el horizonte y, de lo que quede más allá, su
// siguiente ocurrencia, para que nada desaparezca de la lista por ser lejano.
function proximas(filas: FilaEvento[], hoy: string): AgendaEvento[] {
  const horizonte = masDias(hoy, HORIZONTE_DIAS);
  const salida: AgendaEvento[] = [];
  for (const f of filas) {
    const regla = f as ReglaRepeticion;
    let fechas = ocurrencias(regla, hoy, horizonte);
    if (fechas.length === 0) fechas = ocurrencias(regla, hoy, masDias(hoy, 3650), 1);
    for (const fecha of fechas) salida.push({ ...f, fecha, fecha_inicio: f.fecha });
  }
  return salida.sort(porFechaYHora);
}

export async function getProximosEventos(): Promise<AgendaEvento[]> {
  const hoy = todayMx();
  const filas = await query<FilaEvento>(
    `SELECT ${CAMPOS} ${DESDE}
      WHERE e.fecha >= $1 OR (e.repetir_tipo <> 'no'
            AND (e.repetir_hasta IS NULL OR e.repetir_hasta >= $1))
      ORDER BY e.fecha ASC`,
    [hoy]
  );
  return proximas(filas, hoy);
}

export function getEventosDelMes(ym: string): Promise<AgendaEvento[]> {
  return getEventosEnRango(`${ym}-01`, finDelMes(ym));
}

/** Agenda (eventos y recordatorios) de un proyecto, de hoy en adelante. */
export async function getAgendaDeProyecto(proyectoId: string): Promise<AgendaEvento[]> {
  const hoy = todayMx();
  const filas = await query<FilaEvento>(
    `SELECT ${CAMPOS} ${DESDE} WHERE e.proyecto_id = $1 ORDER BY e.fecha ASC`,
    [proyectoId]
  );
  return proximas(filas, hoy);
}

function finDelMes(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export type CalendarItem = {
  date: string;
  kind: "evento" | "recordatorio" | "inflow" | "outflow" | "bloque";
  label: string;
  amount: number | null;
  color?: string | null;
  /** Hora de inicio (HH:MM) para ordenar el día; null = todo el día. */
  hora?: string | null;
};

// Combina eventos de agenda + movimientos financieros de un rango, para el
// calendario. Los eventos vienen ya expandidos: una serie aparece en todos los
// días en que cae, no solo el que arrancó.
async function calendarItems(desde: string, hasta: string): Promise<CalendarItem[]> {
  const [eventos, fin, bloques] = await Promise.all([
    getEventosEnRango(desde, hasta),
    query<{ event_date: string; event_type: string; name: string; amount_centavos: number | null }>(
      `SELECT event_date, event_type, name, amount_centavos
       FROM financial_events
       WHERE event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
             AND event_date BETWEEN $1 AND $2
             AND COALESCE(category,'otros') <> 'traspaso'
       ORDER BY event_date ASC`,
      [desde, hasta]
    ),
    getBloquesEnRango(desde, hasta),
  ]);

  const items: CalendarItem[] = eventos.map((e) => {
    const conHora = !e.todo_el_dia && e.hora;
    const rango = conHora
      ? e.hora_fin
        ? `${e.hora}–${e.hora_fin}`
        : e.hora
      : null;
    return {
      date: e.fecha,
      kind: e.tipo === "recordatorio" ? ("recordatorio" as const) : ("evento" as const),
      label: rango ? `${rango} · ${e.titulo}` : e.titulo,
      amount: null,
      color: e.color,
      hora: conHora ? e.hora : null,
    };
  });
  for (const f of fin) {
    items.push({
      date: f.event_date,
      kind: f.event_type as "inflow" | "outflow",
      label: f.name,
      amount: f.amount_centavos == null ? null : Number(f.amount_centavos) / 100,
    });
  }
  // El tiempo apartado para un pendiente también ocupa lugar en el día.
  for (const b of bloques) {
    items.push({
      date: b.fecha,
      kind: "bloque",
      label: `${b.hora_inicio}–${b.hora_fin} · ${b.titulo}`,
      amount: null,
      color: b.proyecto_color,
      hora: b.hora_inicio,
    });
  }
  return items;
}

export function getCalendarItems(ym: string): Promise<CalendarItem[]> {
  return calendarItems(`${ym}-01`, finDelMes(ym));
}

export function getCalendarItemsAnio(anio: number): Promise<CalendarItem[]> {
  return calendarItems(`${anio}-01-01`, `${anio}-12-31`);
}
