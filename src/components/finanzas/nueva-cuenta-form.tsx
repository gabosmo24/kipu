"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { createAccountAction } from "@/app/finanzas/actions";
import { ENTITY_LABEL, KIND_LABEL, MONEDAS } from "@/lib/finanzas/dominio";

const KINDS = ["debit", "credit_card", "loan", "investment"] as const;
const ENTITIES = ["personal", "trese", "propaily", "norlna", "gfc"] as const;

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";
const labelCls = "mb-1 block text-xs font-medium text-muted";

export default function NuevaCuentaForm() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("debit");
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-app bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover"
      >
        <Plus size={16} /> Nueva cuenta
      </button>
    );
  }

  const isCard = kind === "credit_card";
  const isLoan = kind === "loan";

  return (
    <form
      action={(fd) =>
        startTransition(async () => {
          await createAccountAction(fd);
          setOpen(false);
        })
      }
      className="rounded-xl border border-line bg-surface p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Nueva cuenta</h3>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-muted hover:text-text"
          aria-label="Cerrar"
        >
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Tipo</label>
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}
            className={inputCls}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Frente</label>
          <select name="entity" defaultValue="personal" className={inputCls}>
            {ENTITIES.map((e) => (
              <option key={e} value={e}>
                {ENTITY_LABEL[e]}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-2">
          <label className={labelCls}>Nombre</label>
          <input name="name" required placeholder="Ej. BBVA Nómina" className={inputCls} autoComplete="off" />
        </div>
        <div>
          <label className={labelCls}>Institución (opcional)</label>
          <input name="institution" placeholder="Ej. BBVA" className={inputCls} autoComplete="off" />
        </div>
        <div>
          <label className={labelCls}>Divisa</label>
          <select name="currency" defaultValue="MXN" className={inputCls}>
            {MONEDAS.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code}
              </option>
            ))}
          </select>
        </div>

        <div className={isCard || isLoan ? "col-span-2" : "col-span-2"}>
          <label className={labelCls}>
            {isCard || isLoan ? "Saldo / deuda actual (MXN)" : "Saldo actual (MXN)"}
          </label>
          <input
            name="saldo"
            type="number"
            step="0.01"
            placeholder="0.00"
            className={inputCls}
          />
        </div>

        {isCard && (
          <>
            <div className="col-span-2">
              <label className={labelCls}>Límite de crédito (MXN)</label>
              <input name="credit_limit" type="number" step="0.01" placeholder="0.00" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de corte</label>
              <input name="cut_day" type="number" min="1" max="31" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Día de pago</label>
              <input name="due_day" type="number" min="1" max="31" className={inputCls} />
            </div>
          </>
        )}
        {isLoan && (
          <div className="col-span-2">
            <label className={labelCls}>Día de pago (opcional)</label>
            <input name="due_day" type="number" min="1" max="31" className={inputCls} />
          </div>
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-app px-3 py-2 text-sm text-muted hover:bg-surface-2"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Guardando…" : "Guardar cuenta"}
        </button>
      </div>
    </form>
  );
}
