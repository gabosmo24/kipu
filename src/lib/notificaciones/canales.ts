/**
 * Canales por los que puede salir una alerta.
 *
 * La idea: agregar un canal nuevo (correo, SMS, WhatsApp…) debe ser escribir un
 * `Canal` y registrarlo aquí abajo. Nada más del sistema tiene que enterarse:
 * el despachador recorre este registro, y la bitácora `alerta_envios` ya guarda
 * una fila por (alerta, canal) sin saber cuáles existen.
 *
 * Hoy entregan de verdad `app` y `push` (Web Push con VAPID, funciona con Kipu
 * cerrado). `email` ya arma y manda el correo, solo le falta la llave del
 * servicio. `sms` está declarado pero sin transporte. Lo que no está
 * configurado se marca como omitido con el motivo, para que se vea qué falta en
 * vez de fallar en silencio.
 */

import { query } from "@/lib/db";
import { armarCorreo, enviarCorreo, transporteDeCorreo } from "./correo";
import { enviarPush, pushConfigurado } from "./push";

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
 * Notificación del navegador, incluso con Kipu cerrado: el service worker la
 * recibe. La suscripción del navegador vive en `usuario_canales.destino`.
 */
const push: Canal = {
  clave: "push",
  label: "Notificación del navegador",
  configurado: pushConfigurado,
  pideDestino: true,
  enviar: async (alerta, destino) => {
    if (!destino) return { estado: "omitido", motivo: "sin suscripción de push" };
    const r = await enviarPush(alerta, destino);
    // Si el navegador ya no existe (desinstalado, permiso revocado, perfil
    // borrado) el servicio contesta 404/410. Guardarla es reintentar por
    // siempre contra nadie: se apaga el canal y el usuario lo vuelve a prender.
    if (r.caducada) {
      await query(
        `UPDATE usuario_canales SET activo = false, destino = NULL WHERE canal = 'push'`
      );
    }
    return r;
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
