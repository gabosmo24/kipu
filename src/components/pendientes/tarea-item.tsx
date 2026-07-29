"use client";

import { useState, useTransition } from "react";
import { Check, ChevronRight, Pencil, Trash2, CalendarClock, Wallet } from "lucide-react";
import type { Proyecto, Tarea } from "@/lib/tareas";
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

const PRIO: Record<string, { label: string; cls: string }> = {
  alta: { label: "Alta", cls: "text-danger" },
  media: { label: "Media", cls: "text-warning" },
  baja: { label: "Baja", cls: "text-muted" },
};

function Checkbox({ checked, onClick, small = false }: { checked: boolean; onClick: () => void; small?: boolean }) {
  const s = small ? "h-4 w-4" : "h-5 w-5";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid ${s} shrink-0 place-items-center rounded border transition-colors ${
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
}: {
  tarea: Tarea;
  proyectos: Proyecto[];
  hoy: string;
  cuentas?: CuentaPago[];
}) {
  const [pending, startTransition] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const [editar, setEditar] = useState(false);
  const [pagando, setPagando] = useState(false);
  const confirmar = useConfirm();
  const hecha = tarea.estado === "hecha";
  const prio = PRIO[tarea.prioridad];
  const subHechas = tarea.subtareas.filter((s) => s.estado === "hecha").length;
  const vencida = tarea.fecha_limite && tarea.fecha_limite < hoy && !hecha;

  return (
    <li className={`rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${pending ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <Checkbox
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
              startTransition(() => alternarTarea(tarea.id, !hecha));
            }
          }}
        />
        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm ${hecha ? "text-muted line-through" : "font-medium"}`}>{tarea.titulo}</div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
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
                <CalendarClock size={11} /> {tarea.fecha_limite === hoy ? "Hoy" : tarea.fecha_limite.slice(5)}
              </span>
            )}
            {tarea.subtareas.length > 0 && (
              <button type="button" onClick={() => setAbierto((v) => !v)} className="inline-flex items-center gap-0.5 text-muted hover:text-text">
                <ChevronRight size={11} className={abierto ? "rotate-90" : ""} /> {subHechas}/{tarea.subtareas.length}
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={() => setEditar(true)} className="shrink-0 text-muted hover:text-accent" aria-label="Editar">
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
          className="shrink-0 text-muted hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {abierto && tarea.subtareas.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-line pt-2 pl-8">
          {tarea.subtareas.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <Checkbox small checked={s.estado === "hecha"} onClick={() => startTransition(() => alternarSubtarea(s.id, s.estado !== "hecha"))} />
              <span className={`text-sm ${s.estado === "hecha" ? "text-muted line-through" : ""}`}>{s.titulo}</span>
            </li>
          ))}
        </ul>
      )}

      <Modal open={editar} onClose={() => setEditar(false)} title="Editar pendiente">
        <TareaForm proyectos={proyectos} tarea={tarea} onDone={() => setEditar(false)} />
      </Modal>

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
