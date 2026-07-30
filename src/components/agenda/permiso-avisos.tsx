"use client";

import { useState } from "react";
import { Bell, BellOff, BellRing } from "lucide-react";

/**
 * Permiso del navegador para avisar fuera de la pestaña. Es por dispositivo y
 * por navegador, no una preferencia de la cuenta: por eso no toca la BD.
 */
export default function PermisoAvisos() {
  const [permiso, setPermiso] = useState<NotificationPermission | "no-soportado">(() =>
    typeof Notification === "undefined" ? "no-soportado" : Notification.permission
  );

  if (permiso === "no-soportado") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted">
        <BellOff size={13} /> Este navegador no puede mostrar avisos del sistema.
      </p>
    );
  }

  if (permiso === "granted") {
    return (
      <p className="flex items-center gap-2 text-xs text-success">
        <BellRing size={13} /> Los avisos de la agenda suenan en este dispositivo.
      </p>
    );
  }

  if (permiso === "denied") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted">
        <BellOff size={13} /> Bloqueaste los avisos en este navegador; se
        reactivan desde el candado de la barra de direcciones.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => Notification.requestPermission().then(setPermiso)}
        className="flex items-center gap-1.5 rounded-app border border-line px-3 py-2 text-sm font-medium transition-colors hover:border-accent hover:text-accent"
      >
        <Bell size={14} /> Permitir avisos en este dispositivo
      </button>
      <span className="text-xs text-muted">
        Sin permiso, la alerta solo se ve dentro de Kipu.
      </span>
    </div>
  );
}
