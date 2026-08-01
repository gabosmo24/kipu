"use client";

import { useTransition } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarClock,
  Check,
  HandCoins,
  ListTodo,
  Trash2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { marcarLeidaAction, borrarAlertaAction } from "@/app/alertas/actions";
import type { Alerta, TipoAlerta } from "@/lib/alertas";

const ICONO: Record<TipoAlerta, LucideIcon> = {
  evento: CalendarClock,
  recordatorio: Bell,
  pago: Wallet,
  pendiente: ListTodo,
  cobro: HandCoins,
};

const TONO: Record<TipoAlerta, string> = {
  evento: "bg-accent-soft text-accent",
  recordatorio: "bg-warning/10 text-warning",
  pago: "bg-danger/10 text-danger",
  pendiente: "bg-surface-2 text-muted",
  cobro: "bg-success/10 text-success",
};

/**
 * "hoy 14:36", "ayer 09:00", "12 jul 09:00". `ocurre_en` ya viene en hora de
 * México desde la consulta, así que aquí solo se parte la cadena.
 */
function cuando(ocurre: string, hoy: string, ayer: string): string {
  const dia = ocurre.slice(0, 10);
  const hora = ocurre.slice(11, 16);
  if (dia === hoy) return `hoy ${hora}`;
  if (dia === ayer) return `ayer ${hora}`;
  const d = new Date(`${dia}T00:00:00Z`);
  const corto = d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${corto} ${hora}`;
}

export default function AlertaItem({
  alerta,
  hoy,
  ayer,
}: {
  alerta: Alerta;
  hoy: string;
  ayer: string;
}) {
  const [pending, startTransition] = useTransition();
  const Icono = ICONO[alerta.tipo] ?? Bell;
  const leida = alerta.leida;

  return (
    <li
      className={`group flex items-start gap-3 rounded-app border px-3 py-2.5 transition-colors ${
        leida ? "border-line bg-surface" : "border-accent/30 bg-accent-soft"
      } ${pending ? "opacity-50" : ""}`}
    >
      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${TONO[alerta.tipo]}`}>
        <Icono size={14} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {!leida && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-label="Sin leer" />}
          <span className={`truncate text-sm ${leida ? "text-muted" : "font-medium"}`}>
            {alerta.titulo}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-micro text-muted">
          <span>{cuando(alerta.ocurre_en, hoy, ayer)}</span>
          {alerta.detalle && <span>· {alerta.detalle}</span>}
          {alerta.url && (
            <Link href={alerta.url} className="text-accent">
              Ver →
            </Link>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => marcarLeidaAction(alerta.id, !leida))}
        className={`area-toque shrink-0 rounded-app p-1 transition-colors ${
          leida ? "text-muted hover:text-accent" : "text-accent hover:bg-accent-soft"
        }`}
        aria-label={leida ? "Marcar como no leída" : "Marcar como leída"}
        title={leida ? "Marcar como no leída" : "Marcar como leída"}
      >
        <Check size={15} strokeWidth={leida ? 2 : 3} />
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => borrarAlertaAction(alerta.id))}
        className="area-toque shrink-0 rounded-app p-1 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Borrar alerta"
      >
        <Trash2 size={14} />
      </button>
    </li>
  );
}
