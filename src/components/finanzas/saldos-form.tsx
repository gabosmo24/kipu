"use client";

import { useActionState, useId, useState } from "react";
import { Lock, Pencil, X } from "lucide-react";
import { updateBalancesAction, type SaldosState } from "@/app/finanzas/saldos/actions";
import { KIND_LABEL_PLURAL, ENTITY_LABEL, todayMx, money } from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { clasesBoton } from "@/components/ui/boton";
import CampoNumero from "@/components/ui/campo-numero";

const initial: SaldosState = { ok: false, updated: 0, skipped: 0, errors: [] };

/** Miles con coma y dos decimales, para capturar sin perder de vista la cifra. */
function formatear(v: number): string {
  return v.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Campo de saldo: se escribe libre y al salir se acomoda con comas. El server
 *  action limpia los separadores, así que se envía tal cual se ve. */
function SaldoInput({ id, valor, error }: { id: string; valor: number; error?: string }) {
  const [texto, setTexto] = useState(formatear(valor));
  const errorId = useId();
  return (
    <>
    <CampoNumero
      name={`balance_${id}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      decimales={2}
      miles
      negativo
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => {
        const n = Number(texto.replace(/[^0-9.\-]/g, ""));
        if (Number.isFinite(n) && texto.trim() !== "") setTexto(formatear(n));
      }}
      className={`w-36 rounded-app border bg-surface px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-accent ${
        error ? "border-danger" : "border-line"
      }`}
    />
    {/* El renglón que no se pudo guardar lo dice aquí. Antes se saltaba en
        silencio y la pantalla contaba solo las que sí entraron. */}
    {error && (
      <span id={errorId} className="mt-1 block text-micro text-danger">
        {error}
      </span>
    )}
    </>
  );
}
const KIND_ORDER: FinancialAccount["kind"][] = ["debit", "cash", "investment", "bien", "credit_card", "credito", "prestamo"];

export default function SaldosForm({ accounts }: { accounts: FinancialAccount[] }) {
  // Bloqueado por defecto: evita mover saldos por error. Se desbloquea con "Editar".
  const [editando, setEditando] = useState(false);
  const [state, formAction, pending] = useActionState(updateBalancesAction, initial);

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    items: accounts.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <form
      action={(fd) => {
        formAction(fd);
        setEditando(false);
      }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        {editando ? (
          <>
            {/* Con `htmlFor` y no envolviendo el control: aquí la etiqueta va
                AL LADO del campo, en la misma fila que el botón de cancelar, y
                envolverlo cambiaría el acomodo. */}
            <label htmlFor="saldos-as-of" className="text-sm text-muted">
              Saldos al día:
            </label>
            <input
              id="saldos-as-of"
              name="as_of"
              type="date"
              defaultValue={todayMx()}
              className="rounded-app border border-line bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => setEditando(false)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-app px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2"
            >
              <X size={15} /> Cancelar
            </button>
            {/* Recordatorio pegado a la fecha, que es donde se decide el
                ancla. Arriba está el porqué completo; aquí basta la regla. */}
            <p className="w-full text-micro text-muted">
              Al guardar, esta fecha —y la hora de ahora— quedan como el ancla de cada cuenta que
              cambies: se le sumará lo que registres a partir de este momento.
            </p>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Lock size={14} /> Saldos bloqueados
            </span>
            <button
              type="button"
              onClick={() => setEditando(true)}
              className={`${clasesBoton()} ml-auto`}
            >
              <Pencil size={15} /> Editar saldos
            </button>
          </>
        )}
      </div>

      {grouped.map((g) => (
        <section key={g.kind}>
          <h2 className="mb-2 text-sm font-semibold text-muted">{KIND_LABEL_PLURAL[g.kind] ?? g.kind}</h2>
          <div className="space-y-2">
            {g.items.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a.name}</div>
                  <div className="truncate text-xs text-muted">
                    {[a.institution, ENTITY_LABEL[a.entity]].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {editando ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm text-muted">$</span>
                    <SaldoInput id={a.id} valor={a.balance} error={state.campos?.[`balance_${a.id}`]} />
                  </div>
                ) : (
                  <span
                    className={`font-mono text-sm font-medium ${
                      a.balance < 0 ? "text-danger" : ""
                    }`}
                  >
                    {money(a.balance, a.currency)}
                  </span>
                )}
                {/* La divisa va fuera del campo, para no perderla de vista. */}
                <span className="w-9 shrink-0 text-xs font-medium text-muted">{a.currency}</span>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="flex items-center gap-4">
        {editando && (
          <button
            type="submit"
            disabled={pending}
            className={clasesBoton()}
          >
            {pending ? "Guardando…" : "Guardar saldos"}
          </button>
        )}
        {(state.updated > 0 || state.skipped > 0) && (
          <span className="text-sm text-success">
            {state.updated} actualizada{state.updated === 1 ? "" : "s"}
            {state.skipped > 0 ? `, ${state.skipped} sin cambio` : ""}.
          </span>
        )}
        {state.campos && Object.keys(state.campos).length > 0 && (
          <span role="alert" className="text-sm text-danger">
            {Object.keys(state.campos).length === 1
              ? "Una cuenta no se guardó: revisa lo marcado."
              : `${Object.keys(state.campos).length} cuentas no se guardaron: revisa lo marcado.`}
          </span>
        )}
        {state.errors.length > 0 && (
          <span role="alert" className="text-sm text-danger">{state.errors.join("; ")}</span>
        )}
      </div>
    </form>
  );
}
