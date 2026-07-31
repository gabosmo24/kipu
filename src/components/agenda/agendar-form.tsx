"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, Plus } from "lucide-react";
import { guardarAgendaAction, type EventoState } from "@/app/agenda/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import {
  ALERTAS,
  COLORES_AGENDA,
  DIAS_SEMANA,
  ES_HEX,
  REPETIR,
  estiloPunto,
  hexAgenda,
  type RepetirTipo,
} from "@/lib/agenda-ui";
import { seAjustaAlFinDeMes } from "@/lib/agenda-repetir";
import type { AgendaEvento } from "@/lib/agenda";
import { useProyectosAgenda } from "./proyectos-context";
import { useModalClose } from "@/components/ui/modal";
import { useConfirm } from "@/components/ui/confirm";

const initial: EventoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

// Alertas fijas + "Personalizada"; el valor viaja en minutos.
const PERSONALIZADA = "custom";

/** Fin por defecto al poner fecha límite a una repetición. */
function enUnAnio(): string {
  const d = new Date(`${todayMx()}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export default function AgendarForm({
  evento,
  tipoInicial = "evento",
  fechaInicial,
  proyectoId,
  onDone,
}: {
  /** Si viene, se edita ese registro. */
  evento?: AgendaEvento;
  tipoInicial?: "evento" | "recordatorio";
  /** Día preseleccionado (ej. el que está abierto en el calendario). */
  fechaInicial?: string;
  /** Proyecto preseleccionado (ej. al agendar desde su tarjeta). */
  proyectoId?: string;
  onDone?: () => void;
}) {
  const editar = !!evento;
  const [tipo, setTipo] = useState<"evento" | "recordatorio">(evento?.tipo ?? tipoInicial);
  const [todoElDia, setTodoElDia] = useState(evento?.todo_el_dia ?? false);
  const [color, setColor] = useState(
    evento?.color ?? (tipoInicial === "recordatorio" ? "ambar" : "indigo")
  );
  // El color propio se elige con el selector nativo del sistema.
  const colorRef = useRef<HTMLInputElement>(null);
  const esPropio = ES_HEX.test(color);
  const [repetir, setRepetir] = useState<RepetirTipo>(evento?.repetir_tipo ?? "no");
  const [dias, setDias] = useState<number[]>(evento?.repetir_dias ?? []);
  const [hasta, setHasta] = useState(evento?.repetir_hasta ?? "");
  // La fecha va en estado porque de ella depende el aviso de fin de mes.
  const [fecha, setFecha] = useState(evento?.fecha_inicio ?? fechaInicial ?? todayMx());
  const ajustaFinDeMes = seAjustaAlFinDeMes(fecha, repetir);
  const alertaInicial = evento?.alerta_minutos ?? null;
  const esFija = ALERTAS.some((a) => a.minutos === alertaInicial);
  const [alerta, setAlerta] = useState<string>(
    esFija ? String(alertaInicial ?? "") : PERSONALIZADA
  );
  // La alerta personalizada se captura en minutos u horas.
  const enHoras = !esFija && alertaInicial != null && alertaInicial % 60 === 0;
  const [alertaUnidad, setAlertaUnidad] = useState<"min" | "h">(enHoras ? "h" : "min");
  const [alertaCustom, setAlertaCustom] = useState(
    esFija ? "30" : String(enHoras ? (alertaInicial ?? 60) / 60 : alertaInicial ?? 30)
  );
  const alertaMinutos =
    alerta === PERSONALIZADA
      ? String(Math.max(0, (Number(alertaCustom) || 0) * (alertaUnidad === "h" ? 60 : 1)))
      : alerta;

  const [state, formAction, pending] = useActionState(guardarAgendaAction, initial);
  const cerrarModal = useModalClose();
  const confirmar = useConfirm();
  const formRef = useRef<HTMLFormElement>(null);
  // Ya avisamos de lo del fin de mes: no volver a preguntar al reenviar.
  const avisado = useRef(false);

  // Elegir un 29, 30 o 31 tiene una consecuencia que conviene decir antes de
  // guardar: en los meses cortos la cita se recorre al último día.
  function alEnviar(e: React.FormEvent<HTMLFormElement>) {
    if (!ajustaFinDeMes || avisado.current) return;
    e.preventDefault();
    const dia = Number(fecha.slice(8, 10));
    confirmar({
      titulo: "Meses que no tienen ese día",
      mensaje:
        repetir === "anual"
          ? "Elegiste el 29 de febrero. Los años que no son bisiestos se tomará el 28."
          : `Elegiste el día ${dia}. En los meses que no llegan a ese día se tomará el último (por ejemplo, el 30 de abril o el 28 de febrero).`,
      confirmLabel: "Entendido",
      onConfirm: () => {
        avisado.current = true;
        formRef.current?.requestSubmit();
      },
    });
  }

  useEffect(() => {
    if (state.ok) {
      if (!editar) formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, editar, onDone, cerrarModal]);

  const esEvento = tipo === "evento";
  const proyectos = useProyectosAgenda();
  const unidad = REPETIR.find((r) => r.key === repetir)?.unidad ?? "";

  function toggleDia(n: number) {
    setDias((prev) => (prev.includes(n) ? prev.filter((d) => d !== n) : [...prev, n].sort()));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={alEnviar}>
      {evento && <input type="hidden" name="id" value={evento.id} />}
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="todo_el_dia" value={todoElDia ? "1" : "0"} />
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="repetir_tipo" value={repetir} />
      <input type="hidden" name="alerta_minutos" value={alertaMinutos} />

      {/* Doble opción, como en el calendario del teléfono */}
      <div className="mb-4 flex gap-1 rounded-app bg-surface-2 p-1">
        {(
          [
            ["evento", "Evento", CalendarDays],
            ["recordatorio", "Recordatorio", Bell],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTipo(k)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-chip px-3 py-1.5 text-sm font-medium transition-colors ${
              tipo === k ? "bg-surface text-text shadow-reposo" : "text-muted hover:text-text"
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={labelCls}>Título</label>
          <input
            name="titulo"
            required
            defaultValue={evento?.titulo ?? ""}
            placeholder={esEvento ? "Ej. Junta con el contador" : "Ej. Pagar la tenencia"}
            autoComplete="off"
            className={inputCls}
          />
        </div>

        <div className="col-span-2">
          <label className={labelCls}>Color</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLORES_AGENDA.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setColor(c.key)}
                title={c.label}
                aria-label={c.label}
                aria-pressed={color === c.key}
                style={estiloPunto(c.key)}
                className={`h-6 w-6 rounded-full transition-transform ${
                  color === c.key
                    ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface)]"
                    : "opacity-70 hover:opacity-100"
                }`}
              />
            ))}

            {/* Color personalizado: el + abre el selector del sistema */}
            <button
              type="button"
              onClick={() => colorRef.current?.click()}
              title="Color personalizado"
              aria-label="Color personalizado"
              aria-pressed={esPropio}
              style={esPropio ? estiloPunto(color) : undefined}
              className={`grid h-6 w-6 place-items-center rounded-full transition-colors ${
                esPropio
                  ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--surface)]"
                  : "border border-dashed border-line text-muted hover:border-accent hover:text-accent"
              }`}
            >
              {!esPropio && <Plus size={13} />}
            </button>
            <input
              ref={colorRef}
              type="color"
              value={hexAgenda(color)}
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

        <div className={todoElDia ? "col-span-2" : ""}>
          <label className={labelCls}>{editar && repetir !== "no" ? "Empieza" : "Fecha"}</label>
          {/* En una serie se edita el arranque, no el día que se abrió. */}
          <input
            name="fecha"
            type="date"
            required
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={inputCls}
          />
        </div>
        {!todoElDia && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>De</label>
              <input
                name="hora"
                type="time"
                defaultValue={evento?.hora ?? ""}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>A</label>
              <input
                name="hora_fin"
                type="time"
                defaultValue={evento?.hora_fin ?? ""}
                className={inputCls}
              />
            </div>
          </div>
        )}
        <label className="col-span-2 -mt-1 flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={todoElDia}
            onChange={(e) => setTodoElDia(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Todo el día
        </label>

        {esEvento && (
          <div className="col-span-2">
            <label className={labelCls}>Ubicación</label>
            <input
              name="lugar"
              defaultValue={evento?.lugar ?? ""}
              placeholder="Ej. Oficina, Zoom…"
              autoComplete="off"
              className={inputCls}
            />
          </div>
        )}

        {proyectos.length > 0 && (
          <div className="col-span-2">
            <label className={labelCls}>Proyecto</label>
            <select
              name="proyecto_id"
              defaultValue={evento?.proyecto_id ?? proyectoId ?? ""}
              className={inputCls}
            >
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <p className="mt-1 text-micro text-muted">
              Si lo ligas a un proyecto, aparecerá en su agenda.
            </p>
          </div>
        )}

        <div className={alerta === PERSONALIZADA ? "" : "col-span-2"}>
          <label className={labelCls}>Alerta</label>
          <select value={alerta} onChange={(e) => setAlerta(e.target.value)} className={inputCls}>
            {ALERTAS.map((a) => (
              <option key={String(a.minutos)} value={a.minutos == null ? "" : String(a.minutos)}>
                {a.label}
              </option>
            ))}
            <option value={PERSONALIZADA}>Personalizada…</option>
          </select>
        </div>
        {alerta === PERSONALIZADA && (
          <div>
            <label className={labelCls}>Antes del evento</label>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                value={alertaCustom}
                onChange={(e) => setAlertaCustom(e.target.value)}
                className={inputCls}
              />
              <select
                value={alertaUnidad}
                onChange={(e) => setAlertaUnidad(e.target.value as "min" | "h")}
                className={`${inputCls} w-28`}
              >
                <option value="min">minutos</option>
                <option value="h">horas</option>
              </select>
            </div>
          </div>
        )}

        <div className={repetir === "no" ? "col-span-2" : ""}>
          <label className={labelCls}>Repetir</label>
          <select
            value={repetir}
            onChange={(e) => setRepetir(e.target.value as RepetirTipo)}
            className={inputCls}
          >
            {REPETIR.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        {repetir !== "no" && (
          <div>
            <label className={labelCls}>Cada</label>
            <div className="flex items-center gap-2">
              <input
                name="repetir_cada"
                type="number"
                min="1"
                max="99"
                defaultValue={evento?.repetir_cada ?? 1}
                className={inputCls}
              />
              <span className="shrink-0 text-xs text-muted">{unidad}</span>
            </div>
          </div>
        )}
        {repetir === "semanal" && (
          <div className="col-span-2 -mt-1">
            <label className={labelCls}>¿Qué días?</label>
            <div className="flex gap-1.5">
              {DIAS_SEMANA.map((d, i) => (
                <label
                  key={i}
                  className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full border text-xs font-medium transition-colors ${
                    dias.includes(d.n)
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line text-muted hover:text-text"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="repetir_dias"
                    value={d.n}
                    checked={dias.includes(d.n)}
                    onChange={() => toggleDia(d.n)}
                    className="sr-only"
                  />
                  {d.corto}
                </label>
              ))}
            </div>
          </div>
        )}

        {ajustaFinDeMes && (
          <p className="col-span-2 -mt-1 text-micro text-muted">
            {repetir === "anual"
              ? "Los años que no son bisiestos se tomará el 28 de febrero."
              : `Los meses que no llegan al día ${Number(fecha.slice(8, 10))} se tomará el último del mes.`}
          </p>
        )}

        {repetir !== "no" && (
          <div className="col-span-2 -mt-1">
            <label className={labelCls}>Termina</label>
            <div className="flex gap-2">
              <select
                value={hasta ? "fecha" : "nunca"}
                onChange={(e) => setHasta(e.target.value === "fecha" ? enUnAnio() : "")}
                className={inputCls}
              >
                <option value="nunca">Nunca</option>
                <option value="fecha">En una fecha</option>
              </select>
              {hasta && (
                <input
                  name="repetir_hasta"
                  type="date"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  className={inputCls}
                />
              )}
            </div>
          </div>
        )}

        {esEvento && (
          <>
            <div className="col-span-2">
              <label className={labelCls}>Notas</label>
              <textarea
                name="notas"
                rows={2}
                defaultValue={evento?.notas ?? ""}
                placeholder="Lo que quieras recordar del evento"
                className={`${inputCls} resize-y`}
              />
            </div>
          </>
        )}
      </div>

      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={cerrarModal}
          className="rounded-app px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 active:scale-[0.98]"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
