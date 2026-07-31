"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { X, Wallet, Tag, Link2 } from "lucide-react";
import { useCategorias } from "@/components/finanzas/categorias-context";
import {
  crearTareaAction,
  editarTareaAction,
  type TareaState,
} from "@/app/pendientes/actions";
import type { Etiqueta, Proyecto, Tarea } from "@/lib/tareas";
import CampoMonto from "@/components/ui/campo-monto";

const initial: TareaState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function TareaForm({
  proyectos,
  tarea,
  proyectoInicial,
  etiquetasDisponibles = [],
  candidatas = [],
  onDone,
}: {
  proyectos: Proyecto[];
  tarea?: Tarea;
  proyectoInicial?: string;
  /** Catálogo del usuario, para sugerir mientras escribe. */
  etiquetasDisponibles?: Etiqueta[];
  /** Otras tareas abiertas que pueden bloquear a esta. */
  candidatas?: Array<{ id: number; titulo: string }>;
  onDone?: () => void;
}) {
  const editar = !!tarea;
  const catalogo = useCategorias();
  const [state, formAction, pending] = useActionState(
    editar ? editarTareaAction : crearTareaAction,
    initial
  );
  const [esPago, setEsPago] = useState(tarea?.monto != null);
  const [subtareas, setSubtareas] = useState<string[]>([]);
  const [sub, setSub] = useState("");
  const [etiquetas, setEtiquetas] = useState<string[]>(
    tarea?.etiquetas.map((e) => e.nombre) ?? []
  );
  const [etiqueta, setEtiqueta] = useState("");
  const [depende, setDepende] = useState<number[]>(
    tarea?.depende_de.map((d) => d.id) ?? []
  );
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  // Ni ella misma ni las que ya están puestas.
  const porElegir = candidatas.filter((c) => c.id !== tarea?.id && !depende.includes(c.id));
  const tituloDe = (id: number) =>
    candidatas.find((c) => c.id === id)?.titulo ??
    tarea?.depende_de.find((d) => d.id === id)?.titulo ??
    `#${id}`;

  function addEtiqueta(valor?: string) {
    const v = (valor ?? etiqueta).trim();
    if (!v) return;
    // Sin repetir, sin importar mayúsculas.
    if (!etiquetas.some((e) => e.toLowerCase() === v.toLowerCase())) {
      setEtiquetas((s) => [...s, v]);
    }
    setEtiqueta("");
  }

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

        <div>
          <label className={labelCls}>
            <Tag size={11} className="mr-1 inline" /> Etiquetas
          </label>
          <input
            list="etiquetas-sugeridas"
            value={etiqueta}
            onChange={(e) => setEtiqueta(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addEtiqueta();
              }
            }}
            onBlur={() => addEtiqueta()}
            placeholder="Escribe y Enter (ej. casa, urgente)"
            autoComplete="off"
            className={inputCls}
          />
          <datalist id="etiquetas-sugeridas">
            {etiquetasDisponibles.map((e) => (
              <option key={e.id} value={e.nombre} />
            ))}
          </datalist>
          {etiquetas.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {etiquetas.map((e) => (
                <span
                  key={e}
                  className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-1 text-xs text-accent"
                >
                  <input type="hidden" name="etiqueta" value={e} />
                  {e}
                  <button
                    type="button"
                    onClick={() => setEtiquetas((arr) => arr.filter((x) => x !== e))}
                    className="opacity-70 hover:opacity-100"
                    aria-label={`Quitar ${e}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {(porElegir.length > 0 || depende.length > 0) && (
          <div>
            <label className={labelCls}>
              <Link2 size={11} className="mr-1 inline" /> Depende de (opcional)
            </label>
            <select
              value=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id) setDepende((d) => [...d, id]);
              }}
              className={inputCls}
            >
              <option value="">Elige un pendiente que va antes…</option>
              {porElegir.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titulo}
                </option>
              ))}
            </select>
            {depende.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {depende.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-1 text-xs"
                  >
                    <input type="hidden" name="depende_de" value={id} />
                    {tituloDe(id)}
                    <button
                      type="button"
                      onClick={() => setDepende((d) => d.filter((x) => x !== id))}
                      className="area-toque text-muted hover:text-danger"
                      aria-label="Quitar dependencia"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="mt-1 text-micro text-muted">
              Mientras eso siga abierto, este pendiente se marca como bloqueado.
            </p>
          </div>
        )}

        {/* Pendiente que es un pago: se registrará en finanzas al completarlo */}
        <div className="rounded-app border border-line p-3">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              name="es_pago"
              value="1"
              checked={esPago}
              onChange={(e) => setEsPago(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <Wallet size={14} className="text-accent" />
            <span className="text-sm font-medium">Es un pago</span>
            <span className="text-xs text-muted">se registra en Finanzas al completarlo</span>
          </label>
          {esPago && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Monto (MXN)</label>
                <CampoMonto
                  name="monto"
                  defaultValue={tarea?.monto != null ? tarea.monto.toFixed(2) : ""}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Categoría</label>
                <select name="categoria" defaultValue={tarea?.categoria ?? ""} className={inputCls}>
                  <option value="">Automática</option>
                  {catalogo.filter((c) => c.tone === "out" && c.key !== "traspaso").map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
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
                    <button type="button" onClick={() => setSubtareas((arr) => arr.filter((_, j) => j !== i))} className="area-toque text-muted hover:text-danger">
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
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
