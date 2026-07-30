"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CalendarClock, Trash2 } from "lucide-react";
import {
  agregarBloqueAction,
  borrarBloqueAction,
  type BloqueState,
} from "@/app/pendientes/actions";
import { todayMx, diaYMes } from "@/lib/finanzas/dominio";
import type { BloqueTiempo } from "@/lib/tareas";
import Modal from "@/components/ui/modal";

const initial: BloqueState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

/** Ratos apartados en la agenda para trabajar un pendiente. */
export default function BloquesModal({
  open,
  onClose,
  tareaId,
  titulo,
  bloques,
  fechaLimite,
}: {
  open: boolean;
  onClose: () => void;
  tareaId: number;
  titulo: string;
  bloques: BloqueTiempo[];
  fechaLimite: string | null;
}) {
  const [state, formAction, pending] = useActionState(agregarBloqueAction, initial);
  const [borrando, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [fecha, setFecha] = useState(todayMx());

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  // Cuando sale bien pero con aviso (se encima con otro), no es un error.
  const aviso = state.ok && state.errors.length > 0;

  return (
    <Modal open={open} onClose={onClose} title="Apartar tiempo" icon="agenda">
      <p className="mb-3 text-sm text-muted">
        Para <span className="font-medium text-text">{titulo}</span>
        {fechaLimite && <> · vence el {diaYMes(fechaLimite)}</>}
      </p>

      {bloques.length > 0 && (
        <ul className="mb-4 flex flex-col gap-1.5">
          {bloques.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-2 rounded-app border border-line px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <CalendarClock size={13} className="text-accent" />
                <span className="capitalize">{diaYMes(b.fecha)}</span>
                <span className="font-mono text-xs text-muted">
                  {b.hora_inicio}–{b.hora_fin}
                </span>
              </span>
              <button
                type="button"
                disabled={borrando}
                onClick={() => startTransition(() => borrarBloqueAction(b.id))}
                className="text-muted transition-colors hover:text-danger disabled:opacity-50"
                aria-label="Quitar bloque"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form ref={formRef} action={formAction}>
        <input type="hidden" name="tarea_id" value={tareaId} />
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-3 sm:col-span-1">
            <label className={labelCls}>Día</label>
            <input
              name="fecha"
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>De</label>
            <input name="hora_inicio" type="time" required defaultValue="09:00" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>A</label>
            <input name="hora_fin" type="time" required defaultValue="10:00" className={inputCls} />
          </div>
        </div>

        {state.errors.length > 0 && (
          <p className={`mt-2 text-xs ${aviso ? "text-warning" : "text-danger"}`}>
            {state.errors.join("; ")}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-app px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            Cerrar
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Apartando…" : "Apartar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
