"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  saveRecurringAction,
  type RecurringState,
} from "@/app/finanzas/recurrentes/actions";
import { CATEGORIAS } from "@/lib/finanzas/dominio";

const initial: RecurringState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function RecurrenteForm({ onDone }: { onDone?: () => void }) {
  const [flow, setFlow] = useState<"outflow" | "inflow">("outflow");
  const [cadence, setCadence] = useState<"monthly" | "biweekly">("monthly");
  const [state, formAction, pending] = useActionState(saveRecurringAction, initial);
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const cats = CATEGORIAS.filter(
    (c) => c.tone === (flow === "inflow" ? "in" : "out") && c.key !== "traspaso"
  );

  return (
    <form ref={formRef} action={formAction}>
      <input type="hidden" name="flow" value={flow} />
      <input type="hidden" name="cadence" value={cadence} />

      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {(["outflow", "inflow"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFlow(f)}
              className={`flex-1 rounded-[6px] px-2 py-1 text-xs font-medium transition-colors ${
                flow === f ? "bg-surface text-text shadow-sm" : "text-muted"
              }`}
            >
              {f === "outflow" ? "Egreso" : "Ingreso"}
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {(["monthly", "biweekly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCadence(c)}
              className={`flex-1 rounded-[6px] px-2 py-1 text-xs font-medium transition-colors ${
                cadence === c ? "bg-surface text-text shadow-sm" : "text-muted"
              }`}
            >
              {c === "monthly" ? "Mensual" : "Quincenal"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <input name="name" required placeholder="Nombre (ej. Internet, Renta…)" autoComplete="off" className={inputCls} />
        </div>
        <input name="amount" type="number" step="0.01" placeholder="Monto (MXN)" className={inputCls} />
        <select name="category" defaultValue="" className={inputCls}>
          <option value="">Categoría</option>
          {cats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <div>
          <label className={labelCls}>Día del mes</label>
          <input name="day_of_month" type="number" min="1" max="31" className={inputCls} />
        </div>
        {cadence === "biweekly" && (
          <div>
            <label className={labelCls}>Segundo día</label>
            <input name="day_of_month_2" type="number" min="1" max="31" className={inputCls} />
          </div>
        )}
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
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Agregar recurrente"}
        </button>
      </div>
    </form>
  );
}
