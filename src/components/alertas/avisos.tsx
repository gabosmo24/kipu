"use client";

import { useCallback, useEffect, useRef } from "react";
import { Bell, BellRing } from "lucide-react";
import { toast, type DatosAviso } from "@/components/ui/toast";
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

/**
 * Los avisos de alertas: agenda, pagos, pendientes y cobros.
 *
 * Ya no pinta nada por su cuenta —eso lo hace el `Toaster` del layout—; aquí
 * solo queda decidir **qué** avisar y **cuándo**. Lo que se fue con el cambio:
 *
 * - El `slice(-4)`, que a partir del quinto aviso dejaba de pintar los viejos
 *   **sin avisar**: no se colapsaban ni se contaban, desaparecían. Ahora se
 *   apilan y se abren al pasar el cursor.
 * - El `role="status"` por aviso. Dos que entraran juntos se pisaban; el
 *   Toaster mantiene una sola región que los anuncia todos.
 * - Media lista de estado: quién está sonando lo lleva el gestor de avisos.
 *
 * Lo que se queda, porque es de aquí y no de la librería: el sondeo cada
 * minuto, la memoria de descartados en `localStorage`, el reintento al volver a
 * la pestaña y la notificación del sistema.
 */
export default function Avisos() {
  // Lo ya enseñado en esta sesión. El `id` del aviso también va como `id` del
  // toast, así que un duplicado actualizaría en vez de apilarse, pero esto
  // evita que uno descartado vuelva a asomar en la siguiente vuelta.
  const mostrados = useRef<Set<string>>(new Set());

  const revisar = useCallback(() => {
    avisosPendientesAction()
      .then((pendientes) => {
        for (const a of pendientes) {
          const clave = String(a.id);
          if (mostrados.current.has(clave)) continue;
          mostrados.current.add(clave);

          // La notificación del sistema solo si esa alerta la pidió.
          if (a.push && typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification(a.titulo, { body: a.detalle ?? "", tag: clave });
          }

          mostrar(a, clave);
        }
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

  return null;
}

function mostrar(a: AvisoPendiente, clave: string) {
  // Se lee el permiso al momento de avisar y no del estado del componente: si
  // lo concediste hace un rato, el siguiente aviso ya no ofrece el botón.
  const puedePedirPermiso =
    a.push && typeof Notification !== "undefined" && Notification.permission === "default";

  const datos: DatosAviso = {
    icono: <BellRing size={14} />,
    tonoIcono: "accent",
    acciones: [
      { label: "Ver", href: a.url ?? "/alertas" },
      { label: "Todas las alertas", href: "/alertas" },
      ...(puedePedirPermiso
        ? [
            {
              label: "Activar avisos del sistema",
              icono: <Bell size={11} />,
              onClick: () => void Notification.requestPermission(),
            },
          ]
        : []),
    ],
  };

  toast.add<DatosAviso>({
    id: clave,
    title: a.titulo,
    description: a.detalle ?? undefined,
    // Sin caducidad: una alerta de un pago que vence no debe irse sola
    // mientras no la veas. Se va cuando la descartas.
    timeout: 0,
    data: datos,
    // Cubre todas las salidas por igual —la cruz, el deslizado y el clic en
    // "Ver"—, que antes eran tres caminos al mismo `cerrar()`.
    onClose: () => guardarVisto(clave),
  });
}
