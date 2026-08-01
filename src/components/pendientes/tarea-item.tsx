"use client";

import { useState, useTransition } from "react";
import {
  Check,
  ChevronRight,
  Pencil,
  Trash2,
  CalendarClock,
  Wallet,
  Lock,
  CalendarPlus,
} from "lucide-react";
import type { Etiqueta, Proyecto, Tarea } from "@/lib/tareas";
import { estaBloqueada } from "@/lib/tareas-ui";
import BloquesModal from "./bloques-modal";
import {
  alternarTarea,
  alternarSubtarea,
  borrarTarea,
  revertirPagoTarea,
} from "@/app/pendientes/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import TareaForm from "./tarea-form";
import PagarTareaModal, { type CuentaPago } from "./pagar-tarea-modal";
import { money } from "@/lib/finanzas/dominio";
import { fechaMxCorta } from "@/lib/fechas";

const PRIO: Record<string, { label: string; cls: string }> = {
  alta: { label: "Alta", cls: "text-danger" },
  media: { label: "Media", cls: "text-warning" },
  baja: { label: "Baja", cls: "text-muted" },
};

/**
 * Casilla de completar. Es el control principal del módulo, así que se anuncia
 * como casilla y no como "botón" a secas: `role="checkbox"` la nombra,
 * `aria-checked` dice si está marcada y `etiqueta` da de qué tarea se trata.
 * La caja de toque va a 32 px aunque el dibujo mida 16 o 20: el objetivo
 * clicable no tiene por qué medir lo mismo que lo que se ve.
 */
function Checkbox({
  checked,
  onClick,
  etiqueta,
  small = false,
}: {
  checked: boolean;
  onClick: () => void;
  etiqueta: string;
  small?: boolean;
}) {
  const s = small ? "h-4 w-4" : "h-5 w-5";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={etiqueta}
      onClick={onClick}
      className={`grid ${s} shrink-0 place-items-center rounded-chip border transition-colors before:absolute before:-inset-1.5 before:content-[''] relative ${
        checked ? "border-accent bg-accent text-accent-fg" : "border-line hover:border-accent"
      }`}
    >
      {checked && <Check size={small ? 11 : 13} strokeWidth={3} />}
    </button>
  );
}

