import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";

export type AgendaEvento = {
  id: number;
  titulo: string;
  fecha: string;
  hora: string | null;
  lugar: string | null;
  notas: string | null;
};

export async function getProximosEventos(): Promise<AgendaEvento[]> {
  return query<AgendaEvento>(
    `SELECT id, titulo, fecha, to_char(hora,'HH24:MI') AS hora, lugar, notas
     FROM agenda_eventos
     WHERE fecha >= $1
     ORDER BY fecha ASC, hora ASC NULLS FIRST`,
    [todayMx()]
  );
}

export async function getEventosDelMes(ym: string): Promise<AgendaEvento[]> {
  return query<AgendaEvento>(
    `SELECT id, titulo, fecha, to_char(hora,'HH24:MI') AS hora, lugar, notas
     FROM agenda_eventos
     WHERE to_char(fecha,'YYYY-MM') = $1
     ORDER BY fecha ASC, hora ASC NULLS FIRST`,
    [ym]
  );
}

export type CalendarItem = {
  date: string;
  kind: "evento" | "inflow" | "outflow";
  label: string;
  amount: number | null;
};

// Combina eventos de agenda + movimientos financieros de un rango, para el
// calendario. `like` es un patrón to_char, ej. '2026-07' (mes) o '2026' (año).
async function calendarItems(likeParam: string, fmt: string): Promise<CalendarItem[]> {
  const [eventos, fin] = await Promise.all([
    query<AgendaEvento>(
      `SELECT id, titulo, fecha, to_char(hora,'HH24:MI') AS hora, lugar, notas
       FROM agenda_eventos WHERE to_char(fecha,$1) = $2 ORDER BY fecha ASC, hora ASC NULLS FIRST`,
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

  const items: CalendarItem[] = eventos.map((e) => ({
    date: e.fecha,
    kind: "evento" as const,
    label: e.hora ? `${e.hora} · ${e.titulo}` : e.titulo,
    amount: null,
  }));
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
