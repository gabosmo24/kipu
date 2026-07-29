"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  saveRecurringAction,
  type RecurringState,
} from "@/app/finanzas/recurrentes/actions";
import { useCategorias } from "./categorias-context";
import type { FinancialAccount, RecurringItem } from "@/lib/finanzas/types";
import { esActivo, KIND_LABEL } from "@/lib/finanzas/dominio";

const initial: RecurringState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function RecurrenteForm({
  item,
  flowFijo,
  accounts = [],
  onDone,
}: {
  /** Si viene, el formulario edita ese recurrente. */
  item?: RecurringItem;
  /** Fija ingreso/egreso y oculta el selector. */
  flowFijo?: "outflow" | "inflow";
  /** Cuentas para la forma de pago / cuenta destino. */
  accounts?: FinancialAccount[];
  onDone?: () => void;
}) {
  const [flow, setFlow] = useState<"outflow" | "inflow">(item?.flow ?? flowFijo ?? "outflow");
  const [cadence, setCadence] = useState<"monthly" | "biweekly">(item?.cadence ?? "monthly");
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

  const catalogo = useCategorias();
  // Egreso: de dónde sale (débito, efectivo o tarjeta). Ingreso: a dónde entra.
  const cuentas = accounts.filter((a) =>
    flow === "inflow" ? esActivo(a.kind) : esActivo(a.kind) || a.kind === "credit_card"
  );
  const cats = catalogo.filter(
    (c) => c.tone === (flow === "inflow" ? "in" : "out") && c.key !== "traspaso"
  );

  return (
    <form ref={formRef} action={formAction}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="flow" value={flow} />
      <input type="hidden" name="cadence" value={cadence} />

      <div className={`mb-3 grid gap-2 ${flowFijo ? "grid-cols-1" : "grid-cols-2"}`}>
        {!flowFijo && (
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
        )}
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
          <input
            name="name"
            required
            defaultValue={item?.name ?? ""}
            placeholder="Nombre (ej. Internet, Renta…)"
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <input
          name="amount"
          type="number"
          step="0.01"
          defaultValue={item ? item.amount.toFixed(2) : ""}
          placeholder="Monto (MXN)"
          className={inputCls}
        />
        <select name="category" defaultValue={item?.category ?? ""} className={inputCls}>
          <option value="">Categoría</option>
          {cats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        {cuentas.length > 0 && (
          <div className="col-span-2">
            <label className={labelCls}>
              {flow === "inflow" ? "¿A qué cuenta entra?" : "Forma de pago"}
            </label>
            <select
              name="account_id"
              defaultValue={item?.account_id ?? ""}
              className={inputCls}
            >
              <option value="">Sin especificar</option>
              {cuentas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {KIND_LABEL[a.kind] ?? a.kind}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-muted">
              {flow === "inflow"
                ? "Sirve para llevar el control de esa cuenta."
                : "Si va en tarjeta, se refleja en el gasto de esa tarjeta."}
            </p>
          </div>
        )}
        <div>
          <label className={labelCls}>Día del mes</label>
          <input
            name="day_of_month"
            type="number"
            min="1"
            max="31"
            defaultValue={item?.day_of_month ?? ""}
            className={inputCls}
          />
        </div>
        {cadence === "biweekly" && (
          <div>
            <label className={labelCls}>Segundo día</label>
            <input
              name="day_of_month_2"
              type="number"
              min="1"
              max="31"
              defaultValue={item?.day_of_month_2 ?? ""}
              className={inputCls}
            />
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
          {pending ? "Guardando…" : item ? "Guardar cambios" : "Agregar recurrente"}
        </button>
      </div>
    </form>
  );
}
