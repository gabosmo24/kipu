"use client";

import { useState, useTransition } from "react";
import { Pencil, Target, Trash2 } from "lucide-react";
import type { FinancialAccount, GoalProgress } from "@/lib/finanzas/types";
import { mxn, GOAL_TYPE_LABEL } from "@/lib/finanzas/dominio";
import { deleteGoalAction } from "@/app/finanzas/presupuesto/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import ObjetivoForm from "./objetivo-form";

export default function ObjetivoItem({
  goal,
  accounts = [],
}: {
  goal: GoalProgress;
  accounts?: FinancialAccount[];
}) {
  const [pending, startTransition] = useTransition();
  const [editar, setEditar] = useState(false);
  const confirmar = useConfirm();
  const pct = Math.round(goal.pct * 100);

  return (
    <div
      className={`rounded-panel border border-line bg-surface p-4 transition-opacity ${
        pending ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Target size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{goal.name}</div>
          <div className="text-xs text-muted">{GOAL_TYPE_LABEL[goal.goal_type]}</div>
        </div>
        <button
          type="button"
          onClick={() => setEditar(true)}
          className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
          aria-label="Editar objetivo"
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: `¿Borrar el objetivo "${goal.name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () => startTransition(() => deleteGoalAction(goal.id)),
            });
          }}
          className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar objetivo"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className="text-muted">
            {mxn(goal.avance)} de {mxn(goal.target)}
          </span>
          <span className="font-medium text-accent">{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          Restante: <span className="font-mono text-text">{mxn(goal.restante)}</span>
        </span>
        {goal.eta_months != null && (
          <span>
            ETA:{" "}
            <span className="font-mono text-text">
              {goal.eta_months === 0 ? "cumplida" : `${goal.eta_months} mes${goal.eta_months === 1 ? "" : "es"}`}
            </span>
          </span>
        )}
        {goal.alcanza != null && (
          <span className={goal.alcanza ? "text-success" : "text-warning"}>
            {goal.alcanza ? "En camino a la fecha" : "Ritmo insuficiente"}
          </span>
        )}
      </div>

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={`Editar ${goal.name}`}
        icon="editar"
        wide
      >
        <ObjetivoForm accounts={accounts} goal={goal} onDone={() => setEditar(false)} />
      </Modal>
    </div>
  );
}
