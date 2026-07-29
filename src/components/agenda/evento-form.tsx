"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef } from "react";
import { agregarEventoAction, type EventoState } from "@/app/agenda/actions";

const initial: EventoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function EventoForm({ onDone }: { onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(agregarEventoAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  return (
    <form ref={formRef} action={formAction}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <input name="titulo" required placeholder="¿Qué tienes?" autoComplete="off" className={inputCls} />
        </div>
        <input name="fecha" type="date" required className={inputCls} />
        <input name="hora" type="time" className={inputCls} />
        <div className="col-span-2">
          <input name="lugar" placeholder="Lugar (opcional)" autoComplete="off" className={inputCls} />
        </div>
      </div>
      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Agregar a la agenda"}
        </button>
      </div>
    </form>
  );
}
