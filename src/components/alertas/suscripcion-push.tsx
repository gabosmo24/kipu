"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import {
  guardarSuscripcionPushAction,
  apagarPushAction,
} from "@/app/alertas/push-actions";

/**
 * Prende o apaga las notificaciones del navegador en ESTE dispositivo.
 *
 * Son dos cosas distintas, y por eso están juntas aquí:
 *   1. El permiso, que se pide al navegador y es por dispositivo.
 *   2. La suscripción, que el navegador genera y hay que guardar en el
 *      servidor para poder mandarle algo cuando Kipu esté cerrado.
 *
 * Sin el paso 2 solo hay avisos con la pestaña abierta.
 */

/**
 * La llave pública viaja en base64url y el navegador la quiere en bytes. El
 * buffer se crea explícito para que el tipo sea `ArrayBuffer` y no el genérico
 * `ArrayBufferLike`, que `pushManager.subscribe` no acepta.
 */
function aBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const bin = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

type Estado =
  | "cargando"
  | "no-soportado"
  | "sin-llaves"
  | "apagado"
  | "prendido"
  | "bloqueado";

export default function SuscripcionPush({
  llavePublica,
  suscrito,
}: {
  llavePublica: string | null;
  /** Si el servidor ya tiene una suscripción activa de este usuario. */
  suscrito: boolean;
}) {
  // Arranca en "cargando" y se resuelve al montar: el estado real depende de
  // APIs que solo existen en el navegador (Notification, serviceWorker), y si
  // se calculara en el primer render el servidor pintaría una cosa y el cliente
  // otra — eso es un desajuste de hidratación.
  const [estado, setEstado] = useState<Estado>("cargando");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Hidratación desde APIs del navegador: caso legítimo de setState en efecto.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEstado(() => {
      if (!("serviceWorker" in navigator) || typeof Notification === "undefined")
        return "no-soportado";
      if (!llavePublica) return "sin-llaves";
      if (Notification.permission === "denied") return "bloqueado";
      return suscrito && Notification.permission === "granted" ? "prendido" : "apagado";
    });
  }, [llavePublica, suscrito]);
  const [trabajando, setTrabajando] = useState(false);
  const [, startTransition] = useTransition();

  async function prender() {
    setError(null);
    setTrabajando(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "apagado");
        return;
      }
      // El service worker es quien recibe el push con Kipu cerrado.
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sus =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true, // obligatorio: nada de push silencioso
          applicationServerKey: aBytes(llavePublica as string),
        }));
      const r = await guardarSuscripcionPushAction(JSON.stringify(sus));
      if (!r.ok) {
        setError("El navegador entregó una suscripción que no se pudo guardar.");
        return;
      }
      setEstado("prendido");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo activar.");
    } finally {
      setTrabajando(false);
    }
  }

  async function apagar() {
    setTrabajando(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sus = await reg?.pushManager.getSubscription();
      await sus?.unsubscribe();
      startTransition(() => void apagarPushAction());
      setEstado("apagado");
    } finally {
      setTrabajando(false);
    }
  }

  if (estado === "cargando") {
    return <p className="text-xs text-muted">Revisando este dispositivo…</p>;
  }

  if (estado === "no-soportado") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted">
        <BellOff size={13} /> Este navegador no soporta notificaciones en segundo plano.
      </p>
    );
  }

  if (estado === "sin-llaves") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted">
        <BellOff size={13} /> Falta configurar las llaves de Web Push en el servidor.
      </p>
    );
  }

  if (estado === "bloqueado") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted">
        <BellOff size={13} /> Bloqueaste los avisos en este navegador; se reactivan
        desde el candado de la barra de direcciones.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {estado === "prendido" ? (
        <>
          <span className="flex items-center gap-1.5 text-xs text-success">
            <BellRing size={13} /> Activadas en este dispositivo
          </span>
          <button
            type="button"
            onClick={apagar}
            disabled={trabajando}
            className="rounded-app border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-50"
          >
            Desactivar aquí
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={prender}
            disabled={trabajando}
            className="flex items-center gap-1.5 rounded-app border border-line px-3 py-2 text-sm font-medium transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {trabajando ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
            {trabajando ? "Activando…" : "Activar en este dispositivo"}
          </button>
          <span className="text-xs text-muted">
            Llegan aunque Kipu esté cerrado.
          </span>
        </>
      )}
      {error && <span className="w-full text-xs text-danger">{error}</span>}
    </div>
  );
}
