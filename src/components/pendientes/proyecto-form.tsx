"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { crearProyectoAction, type ProyectoState } from "@/app/pendientes/actions";
import { ES_HEX } from "@/lib/agenda-ui";

const initial: ProyectoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

const COLORES = ["#0d9488", "#2563ff", "#e0408a", "#f5a524", "#16a34a", "#dc2626", "#8b5cf6"];

export default function ProyectoForm({ onDone }: { onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(crearProyectoAction, initial);
  const [color, setColor] = useState(COLORES[0]);
  // El color propio se elige con el selector nativo del sistema, igual que en
  // la agenda: el + solo lo abre.
  const colorRef = useRef<HTMLInputElement>(null);
  const esPropio = !COLORES.includes(color) && ES_HEX.test(color);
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
      <input type="hidden" name="color" value={color} />
      <input name="nombre" required autoFocus placeholder="Nombre del proyecto" autoComplete="off" className={inputCls} />
      <div>
        <label className={labelCls}>Color</label>
        <div className="flex flex-wrap items-center gap-2">
          {COLORES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              style={{ background: c }}
              className={`h-7 w-7 rounded-full transition-transform ${
                color === c
                  ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface)]"
                  : "opacity-80 hover:opacity-100"
              }`}
            />
          ))}

          <button
            type="button"
            onClick={() => colorRef.current?.click()}
            title="Color personalizado"
            aria-label="Color personalizado"
            aria-pressed={esPropio}
            style={esPropio ? { background: color } : undefined}
            className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
              esPropio
                ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface)]"
                : "border border-dashed border-line text-muted hover:border-accent hover:text-accent"
            }`}
          >
            {!esPropio && <Plus size={14} />}
          </button>
          <input
            ref={colorRef}
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="sr-only"
            aria-hidden
            tabIndex={-1}
          />
          {esPropio && (
            <span className="font-mono text-micro text-muted">{color.toUpperCase()}</span>
          )}
        </div>
      </div>
      <div>
        <label className={labelCls}>Fecha objetivo (opcional)</label>
        <input name="fecha_objetivo" type="date" className={inputCls} />
      </div>
      {state.errors.length > 0 && <p role="alert" className="text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50">
          {pending ? "Creando…" : "Crear proyecto"}
        </button>
      </div>
    </form>
  );
}
