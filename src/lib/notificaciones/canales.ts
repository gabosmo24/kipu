/**
 * Canales por los que puede salir una alerta.
 *
 * La idea: agregar un canal nuevo (correo, SMS, WhatsApp…) debe ser escribir un
 * `Canal` y registrarlo aquí abajo. Nada más del sistema tiene que enterarse:
 * el despachador recorre este registro, y la bitácora `alerta_envios` ya guarda
 * una fila por (alerta, canal) sin saber cuáles existen.
 *
 * Hoy `app` entrega siempre y `email` ya sabe armar y mandar el correo (le
 * falta la llave del servicio). `push` funciona a medias: el navegador avisa
 * mientras Kipu esté abierto. `sms` está declarado pero sin transporte. Lo que
 * no está configurado se marca como omitido con el motivo, para que se vea qué
 * falta en vez de fallar en silencio.
 */

import { armarCorreo, enviarCorreo, transporteDeCorreo } from "./correo";

export type ClaveCanal = "app" | "push" | "email" | "sms";

/** Lo que el canal necesita saber de una alerta para mandarla. */
export type AlertaParaEnviar = {
  id: number;
  tipo: string;
  titulo: string;
  detalle: string | null;
  url: string | null;
  /** La alerta pidió salir también fuera de la app (lo dice su regla). */
  push: boolean;
};

export type ResultadoEnvio =
  | { estado: "enviado" }
  | { estado: "omitido"; motivo: string }
  | { estado: "fallido"; motivo: string };

export type Canal = {
  clave: ClaveCanal;
  label: string;
  /**
   * Si el canal está listo para operar en esta instalación (llaves, API keys).
   * Cuando devuelve false, el despachador ni siquiera intenta.
   */
  configurado: () => boolean;
  /** Qué necesita guardado en `usuario_canales.destino` (correo, teléfono…). */
  pideDestino: boolean;
  enviar: (
    alerta: AlertaParaEnviar,
    destino: string | null
  ) => Promise<ResultadoEnvio>;
};

/** Dentro de Kipu: la alerta ya está en el historial, no hay nada que mandar. */
const app: Canal = {
  clave: "app",
  label: "Dentro de Kipu",
  configurado: () => true,
  pideDestino: false,
  enviar: async () => ({ estado: "enviado" }),
};

/**
 * Notificación del navegador. Hoy la dispara el propio cliente cuando está
 * abierto, así que desde el servidor no hay nada que empujar todavía: eso
 * necesita Web Push (VAPID + service worker + la suscripción del navegador
 * guardada en `usuario_canales.destino`).
 */
const push: Canal = {
  clave: "push",
  label: "Notificación del navegador",
  configurado: () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
  pideDestino: true,
  enviar: async (_alerta, destino) => {
    if (!destino) return { estado: "omitido", motivo: "sin suscripción de push" };
    return { estado: "omitido", motivo: "falta implementar el envío Web Push" };
  },
};

const email: Canal = {
  clave: "email",
  label: "Correo",
  configurado: () => transporteDeCorreo() !== null,
  pideDestino: true,
  enviar: async (alerta, destino) => {
    if (!destino) return { estado: "omitido", motivo: "sin correo configurado" };
    return enviarCorreo(destino, armarCorreo(alerta));
  },
};

const sms: Canal = {
  clave: "sms",
  label: "SMS",
  configurado: () => Boolean(process.env.TWILIO_SID && process.env.TWILIO_TOKEN),
  pideDestino: true,
  enviar: async (_alerta, destino) => {
    if (!destino) return { estado: "omitido", motivo: "sin teléfono configurado" };
    return { estado: "omitido", motivo: "falta conectar el servicio de SMS" };
  },
};

export const CANALES: Canal[] = [app, push, email, sms];

export function canalPorClave(clave: string): Canal | undefined {
  return CANALES.find((c) => c.clave === clave);
}

/** Los que esta instalación puede usar hoy. */
export function canalesListos(): Canal[] {
  return CANALES.filter((c) => c.configurado());
}
