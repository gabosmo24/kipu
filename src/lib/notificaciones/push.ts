import webpush from "web-push";
import type { AlertaParaEnviar, ResultadoEnvio } from "./canales";

/**
 * Envío de Web Push (RFC 8291) firmado con VAPID (RFC 8292).
 *
 * Cómo funciona, porque no es obvio: Kipu **no le habla al dispositivo**. Le
 * habla al servicio de push del navegador —Google para Chrome, Mozilla para
 * Firefox, Apple para Safari—, cuya URL viene dentro de la suscripción que el
 * navegador entregó al suscribirse. Ese servicio es gratuito y no pide cuenta;
 * las llaves VAPID solo sirven para que sepa quién manda.
 *
 * El cuerpo va cifrado de punta a punta con las llaves de la propia
 * suscripción, así que el servicio de push no puede leerlo.
 */

export type Suscripcion = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

/** Hay llaves para firmar y mandar. */
export function pushConfigurado(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let listo = false;
function configurar() {
  if (listo) return;
  webpush.setVapidDetails(
    // El "subject" identifica al responsable ante el servicio de push; el spec
    // pide un mailto: o una URL.
    process.env.VAPID_SUBJECT || "mailto:no-reply@localhost",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string
  );
  listo = true;
}

/** Lo que el service worker espera recibir. */
function cuerpo(alerta: AlertaParaEnviar) {
  return JSON.stringify({
    titulo: alerta.titulo,
    detalle: alerta.detalle ?? "",
    url: alerta.url ?? "/alertas",
    tag: `alerta-${alerta.id}`,
  });
}

/**
 * Manda una alerta a una suscripción. Devuelve `caducada` cuando el servicio
 * dice que ya no existe (404/410): esa suscripción hay que borrarla, o se
 * reintenta para siempre contra un navegador que ya no está.
 */
export async function enviarPush(
  alerta: AlertaParaEnviar,
  destino: string
): Promise<ResultadoEnvio & { caducada?: boolean }> {
  if (!pushConfigurado()) {
    return { estado: "omitido", motivo: "Push: faltan las llaves VAPID" };
  }

  let suscripcion: Suscripcion;
  try {
    suscripcion = JSON.parse(destino) as Suscripcion;
  } catch {
    return { estado: "omitido", motivo: "Push: la suscripción guardada no es válida" };
  }
  if (!suscripcion?.endpoint || !suscripcion.keys?.p256dh || !suscripcion.keys?.auth) {
    return { estado: "omitido", motivo: "Push: la suscripción está incompleta" };
  }

  configurar();
  try {
    await webpush.sendNotification(suscripcion, cuerpo(alerta), { TTL: 6 * 3600 });
    return { estado: "enviado" };
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) {
      return { estado: "omitido", motivo: "Push: la suscripción caducó", caducada: true };
    }
    const detalle = e instanceof Error ? e.message : "error al enviar";
    return { estado: "fallido", motivo: `Push ${status ?? ""}: ${detalle}`.trim() };
  }
}
