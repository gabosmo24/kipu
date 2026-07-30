import { queryUnscoped } from "@/lib/db";
import { comoUsuario } from "@/lib/usuario-actual";
import { generarAlertas } from "@/lib/alertas";
import { despacharPendientes } from "@/lib/notificaciones/despachar";

/**
 * Trabajos programados.
 *
 * Cada tarea es una función que corre sin sesión y devuelve un resumen que se
 * guarda en `cron_corridas`. Agregar una tarea nueva es añadir una entrada
 * aquí; el endpoint y la bitácora no se tocan.
 */
export type ResumenTarea = Record<string, unknown>;

export type Tarea = {
  clave: string;
  label: string;
  /** Cada cuánto tiene sentido correrla; es documentación, no un scheduler. */
  cada: string;
  correr: () => Promise<ResumenTarea>;
};

/** Todos los usuarios con sesión posible. El cron trabaja uno por uno. */
async function usuarios(): Promise<string[]> {
  const filas = await queryUnscoped<{ id: string }>(`SELECT id FROM usuarios ORDER BY creado_en`);
  return filas.map((f) => f.id);
}

/**
 * Genera las alertas que toquen y las manda por los canales prendidos.
 *
 * Corre por usuario dentro de `comoUsuario`, que es lo que hace que las
 * consultas de siempre —pensadas para una petición con sesión— funcionen aquí
 * sin cambiarles nada.
 */
const alertas: Tarea = {
  clave: "alertas",
  label: "Generar y mandar alertas",
  cada: "cada 15 minutos",
  correr: async () => {
    const ids = await usuarios();
    let enviados = 0;
    let omitidos = 0;
    let fallidos = 0;
    let conAlertas = 0;
    for (const uid of ids) {
      await comoUsuario(uid, async () => {
        await generarAlertas(uid, { forzar: true });
        const r = await despacharPendientes();
        if (r.alertas > 0) conAlertas++;
        enviados += r.enviados;
        omitidos += r.omitidos;
        fallidos += r.fallidos;
      });
    }
    return { usuarios: ids.length, conAlertas, enviados, omitidos, fallidos };
  },
};

export const TAREAS: Tarea[] = [alertas];

export function tareaPorClave(clave: string): Tarea | undefined {
  return TAREAS.find((t) => t.clave === clave);
}

/**
 * Corre una tarea dejando constancia en `cron_corridas`. Sin esa bitácora no
 * hay forma de saber si el cron sigue vivo, que es como fallan estas cosas:
 * en silencio.
 */
export async function correrTarea(tarea: Tarea) {
  const [corrida] = await queryUnscoped<{ id: number }>(
    `INSERT INTO cron_corridas (tarea) VALUES ($1) RETURNING id`,
    [tarea.clave]
  );
  try {
    const resumen = await tarea.correr();
    await queryUnscoped(
      `UPDATE cron_corridas SET fin = now(), ok = true, resumen = $2::jsonb WHERE id = $1`,
      [corrida.id, JSON.stringify(resumen)]
    );
    return { ok: true as const, resumen };
  } catch (e) {
    const error = e instanceof Error ? e.message : "error";
    await queryUnscoped(
      `UPDATE cron_corridas SET fin = now(), ok = false, error = $2 WHERE id = $1`,
      [corrida.id, error]
    );
    return { ok: false as const, error };
  }
}
