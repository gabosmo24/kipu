"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getEventosEnRango } from "@/lib/agenda";
import { colorValido, type RepetirTipo } from "@/lib/agenda-ui";
import { todayMx } from "@/lib/finanzas/dominio";

export type EventoState = { ok: boolean; errors: string[] };

const TIPOS = new Set(["evento", "recordatorio"]);
const REPETIR_TIPOS = new Set(["no", "diario", "semanal", "mensual", "anual"]);
const HORA = /^\d{2}:\d{2}$/;

function revalidar() {
  revalidatePath("/agenda");
  revalidatePath("/calendario");
  revalidatePath("/proyectos");
  revalidatePath("/", "layout"); // el badge de la barra lateral
}

/** Crea o edita un evento o un recordatorio de la agenda. */
export async function guardarAgendaAction(
  _prev: EventoState,
  fd: FormData
): Promise<EventoState> {
  const editId = String(fd.get("id") ?? "").trim();
  const titulo = String(fd.get("titulo") ?? "").trim();
  const tipoRaw = String(fd.get("tipo") ?? "evento");
  const tipo = TIPOS.has(tipoRaw) ? tipoRaw : "evento";
  const esRecordatorio = tipo === "recordatorio";

  const fecha = String(fd.get("fecha") ?? "").trim();
  const todoElDia = String(fd.get("todo_el_dia") ?? "") === "1";
  const horaRaw = String(fd.get("hora") ?? "").trim();
  const horaFinRaw = String(fd.get("hora_fin") ?? "").trim();
  const hora = !todoElDia && HORA.test(horaRaw) ? horaRaw : null;
  const horaFin = !todoElDia && HORA.test(horaFinRaw) ? horaFinRaw : null;

  // El color aplica a eventos y recordatorios; puede ser de la paleta o un hex.
  const colorRaw = String(fd.get("color") ?? "indigo").trim();
  const color = colorValido(colorRaw) ? colorRaw : esRecordatorio ? "ambar" : "indigo";
  // Ubicación y notas son solo de evento.
  const lugar = esRecordatorio ? null : String(fd.get("lugar") ?? "").trim() || null;
  const notas = esRecordatorio ? null : String(fd.get("notas") ?? "").trim() || null;

  const proyectoId = String(fd.get("proyecto_id") ?? "").trim() || null;

  const alertaRaw = String(fd.get("alerta_minutos") ?? "").trim();
  const alerta = alertaRaw === "" ? null : Math.max(0, Math.trunc(Number(alertaRaw) || 0));

  const repetirRaw = String(fd.get("repetir_tipo") ?? "no");
  const repetirTipo = (REPETIR_TIPOS.has(repetirRaw) ? repetirRaw : "no") as RepetirTipo;
  const cadaRaw = Number(String(fd.get("repetir_cada") ?? "1"));
  const repetirCada =
    repetirTipo === "no" ? 1 : Math.min(99, Math.max(1, Math.trunc(cadaRaw) || 1));
  const dias = fd
    .getAll("repetir_dias")
    .map((d) => Math.trunc(Number(d)))
    .filter((d) => d >= 0 && d <= 6);
  const repetirDias = repetirTipo === "semanal" && dias.length > 0 ? dias : null;
  const hastaRaw = String(fd.get("repetir_hasta") ?? "").trim();
  const repetirHasta =
    repetirTipo !== "no" && /^\d{4}-\d{2}-\d{2}$/.test(hastaRaw) ? hastaRaw : null;

  const errors: string[] = [];
  if (!titulo) errors.push("Título requerido");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errors.push("Fecha requerida");
  if (!todoElDia && horaRaw && !HORA.test(horaRaw)) errors.push("Hora inválida");
  if (hora && horaFin && horaFin < hora)
    errors.push("La hora de fin debe ir después de la de inicio");
  if (repetirTipo === "semanal" && !repetirDias)
    errors.push("Elige al menos un día de la semana");
  if (repetirHasta && repetirHasta < fecha)
    errors.push("La repetición no puede terminar antes de empezar");
  if (errors.length) return { ok: false, errors };

  const valores = [
    titulo,
    tipo,
    color,
    fecha,
    hora,
    horaFin,
    todoElDia,
    lugar,
    alerta,
    repetirTipo,
    repetirCada,
    repetirDias,
    repetirHasta,
    notas,
    proyectoId,
  ];

  try {
    if (editId) {
      // Al dejar de repetirse se limpian las excepciones: ya no hay serie de la
      // cual saltarse días.
      await query(
        `UPDATE agenda_eventos
            SET titulo=$1, tipo=$2, color=$3, fecha=$4, hora=$5, hora_fin=$6,
                todo_el_dia=$7, lugar=$8, alerta_minutos=$9, repetir_tipo=$10,
                repetir_cada=$11, repetir_dias=$12, repetir_hasta=$13, notas=$14,
                proyecto_id=$15,
                repetir_excepciones = CASE WHEN $10 = 'no' THEN NULL
                                           ELSE repetir_excepciones END
          WHERE id=$16`,
        [...valores, Number(editId)]
      );
    } else {
      await query(
        `INSERT INTO agenda_eventos
           (titulo, tipo, color, fecha, hora, hora_fin, todo_el_dia, lugar,
            alerta_minutos, repetir_tipo, repetir_cada, repetir_dias, repetir_hasta,
            notas, proyecto_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        valores
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidar();
  return { ok: true, errors: [] };
}

export async function borrarEventoAction(id: number) {
  await query(`DELETE FROM agenda_eventos WHERE id = $1`, [id]);
  revalidar();
}

/** Lo mínimo para disparar un aviso en el navegador. */
export type AvisoAgenda = {
  id: number;
  fecha: string;
  titulo: string;
  tipo: "evento" | "recordatorio";
  color: string;
  hora: string | null;
  todo_el_dia: boolean;
  alerta_minutos: number;
  lugar: string | null;
};

// Ventana que se le manda al navegador. Cubre de sobra las alertas de "1 día
// antes" y las personalizadas de varios días.
const DIAS_DE_AVISO = 8;

/**
 * Lo que trae alerta en los próximos días. **Cuándo** suena lo decide el
 * navegador con su propio reloj, que es el del usuario.
 */
export async function avisosDeAgendaAction(): Promise<AvisoAgenda[]> {
  const hoy = todayMx();
  const hasta = new Date(`${hoy}T00:00:00Z`);
  hasta.setUTCDate(hasta.getUTCDate() + DIAS_DE_AVISO);
  const eventos = await getEventosEnRango(hoy, hasta.toISOString().slice(0, 10));
  return eventos
    .filter((e) => e.alerta_minutos != null)
    .map((e) => ({
      id: e.id,
      fecha: e.fecha,
      titulo: e.titulo,
      tipo: e.tipo,
      color: e.color,
      hora: e.hora,
      todo_el_dia: e.todo_el_dia,
      alerta_minutos: e.alerta_minutos as number,
      lugar: e.lugar,
    }));
}

/**
 * Quita un solo día de una serie sin tocar el resto: se guarda como excepción
 * y esa fecha deja de expandirse.
 */
export async function omitirOcurrenciaAction(id: number, fecha: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
  await query(
    `UPDATE agenda_eventos
        SET repetir_excepciones =
              (SELECT ARRAY(SELECT DISTINCT unnest(
                 COALESCE(repetir_excepciones, '{}') || $2::date)))
      WHERE id = $1 AND repetir_tipo <> 'no'`,
    [id, fecha]
  );
  revalidar();
}
