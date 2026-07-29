"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef } from "react";
import { crearProyectoAction, type ProyectoState } from "@/app/pendientes/actions";

const initial: ProyectoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

const COLORES = ["#0d9488", "#2563ff", "#e0408a", "#f5a524", "#16a34a", "#dc2626", "#8b5cf6"];

export default function ProyectoForm({ onDone }: { onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(crearProyectoAction, initial);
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
    <form ref={formRef} action={formAction} className="space-y-3">
      <input name="nombre" required autoFocus placeholder="Nombre del proyecto" autoComplete="off" className={inputCls} />
      <div>
        <label className={labelCls}>Color</label>
        <div className="flex gap-2">
          {COLORES.map((c, i) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="color" value={c} defaultChecked={i === 0} className="peer sr-only" />
              <span className="block h-7 w-7 rounded-full ring-2 ring-transparent peer-checked:ring-accent" style={{ background: c }} />
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className={labelCls}>Fecha objetivo (opcional)</label>
        <input name="fecha_objetivo" type="date" className={inputCls} />
      </div>
      {state.errors.length > 0 && <p className="text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50">
          {pending ? "Creando…" : "Crear proyecto"}
        </button>
      </div>
    </form>
  );
}
