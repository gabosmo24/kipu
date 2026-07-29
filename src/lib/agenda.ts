import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";

export type AgendaEvento = {
  id: number;
  titulo: string;
  tipo: "evento" | "recordatorio";
  color: string;
  fecha: string;
  hora: string | null;
  hora_fin: string | null;
  todo_el_dia: boolean;
  lugar: string | null;
  alerta_minutos: number | null;
  repetir_tipo: "no" | "diario" | "semanal" | "mensual" | "anual";
  repetir_cada: number;
  repetir_dias: number[] | null;
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  proyecto_color: string | null;
  notas: string | null;
};

// Columnas de la agenda tal como las consumen los componentes. El proyecto se
// trae con su nombre y color para poder etiquetarlo sin otra consulta.
const CAMPOS = `e.id, e.titulo, e.tipo, e.color, e.fecha,
            to_char(e.hora,'HH24:MI') AS hora,
            to_char(e.hora_fin,'HH24:MI') AS hora_fin,
            e.todo_el_dia, e.lugar, e.alerta_minutos,
            e.repetir_tipo, e.repetir_cada, e.repetir_dias, e.notas,
            e.proyecto_id, p.nombre AS proyecto_nombre, p.color AS proyecto_color`;
const DESDE = `FROM agenda_eventos e LEFT JOIN proyectos p ON p.id = e.proyecto_id`;

export async function getProximosEventos(): Promise<AgendaEvento[]> {
  return query<AgendaEvento>(
    `SELECT ${CAMPOS}
     ${DESDE}
     WHERE e.fecha >= $1
     ORDER BY e.fecha ASC, e.hora ASC NULLS FIRST`,
    [todayMx()]
  );
}

export async function getEventosDelMes(ym: string): Promise<AgendaEvento[]> {
  return query<AgendaEvento>(
    `SELECT ${CAMPOS}
     ${DESDE}
     WHERE to_char(e.fecha,'YYYY-MM') = $1
     ORDER BY e.fecha ASC, e.hora ASC NULLS FIRST`,
    [ym]
  );
}

/** Agenda (eventos y recordatorios) de un proyecto, de hoy en adelante. */
export async function getAgendaDeProyecto(proyectoId: string): Promise<AgendaEvento[]> {
  return query<AgendaEvento>(
    `SELECT ${CAMPOS}
     ${DESDE}
     WHERE e.proyecto_id = $1
     ORDER BY e.fecha ASC, e.hora ASC NULLS FIRST`,
    [proyectoId]
  );
}

export type CalendarItem = {
  date: string;
  kind: "evento" | "recordatorio" | "inflow" | "outflow";
  label: string;
  amount: number | null;
  color?: string | null;
  /** Hora de inicio (HH:MM) para ordenar el día; null = todo el día. */
  hora?: string | null;
};

// Combina eventos de agenda + movimientos financieros de un rango, para el
// calendario. `like` es un patrón to_char, ej. '2026-07' (mes) o '2026' (año).
async function calendarItems(likeParam: string, fmt: string): Promise<CalendarItem[]> {
  const [eventos, fin] = await Promise.all([
    query<AgendaEvento>(
      `SELECT ${CAMPOS}
       ${DESDE} WHERE to_char(e.fecha,$1) = $2 ORDER BY e.fecha ASC, e.hora ASC NULLS FIRST`,
      [fmt, likeParam]
    ),
    query<{ event_date: string; event_type: string; name: string; amount_centavos: number | null }>(
      `SELECT event_date, event_type, name, amount_centavos
       FROM financial_events
       WHERE event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
             AND to_char(event_date,$1) = $2
             AND COALESCE(category,'otros') <> 'traspaso'
       ORDER BY event_date ASC`,
      [fmt, likeParam]
    ),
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
  return items;
}

export function getCalendarItems(ym: string): Promise<CalendarItem[]> {
  return calendarItems(ym, "YYYY-MM");
}

export function getCalendarItemsAnio(anio: number): Promise<CalendarItem[]> {
  return calendarItems(String(anio), "YYYY");
}
