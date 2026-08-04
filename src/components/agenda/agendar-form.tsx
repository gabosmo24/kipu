"use client";

import { useActionState, useRef, useState } from "react";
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
import Campo, { Grupo, campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import CampoNumero from "@/components/ui/campo-numero";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { clasesChipFiltro } from "@/components/ui/chip";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: EventoState = { ok: false, errors: [] };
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
  const intento = state.intento ?? 0;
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

  useAlGuardar(state, () => {
    avisar.exito(editar ? "Agenda actualizada" : "Agendado");
    if (!editar) formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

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
      <Segmentado className="mb-4">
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
            className={clasesSegmento(tipo === k, { lleno: true })}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </Segmentado>

      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, también cuando terminó en error, y sin remontar los campos con
          los valores devueltos señalar el fallo vendría con borrar lo tecleado.
          Va en el contenedor y no campo por campo porque aquí todo el estado
          —fecha, días, color, alerta— vive en este componente, no dentro de los
          hijos: remontarlos no pierde nada. */}
      <div className="grid grid-cols-2 gap-3" key={intento}>
        <Campo label="Título" className="col-span-2" error={state.campos?.titulo}>
          <input
            name="titulo"
            required
            defaultValue={state.valores?.titulo ?? evento?.titulo ?? ""}
            placeholder={esEvento ? "Ej. Junta con el contador" : "Ej. Pagar la tenencia"}
            autoComplete="off"
            className={campoCls}
          />
        </Campo>

        {/* Un grupo de botones no lleva `<label>`: una etiqueta nombra a UN
            control, y aquí hay ocho. */}
        <Grupo label="Color" className="col-span-2">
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
        </Grupo>

        <Campo
          label={editar && repetir !== "no" ? "Empieza" : "Fecha"}
          className={todoElDia ? "col-span-2" : ""}
          error={state.campos?.fecha}
        >
          {/* En una serie se edita el arranque, no el día que se abrió. */}
          <input
            name="fecha"
            type="date"
            required
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={campoCls}
          />
        </Campo>
        {!todoElDia && (
          <div className="grid grid-cols-2 gap-2">
            <Campo label="De" error={state.campos?.hora}>
              <input
                name="hora"
                type="time"
                defaultValue={state.valores?.hora ?? evento?.hora ?? ""}
                className={campoCls}
              />
            </Campo>
            <Campo label="A" error={state.campos?.hora_fin}>
              <input
                name="hora_fin"
                type="time"
                defaultValue={state.valores?.hora_fin ?? evento?.hora_fin ?? ""}
                className={campoCls}
              />
            </Campo>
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
          <Campo label="Ubicación" className="col-span-2">
            <input
              name="lugar"
              defaultValue={state.valores?.lugar ?? evento?.lugar ?? ""}
              placeholder="Ej. Oficina, Zoom…"
              autoComplete="off"
              className={campoCls}
            />
          </Campo>
        )}

        {proyectos.length > 0 && (
          <Campo label="Proyecto" className="col-span-2">
            <select
              name="proyecto_id"
              defaultValue={
                state.valores?.proyecto_id ?? evento?.proyecto_id ?? proyectoId ?? ""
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
            <p className="mt-1 text-micro text-muted">
              Si lo ligas a un proyecto, aparecerá en su agenda.
            </p>
          </Campo>
        )}

        <Campo label="Alerta" className={alerta === PERSONALIZADA ? "" : "col-span-2"}>
          <select
            defaultValue={alerta}
            onChange={(e) => setAlerta(e.target.value)}
            className={campoCls}
          >
            {ALERTAS.map((a) => (
              <option key={String(a.minutos)} value={a.minutos == null ? "" : String(a.minutos)}>
                {a.label}
              </option>
            ))}
            <option value={PERSONALIZADA}>Personalizada…</option>
          </select>
        </Campo>
        {/* Cantidad y unidad son dos controles para un solo dato: el grupo
            lleva el nombre y cada uno el suyo, si no el segundo se anuncia
            como un selector suelto sin decir de qué. */}
        {alerta === PERSONALIZADA && (
          <Grupo label="Antes del evento">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                aria-label="Cantidad"
                value={alertaCustom}
                onChange={(e) => setAlertaCustom(e.target.value.replace(/\D/g, ""))}
                className={campoCls}
              />
              <select
                aria-label="Unidad de tiempo"
                defaultValue={alertaUnidad}
                onChange={(e) => setAlertaUnidad(e.target.value as "min" | "h")}
                className={`${campoCls} w-28`}
              >
                <option value="min">minutos</option>
                <option value="h">horas</option>
              </select>
            </div>
          </Grupo>
        )}

        <Campo label="Repetir" className={repetir === "no" ? "col-span-2" : ""}>
          <select
            defaultValue={repetir}
            onChange={(e) => setRepetir(e.target.value as RepetirTipo)}
            className={campoCls}
          >
            {REPETIR.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </Campo>
        {repetir !== "no" && (
          <Campo label="Cada" error={state.campos?.repetir_cada}>
            <div className="flex items-center gap-2">
              {/* `type="number"` acepta `e`, `+` y `-` y devuelve cadena vacía
                  cuando no puede leerlo: escribir "2e5" mandaba nada al
                  servidor. `CampoNumero` no los deja entrar. */}
              <CampoNumero
                name="repetir_cada"
                maxLength={2}
                defaultValue={state.valores?.repetir_cada ?? evento?.repetir_cada ?? 1}
                className={campoCls}
              />
              <span className="shrink-0 text-xs text-muted">{unidad}</span>
            </div>
          </Campo>
        )}
        {repetir === "semanal" && (
          <Grupo
            label="¿Qué días?"
            className="col-span-2 -mt-1"
            error={state.campos?.repetir_dias}
          >
            <div className="flex gap-1.5">
              {DIAS_SEMANA.map((d, i) => (
                <label
                  key={i}
                  className={`${clasesChipFiltro(dias.includes(d.n), { circulo: true })} cursor-pointer`}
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
          </Grupo>
        )}

        {ajustaFinDeMes && (
          <p className="col-span-2 -mt-1 text-micro text-muted">
            {repetir === "anual"
              ? "Los años que no son bisiestos se tomará el 28 de febrero."
              : `Los meses que no llegan al día ${Number(fecha.slice(8, 10))} se tomará el último del mes.`}
          </p>
        )}

        {repetir !== "no" && (
          <Grupo
            label="Termina"
            className="col-span-2 -mt-1"
            error={state.campos?.repetir_hasta}
          >
            <div className="flex gap-2">
              <select
                aria-label="Cuándo termina la serie"
                defaultValue={hasta ? "fecha" : "nunca"}
                onChange={(e) => setHasta(e.target.value === "fecha" ? enUnAnio() : "")}
                className={campoCls}
              >
                <option value="nunca">Nunca</option>
                <option value="fecha">En una fecha</option>
              </select>
              {hasta && (
                <input
                  name="repetir_hasta"
                  type="date"
                  aria-label="Fecha en que termina"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  className={campoCls}
                />
              )}
            </div>
          </Grupo>
        )}

        {esEvento && (
          <>
            <Campo label="Notas" className="col-span-2">
              <textarea
                name="notas"
                rows={2}
                defaultValue={state.valores?.notas ?? evento?.notas ?? ""}
                placeholder="Lo que quieras recordar del evento"
                className={`${campoCls} resize-y`}
              />
            </Campo>
          </>
        )}
      </div>

      {/* Aquí abajo ya solo cae lo que no es de ningún campo. Todo lo que el
          esquema sabe señalar se pinta junto a su control. */}
      <MensajeError errores={state.errors} />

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
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
