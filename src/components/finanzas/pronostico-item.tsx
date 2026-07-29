"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Link2Off, Trash2 } from "lucide-react";
import type { Forecast, Movimiento } from "@/lib/finanzas/types";
import { mxn, todayMx } from "@/lib/finanzas/dominio";
import {
  registerActualAction,
  deleteForecastAction,
  linkActualAction,
  unlinkActualAction,
  type ForecastState,
} from "@/app/finanzas/pronosticos/actions";
import { useConfirm } from "@/components/ui/confirm";

const initial: ForecastState = { ok: false, errors: [] };

export default function PronosticoItem({
  forecast,
  candidates,
}: {
  forecast: Forecast;
  candidates: Movimiento[];
}) {
  const [mode, setMode] = useState<"none" | "real" | "link">("none");
  const [pending, startTransition] = useTransition();
  const [state, formAction, registering] = useActionState(registerActualAction, initial);
  const confirmar = useConfirm();
  const linked = forecast.actual_id != null;

  // Colapsar al registrar con éxito (reacción a Server Action).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (state.ok) setMode("none");
  }, [state]);

  return (
    <li className={`rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{forecast.name}</div>
          <div className="truncate text-xs text-muted">
            {forecast.event_date} · estimado {mxn(forecast.forecast_amount)}
          </div>
        </div>
        {linked ? (
          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <div className="font-mono text-sm font-semibold">{mxn(forecast.actual_amount ?? 0)}</div>
              {forecast.diff != null && (
                <div className={`text-[11px] font-medium ${forecast.diff > 0 ? "text-danger" : "text-success"}`}>
                  {forecast.diff >= 0 ? "+" : "−"}
                  {mxn(Math.abs(forecast.diff))} vs estimado
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => forecast.actual_id && startTransition(() => unlinkActualAction(forecast.actual_id!))}
              className="text-muted transition-colors hover:text-warning"
              aria-label="Desvincular"
              title="Desvincular real"
            >
              <Link2Off size={15} />
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => setMode((m) => (m === "real" ? "none" : "real"))}
              className="rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft"
            >
              Registrar
            </button>
            {candidates.length > 0 && (
              <button
                type="button"
                onClick={() => setMode((m) => (m === "link" ? "none" : "link"))}
                className="rounded-app border border-line px-2.5 py-1 text-xs font-medium text-muted hover:text-text"
              >
                Enlazar
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: `¿Borrar el pronóstico "${forecast.name}"?`,
              peligro: true,
              confirmLabel: "Borrar",
              onConfirm: () => startTransition(() => deleteForecastAction(forecast.id)),
            });
          }}
          className="shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {mode === "real" && !linked && (
        <form action={formAction} className="mt-2 rounded-app border border-line bg-surface-2 p-3">
          <input type="hidden" name="forecast_id" value={forecast.id} />
          <div className="grid grid-cols-2 gap-2">
            <input
              name="amount"
              type="number"
              step="0.01"
              defaultValue={forecast.forecast_amount.toFixed(2)}
              placeholder="Monto real"
              className="rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
            <input
              name="event_date"
              type="date"
              defaultValue={todayMx()}
              className="rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
          </div>
          {state.errors.length > 0 && <p className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}
          <div className="mt-2 flex justify-end">
            <button
              type="submit"
              disabled={registering}
              className="rounded-app bg-accent px-3 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {registering ? "Guardando…" : "Guardar real"}
            </button>
          </div>
        </form>
      )}

      {mode === "link" && !linked && (
        <div className="mt-2 rounded-app border border-line bg-surface-2 p-3">
          <p className="mb-2 text-xs text-muted">Enlazar a un movimiento existente:</p>
          <ul className="flex flex-col gap-1">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => startTransition(() => linkActualAction(forecast.id, c.id))}
                  className="flex w-full items-center justify-between rounded-app border border-line bg-surface px-2 py-1.5 text-left text-sm hover:border-accent"
                >
                  <span className="min-w-0 truncate">
                    {c.event_date} · {c.name}
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-xs">{mxn(c.amount ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
