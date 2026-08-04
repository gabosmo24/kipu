"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useId, useRef, useState } from "react";
import { X, Wallet, Tag, Link2 } from "lucide-react";
import { useCategorias } from "@/components/finanzas/categorias-context";
import {
  crearTareaAction,
  editarTareaAction,
  type TareaState,
} from "@/app/pendientes/actions";
import type { Etiqueta, Proyecto, Tarea } from "@/lib/tareas";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls, etiquetaCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { Chip } from "@/components/ui/chip";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: TareaState = { ok: false, errors: [] };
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
  const errorTituloId = useId();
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

  useAlGuardar(state, () => {
    avisar.exito(editar ? "Pendiente actualizado" : "Pendiente creado");
    formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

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
      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, también en error, y sin remontar con los valores devueltos
          señalar el fallo vendría con borrar todo lo tecleado. */}
      <div className="space-y-3" key={state.intento ?? 0}>
        {/* Este campo va sin `Campo`: es la línea grande de captura rápida y
            una etiqueta encima le quitaría el sitio. El nombre lo pone el
            `aria-label`; lo que faltaba era enlazar el error, que se marcaba
            con `aria-invalid` pero sin decir cuál era. */}
        <div>
          <input
            name="titulo"
            required
            autoFocus
            aria-label="¿Qué tienes pendiente?"
            aria-invalid={state.campos?.titulo ? true : undefined}
            aria-describedby={state.campos?.titulo ? errorTituloId : undefined}
            placeholder="¿Qué tienes pendiente?"
            defaultValue={state.valores?.titulo ?? tarea?.titulo}
            autoComplete="off"
            className={campoCls}
          />
          {state.campos?.titulo && (
            <p id={errorTituloId} className="mt-1 text-micro leading-snug text-danger">
              {state.campos.titulo}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Proyecto">
            <select
              name="proyecto_id"
              defaultValue={
                state.valores?.proyecto_id ?? tarea?.proyecto_id ?? proyectoInicial ?? ""
              }
              className={campoCls}
            >
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Prioridad">
            <select
              name="prioridad"
              defaultValue={state.valores?.prioridad ?? tarea?.prioridad ?? "media"}
              className={campoCls}
            >
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </Campo>
        </div>
        <Campo label="Fecha límite (opcional)" error={state.campos?.fecha_limite}>
          <input
            name="fecha_limite"
            type="date"
            defaultValue={state.valores?.fecha_limite ?? tarea?.fecha_limite ?? ""}
            className={campoCls}
          />
        </Campo>

        {/* Grupo y no campo: el input escribe una etiqueta, pero al lado
            viven las ya puestas con su botón de quitar. */}
        <div role="group" aria-label="Etiquetas">
          <span className={etiquetaCls}>
            <Tag size={11} className="mr-1 inline" /> Etiquetas
          </span>
          <input
            aria-label="Escribe una etiqueta"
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
            className={campoCls}
          />
          <datalist id="etiquetas-sugeridas">
            {etiquetasDisponibles.map((e) => (
              <option key={e.id} value={e.nombre} />
            ))}
          </datalist>
          {etiquetas.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {etiquetas.map((e) => (
                <Chip key={e} tono="accent" tamano="md">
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
                </Chip>
              ))}
            </div>
          )}
        </div>

        {(porElegir.length > 0 || depende.length > 0) && (
          <div>
            <span className={etiquetaCls}>
              <Link2 size={11} className="mr-1 inline" /> Depende de (opcional)
            </span>
            <select
              value=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id) setDepende((d) => [...d, id]);
              }}
              className={campoCls}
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
                  <Chip key={id} tamano="md">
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
                  </Chip>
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
              <Campo label="Monto (MXN)" error={state.campos?.monto}>
                <CampoMonto
                  name="monto"
                  defaultValue={
                    state.valores?.monto ?? (tarea?.monto != null ? tarea.monto.toFixed(2) : "")
                  }
                  className={campoCls}
                />
              </Campo>
              <Campo label="Categoría">
                <select
                  name="categoria"
                  defaultValue={state.valores?.categoria ?? tarea?.categoria ?? ""}
                  className={campoCls}
                >
                  <option value="">Automática</option>
                  {catalogo.filter((c) => c.tone === "out" && c.key !== "traspaso").map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Campo>
            </div>
          )}
        </div>

        {!editar && (
          <div role="group" aria-label="Subtareas">
            <span className={etiquetaCls}>Subtareas (opcional)</span>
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
                aria-label="Agregar subtarea"
                placeholder="Agregar subtarea y Enter"
                className={campoCls}
              />
              {/* Sin `py`: se estira al alto del campo de al lado, que es de
                  lo que depende. Con el padding del sistema dejaría de calzar. */}
              <button type="button" onClick={addSub} className="rounded-app border border-line px-3 text-sm text-muted hover:text-text">
                +
              </button>
            </div>
            {subtareas.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {subtareas.map((s, i) => (
                  <Chip key={i} tamano="md">
                    <input type="hidden" name="subtarea" value={s} />
                    {s}
                    <button type="button" onClick={() => setSubtareas((arr) => arr.filter((_, j) => j !== i))} className="area-toque text-muted hover:text-danger">
                      <X size={12} />
                    </button>
                  </Chip>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <MensajeError errores={state.errors} />
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : editar ? "Guardar" : "Crear pendiente"}
        </button>
      </div>
    </form>
  );
}
