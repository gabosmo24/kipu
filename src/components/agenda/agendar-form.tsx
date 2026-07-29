"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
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
  husosHorarios,
  type RepetirTipo,
} from "@/lib/agenda-ui";
import type { AgendaEvento } from "@/lib/agenda";
import { useModalClose } from "@/components/ui/modal";

const initial: EventoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

// Alertas fijas + "Personalizada"; el valor viaja en minutos.
const PERSONALIZADA = "custom";

export default function AgendarForm({
  evento,
  tipoInicial = "evento",
  fechaInicial,
  onDone,
}: {
  /** Si viene, se edita ese registro. */
  evento?: AgendaEvento;
  tipoInicial?: "evento" | "recordatorio";
  /** Día preseleccionado (ej. el que está abierto en el calendario). */
  fechaInicial?: string;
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
  const formRef = useRef<HTMLFormElement>(null);

  // Huso del sistema; se manda al servidor y se puede cambiar a mano.
  const [huso, setHuso] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHuso(evento?.huso_horario ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [evento]);

  useEffect(() => {
    if (state.ok) {
      if (!editar) formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, editar, onDone, cerrarModal]);

  const esEvento = tipo === "evento";
  const zonas = useMemo(() => husosHorarios(), []);
  const unidad = REPETIR.find((r) => r.key === repetir)?.unidad ?? "";

  function toggleDia(n: number) {
    setDias((prev) => (prev.includes(n) ? prev.filter((d) => d !== n) : [...prev, n].sort()));
  }

  return (
    <form ref={formRef} action={formAction}>
      {evento && <input type="hidden" name="id" value={evento.id} />}
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="todo_el_dia" value={todoElDia ? "1" : "0"} />
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="repetir_tipo" value={repetir} />
      <input type="hidden" name="alerta_minutos" value={alertaMinutos} />
      <input type="hidden" name="huso_horario" value={huso} />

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
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors ${
              tipo === k ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"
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
              <span className="font-mono text-[11px] text-muted">{color.toUpperCase()}</span>
            )}
          </div>
        </div>

        <div className={todoElDia ? "col-span-2" : ""}>
          <label className={labelCls}>Fecha</label>
          <input
            name="fecha"
            type="date"
            required
            defaultValue={evento?.fecha ?? fechaInicial ?? todayMx()}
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
            <div className="col-span-2">
              <label className={labelCls}>Huso horario</label>
              <select value={huso} onChange={(e) => setHuso(e.target.value)} className={inputCls}>
                {!zonas.includes(huso) && huso && <option value={huso}>{huso}</option>}
                {zonas.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-muted">
                Por defecto el de tu sistema. Cámbialo si el evento es en otra zona.
              </p>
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
