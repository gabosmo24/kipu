"use client";

import { useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import { alternarPendiente, borrarPendiente } from "@/app/pendientes/actions";
import { useConfirm } from "@/components/ui/confirm";

export type Pendiente = {
  id: number;
  titulo: string;
  hecho: boolean;
};

export default function PendienteItem({ pendiente }: { pendiente: Pendiente }) {
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  return (
    <li
      className={`flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${
        pending ? "opacity-50" : ""
      }`}
    >
      <button
        type="button"
        aria-label={pendiente.hecho ? "Marcar pendiente" : "Marcar hecho"}
        onClick={() =>
          startTransition(() =>
            alternarPendiente(pendiente.id, !pendiente.hecho)
          )
        }
        className={`grid h-5 w-5 shrink-0 place-items-center rounded border transition-colors ${
          pendiente.hecho
            ? "border-accent bg-accent text-accent-fg"
            : "border-line hover:border-accent"
        }`}
      >
        {pendiente.hecho && <Check size={13} strokeWidth={3} />}
      </button>

      <span
        className={`flex-1 text-sm ${
          pendiente.hecho ? "text-muted line-through" : "text-text"
        }`}
      >
        {pendiente.titulo}
      </span>

      <button
        type="button"
        aria-label="Borrar"
        onClick={() =>
          confirmar({
            mensaje: `¿Borrar el pendiente "${pendiente.titulo}"?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => borrarPendiente(pendiente.id)),
          })
        }
        className="text-muted hover:text-danger transition-colors"
      >
        <Trash2 size={16} />
      </button>
    </li>
  );
}
