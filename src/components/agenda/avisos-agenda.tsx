"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, X } from "lucide-react";
import { avisosDeAgendaAction, type AvisoAgenda } from "@/app/agenda/actions";
import { estiloPunto, instanteAlerta } from "@/lib/agenda-ui";

// El navegador es quien decide cuándo suena: el servidor solo manda lo que
// tiene alerta en los próximos días y aquí se compara contra el reloj local.
const CADA_TIC = 30_000; // revisar si ya toca avisar
const CADA_RECARGA = 10 * 60_000; // volver a pedir la lista al servidor
const VIGENCIA_MS = 12 * 60 * 60_000; // después de esto ya no tiene caso avisar
const VISTOS = "kipu:avisos-vistos";

/** Una alerta es de un evento en un día concreto: la serie no comparte aviso. */
const claveDe = (a: AvisoAgenda) => `${a.id}:${a.fecha}`;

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

// 24 h como en el resto de la app: es-MX por defecto da "02:06 p.m." y
// chocaba con el "14:36" del propio evento, en el mismo renglón.
const horaCorta = (d: Date) =>
  d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false });

export default function AvisosAgenda() {
  const [lista, setLista] = useState<AvisoAgenda[]>([]);
  const [sonando, setSonando] = useState<AvisoAgenda[]>([]);
  // En el servidor no existe Notification; el primer render no pinta nada
  // (no hay avisos sonando todavía), así que no hay desajuste de hidratación.
  const [permiso, setPermiso] = useState<NotificationPermission | "no-soportado">(() =>
    typeof Notification === "undefined" ? "no-soportado" : Notification.permission
  );
  // Lo ya avisado en esta pestaña, para no repetir el toast en cada tic.
  const mostrados = useRef<Set<string>>(new Set());

  const recargar = useCallback(() => {
    avisosDeAgendaAction()
      .then(setLista)
      .catch(() => {
        // sin conexión o sesión vencida: se reintenta en la siguiente vuelta
      });
  }, []);

  useEffect(() => {
    mostrados.current = leerVistos();
    recargar();
    const t = setInterval(recargar, CADA_RECARGA);
    const alVolver = () => {
      if (document.visibilityState === "visible") recargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [recargar]);

  useEffect(() => {
    function revisar() {
      const ahora = Date.now();
      const tocan = lista.filter((a) => {
        const cuando = instanteAlerta(a);
        if (!cuando) return false;
        const falta = ahora - cuando.getTime();
        return falta >= 0 && falta < VIGENCIA_MS && !mostrados.current.has(claveDe(a));
      });
      if (tocan.length === 0) return;
      for (const a of tocan) {
        mostrados.current.add(claveDe(a));
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(a.titulo, {
            body: [a.hora && !a.todo_el_dia ? a.hora : "Hoy", a.lugar]
              .filter(Boolean)
              .join(" · "),
            tag: claveDe(a),
          });
        }
      }
      setSonando((prev) => [...prev, ...tocan]);
    }
    revisar();
    const t = setInterval(revisar, CADA_TIC);
    return () => clearInterval(t);
  }, [lista]);

  function cerrar(a: AvisoAgenda) {
    guardarVisto(claveDe(a));
    setSonando((prev) => prev.filter((x) => claveDe(x) !== claveDe(a)));
  }

  if (sonando.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {sonando.map((a) => {
        const cuando = instanteAlerta(a);
        return (
          <div
            key={claveDe(a)}
            role="status"
            className="anim-in rounded-app border border-line bg-surface p-3 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <BellRing size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={estiloPunto(a.color)}
                  />
                  <span className="truncate text-sm font-medium">{a.titulo}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {a.todo_el_dia || !a.hora
                    ? cuando
                      ? `Hoy · aviso de las ${horaCorta(cuando)}`
                      : "Hoy"
                    : `A las ${a.hora}`}
                  {a.lugar ? ` · ${a.lugar}` : ""}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    href="/agenda"
                    onClick={() => cerrar(a)}
                    className="whitespace-nowrap text-xs font-medium text-accent"
                  >
                    Ver agenda
                  </Link>
                  {permiso === "default" && (
                    <button
                      type="button"
                      onClick={() =>
                        Notification.requestPermission().then((p) => setPermiso(p))
                      }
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
        );
      })}
    </div>
  );
}
