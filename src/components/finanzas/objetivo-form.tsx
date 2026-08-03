"use client";

import { useActionState, useRef, useState } from "react";
import { saveGoalAction, type GoalState } from "@/app/finanzas/presupuesto/actions";
import { GOAL_TYPE_LABEL, esActivo, esDeuda } from "@/lib/finanzas/dominio";
import { useCategorias } from "./categorias-context";
import type { FinancialAccount, GoalProgress } from "@/lib/finanzas/types";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import { campoCls, etiquetaCls } from "@/components/ui/campo";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: GoalState = { ok: false, errors: [] };
export default function ObjetivoForm({
  accounts,
  goal,
  onDone,
}: {
  accounts: FinancialAccount[];
  /** Si viene, el formulario edita ese objetivo. */
  goal?: GoalProgress;
  onDone?: () => void;
}) {
  const editar = !!goal;
  const [type, setType] = useState<string>(goal?.goal_type ?? "ahorro");
  const [state, formAction, pending] = useActionState(saveGoalAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const cerrarModal = useModalClose();

  useAlGuardar(state, () => {
    avisar.exito(editar ? "Objetivo actualizado" : "Objetivo creado");
    if (!editar) formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

  const isDebt = type === "pagar_deuda";
  const isReduce = type === "reducir_gasto";
  const outCats = useCategorias().filter((c) => c.tone === "out" && c.key !== "traspaso");

  return (
    <form ref={formRef} action={formAction}>
      {goal && <input type="hidden" name="id" value={goal.id} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className={etiquetaCls}>Nombre</label>
          <input
            maxLength={60}
            name="name"
            required
            defaultValue={goal?.name ?? ""}
            placeholder="Ej. Fondo de emergencia"
            autoComplete="off"
            className={campoCls}
          />
        </div>
        <div>
          <label className={etiquetaCls}>Tipo de objetivo</label>
        <select name="goal_type" value={type} onChange={(e) => setType(e.target.value)} className={campoCls}>
          {Object.entries(GOAL_TYPE_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        </div>
        <div>
          <label className={etiquetaCls}>{isDebt ? "Meta (opcional)" : "Monto objetivo"}</label>
          <CampoMonto
            name="target"
            defaultValue={goal && goal.target > 0 ? goal.target.toFixed(2) : ""}
            className={campoCls}
          />
        </div>

        {isReduce ? (
          <div className="col-span-2">
            <label className={etiquetaCls}>Categoría a reducir</label>
          <select name="category" defaultValue={goal?.category ?? ""} className={campoCls}>
            <option value="">Categoría a reducir</option>
            {outCats.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          </div>
        ) : (
          <div className="col-span-2">
            <label className={etiquetaCls}>¿Sobre qué cuenta?</label>
          <select name="account_id" defaultValue={goal?.account_id ?? ""} className={campoCls}>
            <option value="">{isDebt ? "Toda la deuda" : "Todos los activos"}</option>
            {accounts
              .filter((a) => (isDebt ? esDeuda(a.kind) : esActivo(a.kind)))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          </div>
        )}
        <div className="col-span-2">
          <label className={etiquetaCls}>Fecha objetivo (opcional)</label>
          <input
            name="target_date"
            type="date"
            defaultValue={goal?.target_date ?? ""}
            className={campoCls}
          />
        </div>
      </div>

      {state.errors.length > 0 && (
        <ul className="mt-3 text-xs text-danger">
          {state.errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Crear objetivo"}
        </button>
      </div>
    </form>
  );
}
