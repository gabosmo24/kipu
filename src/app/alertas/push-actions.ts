"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

/**
 * Guarda la suscripción que entregó el navegador. Es un JSON con el endpoint
 * del servicio de push y las llaves con las que se cifra el cuerpo; se guarda
 * tal cual en `usuario_canales.destino`.
 *
 * Una suscripción por usuario y navegador: si vuelve a suscribirse desde el
 * mismo lugar, se reemplaza.
 */
export async function guardarSuscripcionPushAction(suscripcionJson: string) {
  // Validación mínima: que sea el objeto que esperamos, no cualquier texto.
  try {
    const s = JSON.parse(suscripcionJson) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };
    if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth) return { ok: false };
  } catch {
    return { ok: false };
  }

  await query(
    `INSERT INTO usuario_canales (canal, destino, activo, verificado_en)
     VALUES ('push', $1, true, now())
     ON CONFLICT (usuario_id, canal)
     DO UPDATE SET destino = EXCLUDED.destino, activo = true, verificado_en = now()`,
    [suscripcionJson]
  );
  revalidatePath("/perfil");
  return { ok: true };
}

/** Apaga el canal sin borrar el registro, por si lo vuelve a prender. */
export async function apagarPushAction() {
  await query(`UPDATE usuario_canales SET activo = false WHERE canal = 'push'`);
  revalidatePath("/perfil");
}
