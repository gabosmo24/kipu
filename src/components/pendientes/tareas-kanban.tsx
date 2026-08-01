"use client";

import { useState, useTransition } from "react";
import { Check, CalendarClock, Inbox, CalendarDays, AlertTriangle, CheckCircle2 , Lock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Etiqueta, Proyecto, Tarea } from "@/lib/tareas";
import { estaBloqueada } from "@/lib/tareas-ui";
import { alternarTarea, revertirPagoTarea } from "@/app/pendientes/actions";
import { money } from "@/lib/finanzas/dominio";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import TareaForm from "./tarea-form";
import PagarTareaModal, { type CuentaPago } from "./pagar-tarea-modal";
import { Tarjeta } from "@/components/ui/paneles";
import { fechaMxCorta } from "@/lib/fechas";

type ColId = "organizar" | "hoy" | "proximas" | "hechas";

const COLS: Array<{ id: ColId; label: string; icon: LucideIcon; hint: string; tono: string }> = [
  { id: "organizar", label: "Por organizar", icon: Inbox, hint: "Sin fecha límite", tono: "text-muted" },
  { id: "hoy", label: "Hoy y vencidas", icon: AlertTriangle, hint: "Requieren atención", tono: "text-danger" },
  { id: "proximas", label: "Próximas", icon: CalendarDays, hint: "Con fecha por venir", tono: "text-accent" },
  { id: "hechas", label: "Completadas", icon: CheckCircle2, hint: "Terminadas", tono: "text-success" },
];

const PRIO: Record<string, { label: string; cls: string }> = {
  alta: { label: "Alta", cls: "bg-danger/10 text-danger" },
  media: { label: "Media", cls: "bg-warning/10 text-warning" },
  baja: { label: "Baja", cls: "bg-surface-2 text-muted" },
};

function clasificar(t: Tarea, hoy: string): ColId {
  if (t.estado === "hecha") return "hechas";
  if (!t.fecha_limite) return "organizar";
  return t.fecha_limite <= hoy ? "hoy" : "proximas";
}

export default function TareasKanban({
  tareas,
  proyectos,
  hoy,
  cuentas = [],
  etiquetasDisponibles = [],
  candidatas = [],
}: {
  tareas: Tarea[];
  proyectos: Proyecto[];
  hoy: string;
  cuentas?: CuentaPago[];
  etiquetasDisponibles?: Etiqueta[];
  candidatas?: Array<{ id: number; titulo: string }>;
}) {
  const [pending, startTransition] = useTransition();
  const [editar, setEditar] = useState<Tarea | null>(null);
  const [pagando, setPagando] = useState<Tarea | null>(null);
  const confirmar = useConfirm();

  const porColumna = new Map<ColId, Tarea[]>(COLS.map((c) => [c.id, []]));
  for (const t of tareas) porColumna.get(clasificar(t, hoy))!.push(t);

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map((col) => {
          const items = porColumna.get(col.id)!;
          const Icon = col.icon;
          return (
            <Tarjeta as="section" key={col.id} padding="sm" hundida>
              <header className="mb-2 flex items-center gap-2 px-1">
                <Icon size={14} className={col.tono} />
                <h2 className="text-sm font-semibold">{col.label}</h2>
                <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-surface px-1 text-micro font-semibold text-muted">
                  {items.length}
                </span>
              </header>

              {items.length === 0 ? (
                <p className="rounded-app border border-dashed border-line px-2 py-6 text-center text-micro text-muted">
                  {col.hint}
                </p>
              ) : (
                <ul className={`flex flex-col gap-2 ${pending ? "opacity-60" : ""}`}>
                  {items.map((t) => {
                    const hecha = t.estado === "hecha";
                    const subHechas = t.subtareas.filter((s) => s.estado === "hecha").length;
                    return (
                      <li
                        key={t.id}
                        className="group rounded-app border border-line bg-surface p-2.5 transition-colors hover:border-accent"
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            aria-label={hecha ? "Reabrir" : "Completar"}
                            onClick={() => {
                              if (!hecha && t.monto != null) setPagando(t);
                              else if (hecha && t.pagado)
                                confirmar({
                                  titulo: "Reabrir pendiente",
                                  mensaje: "Se borrará el movimiento registrado en Finanzas. ¿Continuar?",
                                  peligro: true,
                                  confirmLabel: "Reabrir y borrar",
                                  onConfirm: () => startTransition(() => revertirPagoTarea(t.id)),
                                });
                              else startTransition(() => alternarTarea(t.id, !hecha));
                            }}
                            className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-chip border transition-colors ${
                              hecha ? "border-accent bg-accent text-accent-fg" : "border-line hover:border-accent"
                            }`}
                          >
                            {hecha && <Check size={11} strokeWidth={3} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditar(t)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className={`block text-sm ${hecha ? "text-muted line-through" : "font-medium"}`}>
                              {estaBloqueada(t) && (
                                <Lock
                                  size={11}
                                  className="mr-1 inline align-[-1px] text-warning"
                                  aria-label="Bloqueado"
                                />
                              )}
                              {t.titulo}
                            </span>
                          </button>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
                          {t.etiquetas.map((e) => (
                            <span
                              key={e.id}
                              className="rounded-full px-1.5 py-0.5 text-micro font-medium"
                              style={{ backgroundColor: `${e.color}1f`, color: e.color }}
                            >
                              {e.nombre}
                            </span>
                          ))}
                          {t.bloques.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-micro text-accent">
                              <CalendarClock size={10} />
                              {t.bloques[0].hora_inicio}
                            </span>
                          )}
                          {t.proyecto_nombre && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-1.5 py-0.5 text-micro text-muted">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: t.proyecto_color ?? "var(--accent)" }}
                              />
                              {t.proyecto_nombre}
                            </span>
                          )}
                          {t.monto != null && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 font-mono text-micro text-accent">
                              {money(t.monto)}
                            </span>
                          )}
                          {t.prioridad !== "media" && (
                            <span className={`rounded-full px-1.5 py-0.5 text-micro font-medium ${PRIO[t.prioridad].cls}`}>
                              {PRIO[t.prioridad].label}
                            </span>
                          )}
                          {t.fecha_limite && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-micro ${
                                t.fecha_limite <= hoy && !hecha ? "text-danger" : "text-muted"
                              }`}
                            >
                              <CalendarClock size={10} />
                              {t.fecha_limite === hoy ? "Hoy" : fechaMxCorta(t.fecha_limite)}
                            </span>
                          )}
                          {t.subtareas.length > 0 && (
                            <span className="text-micro text-muted">
                              {subHechas}/{t.subtareas.length}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Tarjeta>
          );
        })}
      </div>

      <Modal open={editar !== null} onClose={() => setEditar(null)} title="Editar pendiente">
        {editar && (
          <TareaForm
            proyectos={proyectos}
            tarea={editar}
            etiquetasDisponibles={etiquetasDisponibles}
            candidatas={candidatas}
            onDone={() => setEditar(null)}
          />
        )}
      </Modal>

      {pagando && (
        <PagarTareaModal
          open
          onClose={() => setPagando(null)}
          tareaId={pagando.id}
          titulo={pagando.titulo}
          monto={pagando.monto}
          cuentas={cuentas}
        />
      )}
    </>
  );
}
