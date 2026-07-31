"use client";

import { useState } from "react";
import { mxn } from "@/lib/finanzas/dominio";

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

/** Selector "una sola exhibición" vs "a meses". Emite los campos `plan` y
 *  `installments_total` para el server action. Lo usan Por cobrar y el
 *  movimiento marcado como espejo. */
export default function PlanCobro({
  montoTotal,
  defaultMeses = 3,
  defaultPlan = "single",
  onPlanChange,
}: {
  /** Total en pesos, solo para mostrar la mensualidad estimada. */
  montoTotal?: number | null;
  defaultMeses?: number;
  defaultPlan?: "single" | "msi";
  /** Para que el formulario ajuste sus rótulos (ej. "Primer pago"). */
  onPlanChange?: (plan: "single" | "msi") => void;
}) {
  const [plan, setPlan] = useState<"single" | "msi">(defaultPlan);
  const [meses, setMeses] = useState(String(defaultMeses));

  const n = Number(meses);
  const mensual =
    plan === "msi" && montoTotal && Number.isFinite(n) && n > 1 ? montoTotal / n : null;

  return (
    <>
      <input type="hidden" name="plan" value={plan} />
      <div className="col-span-2">
        <div className="flex gap-1 rounded-app bg-surface-2 p-1">
          {(
            [
              ["single", "Una sola exhibición"],
              ["msi", "A meses"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setPlan(k);
                onPlanChange?.(k);
              }}
              className={`flex-1 rounded-chip px-2 py-1.5 text-xs font-medium transition-colors ${
                plan === k ? "bg-surface text-text shadow-reposo" : "text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {plan === "msi" && (
        <div className="col-span-2 grid grid-cols-2 items-center gap-3">
          <input
            name="installments_total"
            type="number"
            min="2"
            max="60"
            value={meses}
            onChange={(e) => setMeses(e.target.value)}
            placeholder="Meses"
            aria-label="Número de mensualidades"
            className={inputCls}
          />
          <p className="text-micro text-muted">
            {mensual ? `≈ ${mxn(mensual)} al mes` : "Número de mensualidades."}
          </p>
        </div>
      )}
    </>
  );
}