export default function TareaItem({
  tarea,
  proyectos,
  hoy,
  cuentas = [],
  etiquetasDisponibles = [],
  candidatas = [],
}: {
  tarea: Tarea;
  proyectos: Proyecto[];
  hoy: string;
  cuentas?: CuentaPago[];
  etiquetasDisponibles?: Etiqueta[];
  candidatas?: Array<{ id: number; titulo: string }>;
}) {
  const [pending, startTransition] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const [editar, setEditar] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [apartando, setApartando] = useState(false);
  const confirmar = useConfirm();
  const hecha = tarea.estado === "hecha";
  const prio = PRIO[tarea.prioridad];
  const subHechas = tarea.subtareas.filter((s) => s.estado === "hecha").length;
  const vencida = tarea.fecha_limite && tarea.fecha_limite < hoy && !hecha;
  const bloqueada = estaBloqueada(tarea);
  const pendientesQueBloquean = tarea.depende_de.filter((d) => d.estado === "abierta");
  const proximoBloque = tarea.bloques.find((b) => b.fecha >= hoy) ?? tarea.bloques[0];

  // Completar algo bloqueado se permite, pero avisando: la dependencia es una
  // guía, no una traba.
  function completar() {
    const marcar = () => startTransition(() => alternarTarea(tarea.id, !hecha));
    if (bloqueada) {
      confirmar({
        titulo: "Sigue bloqueado",
        mensaje: `Antes va ${pendientesQueBloquean
          .map((d) => `“${d.titulo}”`)
          .join(", ")}. ¿Marcarlo hecho de todos modos?`,
        confirmLabel: "Marcar hecho",
        onConfirm: marcar,
      });
      return;
    }
    marcar();
  }

  return (
    <li className={`rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${pending ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <Checkbox
          etiqueta={hecha ? `Marcar "${tarea.titulo}" como pendiente` : `Completar "${tarea.titulo}"`}
          checked={hecha}
          onClick={() => {
            const esPago = tarea.monto != null;
            if (!hecha && esPago) {
              setPagando(true);
            } else if (hecha && tarea.pagado) {
              confirmar({
                titulo: "Reabrir pendiente",
                mensaje: "Se borrará el movimiento que se registró en Finanzas. ¿Continuar?",
                peligro: true,
                confirmLabel: "Reabrir y borrar",
                onConfirm: () => startTransition(() => revertirPagoTarea(tarea.id)),
              });
            } else {
              completar();
            }
          }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {bloqueada && (
              <Lock size={12} className="shrink-0 text-warning" aria-label="Bloqueado" />
            )}
            <span className={`truncate text-sm ${hecha ? "text-muted line-through" : "font-medium"}`}>
              {tarea.titulo}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-micro">
            {tarea.proyecto_nombre && (
              <span className="inline-flex items-center gap-1 text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: tarea.proyecto_color ?? "var(--accent)" }} />
                {tarea.proyecto_nombre}
              </span>
            )}
            {tarea.monto != null && (
              <span className="inline-flex items-center gap-0.5 font-mono text-accent">
                <Wallet size={11} /> {money(tarea.monto)}
              </span>
            )}
            {tarea.prioridad !== "media" && <span className={prio.cls}>{prio.label}</span>}
            {tarea.fecha_limite && (
              <span className={`inline-flex items-center gap-0.5 ${vencida ? "text-danger" : "text-muted"}`}>
                <CalendarClock size={11} /> {tarea.fecha_limite === hoy ? "Hoy" : fechaMxCorta(tarea.fecha_limite)}
              </span>
            )}
            {proximoBloque && (
              <span className="inline-flex items-center gap-0.5 text-accent">
                <CalendarClock size={11} />
                {proximoBloque.fecha === hoy ? "Hoy" : fechaMxCorta(proximoBloque.fecha)}{" "}
                {proximoBloque.hora_inicio}
                {tarea.bloques.length > 1 && ` +${tarea.bloques.length - 1}`}
              </span>
            )}
            {tarea.subtareas.length > 0 && (
              <button type="button" onClick={() => setAbierto((v) => !v)} className="inline-flex items-center gap-0.5 text-muted hover:text-text">
                <ChevronRight size={11} className={abierto ? "rotate-90" : ""} /> {subHechas}/{tarea.subtareas.length}
              </button>
            )}
          </div>

          {(tarea.etiquetas.length > 0 || bloqueada) && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {tarea.etiquetas.map((e) => (
                <span
                  key={e.id}
                  className="rounded-full px-1.5 py-0.5 text-micro font-medium"
                  style={{ backgroundColor: `${e.color}1f`, color: e.color }}
                >
                  {e.nombre}
                </span>
              ))}
              {bloqueada && (
                <span className="text-micro text-warning">
                  espera a {pendientesQueBloquean.map((d) => d.titulo).join(", ")}
                </span>
              )}
            </div>
          )}
        </div>
        {!hecha && (
          <button
            type="button"
            onClick={() => setApartando(true)}
            className="area-toque shrink-0 text-muted hover:text-accent"
            aria-label="Apartar tiempo"
            title="Apartar tiempo en la agenda"
          >
            <CalendarPlus size={14} />
          </button>
        )}
        <button type="button" onClick={() => setEditar(true)} className="area-toque shrink-0 text-muted hover:text-accent" aria-label="Editar">
          <Pencil size={14} />
        </button>
        <button
          type="button"
          onClick={() =>
            confirmar({
              mensaje: `¿Borrar el pendiente "${tarea.titulo}"${tarea.subtareas.length ? " y sus subtareas" : ""}?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () => startTransition(() => borrarTarea(tarea.id)),
            })
          }
          className="area-toque shrink-0 text-muted hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {abierto && tarea.subtareas.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-line pt-2 pl-8">
          {tarea.subtareas.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <Checkbox small etiqueta={s.estado === "hecha" ? `Marcar "${s.titulo}" como pendiente` : `Completar "${s.titulo}"`} checked={s.estado === "hecha"} onClick={() => startTransition(() => alternarSubtarea(s.id, s.estado !== "hecha"))} />
              <span className={`text-sm ${s.estado === "hecha" ? "text-muted line-through" : ""}`}>{s.titulo}</span>
            </li>
          ))}
        </ul>
      )}

      <Modal open={editar} onClose={() => setEditar(false)} title="Editar pendiente">
        <TareaForm
          proyectos={proyectos}
          tarea={tarea}
          etiquetasDisponibles={etiquetasDisponibles}
          candidatas={candidatas}
          onDone={() => setEditar(false)}
        />
      </Modal>

      <BloquesModal
        open={apartando}
        onClose={() => setApartando(false)}
        tareaId={tarea.id}
        titulo={tarea.titulo}
        bloques={tarea.bloques}
        fechaLimite={tarea.fecha_limite}
      />

      <PagarTareaModal
        open={pagando}
        onClose={() => setPagando(false)}
        tareaId={tarea.id}
        titulo={tarea.titulo}
        monto={tarea.monto}
        cuentas={cuentas}
      />
    </li>
  );
}
