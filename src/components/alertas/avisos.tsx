"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, X } from "lucide-react";
import { avisosPendientesAction, type AvisoPendiente } from "@/app/alertas/actions";

// El servidor dice QUÉ está pendiente; el navegador decide cuándo enseñarlo y
// se acuerda de lo que ya descartaste en este dispositivo.
const CADA_MS = 60_000;
const VISTOS = "kipu:avisos-vistos";

function leerVistos(): Set<string> {
  try {
    const raw = localStorage.getItem(VISTOS);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function guardarVisto(clave: string) {
  try {
    const vistos = [...leerVistos(), clave];
    // Sin podar, esto crecería para siempre; con los últimos basta.
    localStorage.setItem(VISTOS, JSON.stringify(vistos.slice(-200)));
  } catch {
    // sin localStorage (modo privado): el aviso se repetirá, no es grave
  }
}

export default function Avisos() {
  const [sonando, setSonando] = useState<AvisoPendiente[]>([]);
  // En el servidor no existe Notification; el primer render no pinta nada, así
  // que no hay desajuste de hidratación.
  const [permiso, setPermiso] = useState<NotificationPermission | "no-soportado">(() =>
    typeof Notification === "undefined" ? "no-soportado" : Notification.permission
  );
  const mostrados = useRef<Set<string>>(new Set());

  const revisar = useCallback(() => {
    avisosPendientesAction()
      .then((pendientes) => {
        const nuevos = pendientes.filter((a) => !mostrados.current.has(String(a.id)));
        if (nuevos.length === 0) return;
        for (const a of nuevos) {
          mostrados.current.add(String(a.id));
          // La notificación del sistema solo si esa alerta la pidió.
          if (a.push && typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(a.titulo, { body: a.detalle ?? "", tag: String(a.id) });
          }
        }
        setSonando((prev) => [...prev, ...nuevos]);
      })
      .catch(() => {
        // sin conexión o sesión vencida: se reintenta en la siguiente vuelta
      });
  }, []);

  useEffect(() => {
    mostrados.current = leerVistos();
    revisar();
    const t = setInterval(revisar, CADA_MS);
    const alVolver = () => {
      if (document.visibilityState === "visible") revisar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [revisar]);

  function cerrar(a: AvisoPendiente) {
    guardarVisto(String(a.id));
    setSonando((prev) => prev.filter((x) => x.id !== a.id));
  }

  if (sonando.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {sonando.slice(-4).map((a) => (
        <div
          key={a.id}
          role="status"
          className="anim-in rounded-app border border-line bg-surface p-3 shadow-flotante"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <BellRing size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{a.titulo}</p>
              {a.detalle && <p className="mt-0.5 truncate text-xs text-muted">{a.detalle}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link
                  href={a.url ?? "/alertas"}
                  onClick={() => cerrar(a)}
                  className="whitespace-nowrap text-xs font-medium text-accent"
                >
                  Ver
                </Link>
                <Link
                  href="/alertas"
                  onClick={() => cerrar(a)}
                  className="whitespace-nowrap text-xs text-muted hover:text-text"
                >
                  Todas las alertas
                </Link>
                {a.push && permiso === "default" && (
                  <button
                    type="button"
                    onClick={() => Notification.requestPermission().then(setPermiso)}
                    className="flex items-center gap-1 whitespace-nowrap text-xs text-muted transition-colors hover:text-text"
                  >
                    <Bell size={11} /> Activar avisos del sistema
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => cerrar(a)}
              aria-label="Descartar aviso"
              className="shrink-0 text-muted transition-colors hover:text-text"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
