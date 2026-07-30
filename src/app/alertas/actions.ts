"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getCurrentUserId } from "@/lib/session";
import { generarAlertas } from "@/lib/alertas";

function revalidar() {
  revalidatePath("/alertas");
  revalidatePath("/", "layout"); // el contador de la barra lateral
}

export async function marcarLeidaAction(id: number, leida: boolean) {
  await query(`UPDATE alertas SET leida_en = $1 WHERE id = $2`, [
    leida ? new Date().toISOString() : null,
    id,
  ]);
  revalidar();
}

/** Marca todo lo que se está viendo; si hay filtro, solo ese tipo. */
export async function marcarTodasLeidasAction(tipo?: string) {
  if (tipo) {
    await query(
      `UPDATE alertas SET leida_en = now() WHERE leida_en IS NULL AND tipo = $1`,
      [tipo]
    );
  } else {
    await query(`UPDATE alertas SET leida_en = now() WHERE leida_en IS NULL`);
  }
  revalidar();
}

export async function borrarAlertaAction(id: number) {
  await query(`DELETE FROM alertas WHERE id = $1`, [id]);
  revalidar();
}

/** Lo mínimo que necesita el navegador para avisar. */
export type AvisoPendiente = {
  id: number;
  tipo: string;
  titulo: string;
  detalle: string | null;
  url: string | null;
  /** Si además del toast toca notificación del sistema. */
  push: boolean;
};

// Pasado esto ya no tiene caso avisar de algo que se generó hace rato.
const VIGENCIA_HORAS = 12;

/**
 * Alertas sin leer y todavía vigentes. De paso corre el generador (va
 * throttleado), para que una pestaña abierta siga avisando sin navegar.
 */
export async function avisosPendientesAction(): Promise<AvisoPendiente[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  await generarAlertas(uid);
  return query<AvisoPendiente>(
    `SELECT id, tipo, titulo, detalle, url, push
       FROM alertas
      WHERE leida_en IS NULL AND ocurre_en > now() - ($1 || ' hours')::interval
      ORDER BY ocurre_en DESC
      LIMIT 20`,
    [VIGENCIA_HORAS]
  );
}
