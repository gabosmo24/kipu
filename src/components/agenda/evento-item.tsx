"use client";

import { useTransition } from "react";
import { Clock, MapPin, Trash2 } from "lucide-react";
import type { AgendaEvento } from "@/lib/agenda";
import { borrarEventoAction } from "@/app/agenda/actions";
import { useConfirm } from "@/components/ui/confirm";

export default function EventoItem({ evento }: { evento: AgendaEvento }) {
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  return (
    <li className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{evento.titulo}</div>
        <div className="flex flex-wrap gap-x-3 text-xs text-muted">
          {evento.hora && (
            <span className="flex items-center gap-1">
              <Clock size={12} /> {evento.hora}
            </span>
          )}
          {evento.lugar && (
            <span className="flex items-center gap-1">
              <MapPin size={12} /> {evento.lugar}
            </span>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() =>
          confirmar({
            mensaje: `¿Borrar "${evento.titulo}" de tu agenda?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => borrarEventoAction(evento.id)),
          })
        }
        className="shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
        aria-label="Borrar"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
