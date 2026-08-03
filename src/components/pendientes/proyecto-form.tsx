"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { crearProyectoAction, type ProyectoState } from "@/app/pendientes/actions";
import { ES_HEX } from "@/lib/agenda-ui";
import Campo, { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: ProyectoState = { ok: false, errors: [] };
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
  useAlGuardar(state, () => {
    avisar.exito("Proyecto creado");
    formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <input type="hidden" name="color" value={color} />
      <input name="nombre" required autoFocus aria-label="Nombre del proyecto"
          aria-invalid={state.campos?.nombre ? true : undefined} placeholder="Nombre del proyecto" autoComplete="off" className={campoCls} />
      <div role="group" aria-label="Color">
        <span className={etiquetaCls}>Color</span>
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
      <Campo label="Fecha objetivo (opcional)">
        <input name="fecha_objetivo" type="date" className={campoCls} />
      </Campo>
      <MensajeError errores={state.errors} />
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className={clasesBoton()}>
          {pending ? "Creando…" : "Crear proyecto"}
        </button>
      </div>
    </form>
  );
}
