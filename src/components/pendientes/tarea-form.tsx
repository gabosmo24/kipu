"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  crearTareaAction,
  editarTareaAction,
  type TareaState,
} from "@/app/pendientes/actions";
import type { Proyecto, Tarea } from "@/lib/tareas";

const initial: TareaState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function TareaForm({
  proyectos,
  tarea,
  proyectoInicial,
  onDone,
}: {
  proyectos: Proyecto[];
  tarea?: Tarea;
  proyectoInicial?: string;
  onDone?: () => void;
}) {
  const editar = !!tarea;
  const [state, formAction, pending] = useActionState(
    editar ? editarTareaAction : crearTareaAction,
    initial
  );
  const [subtareas, setSubtareas] = useState<string[]>([]);
  const [sub, setSub] = useState("");
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  function addSub() {
    const v = sub.trim();
    if (v) {
      setSubtareas((s) => [...s, v]);
      setSub("");
    }
  }

  return (
    <form ref={formRef} action={formAction}>
      {editar && <input type="hidden" name="id" value={tarea!.id} />}
      <div className="space-y-3">
        <input
          name="titulo"
          required
          autoFocus
          placeholder="¿Qué tienes pendiente?"
          defaultValue={tarea?.titulo}
          autoComplete="off"
          className={inputCls}
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Proyecto</label>
            <select name="proyecto_id" defaultValue={tarea?.proyecto_id ?? proyectoInicial ?? ""} className={inputCls}>
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Prioridad</label>
            <select name="prioridad" defaultValue={tarea?.prioridad ?? "media"} className={inputCls}>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Fecha límite (opcional)</label>
          <input name="fecha_limite" type="date" defaultValue={tarea?.fecha_limite ?? ""} className={inputCls} />
        </div>

        {!editar && (
          <div>
            <label className={labelCls}>Subtareas (opcional)</label>
            <div className="flex gap-2">
              <input
                value={sub}
                onChange={(e) => setSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSub();
                  }
                }}
                placeholder="Agregar subtarea y Enter"
                className={inputCls}
              />
              <button type="button" onClick={addSub} className="rounded-app border border-line px-3 text-sm text-muted hover:text-text">
                +
              </button>
            </div>
            {subtareas.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {subtareas.map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-1 text-xs">
                    <input type="hidden" name="subtarea" value={s} />
                    {s}
                    <button type="button" onClick={() => setSubtareas((arr) => arr.filter((_, j) => j !== i))} className="text-muted hover:text-danger">
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : editar ? "Guardar" : "Crear pendiente"}
        </button>
      </div>
    </form>
  );
}
