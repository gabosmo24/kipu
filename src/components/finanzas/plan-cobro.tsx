"use client";

import { useId, useState } from "react";
import { mxn } from "@/lib/finanzas/dominio";
import { campoCls } from "@/components/ui/campo";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";

/** Selector "una sola exhibición" vs "a meses". Emite los campos `plan` y
 *  `installments_total` para el server action. Lo usan Por cobrar y el
 *  movimiento marcado como espejo. */
export default function PlanCobro({
  montoTotal,
  defaultMeses = 3,
  defaultPlan = "single",
  onPlanChange,
  error,
}: {
  /** Total en pesos, solo para mostrar la mensualidad estimada. */
  montoTotal?: number | null;
  defaultMeses?: number;
  defaultPlan?: "single" | "msi";
  /** Para que el formulario ajuste sus rótulos (ej. "Primer pago"). */
  onPlanChange?: (plan: "single" | "msi") => void;
  /** Lo que el servidor rechazó del número de meses. */
  error?: string;
}) {
  const [plan, setPlan] = useState<"single" | "msi">(defaultPlan);
  const [meses, setMeses] = useState(String(defaultMeses));
  const errorId = useId();

  const n = Number(meses);
  const mensual =
    plan === "msi" && montoTotal && Number.isFinite(n) && n > 1 ? montoTotal / n : null;

  return (
    <>
      <input type="hidden" name="plan" value={plan} />
      <div className="col-span-2">
        <Segmentado>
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
              className={clasesSegmento(plan === k, { tamano: "sm", lleno: true })}
            >
              {label}
            </button>
          ))}
        </Segmentado>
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
            aria-describedby={error ? errorId : undefined}
            aria-invalid={error ? true : undefined}
            className={campoCls}
          />
          <p className="text-micro text-muted">
            {mensual ? `≈ ${mxn(mensual)} al mes` : "Número de mensualidades."}
          </p>
          {error && (
            <p id={errorId} className="col-span-2 text-micro leading-snug text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
