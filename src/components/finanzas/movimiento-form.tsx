"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import {
  createMovimientoAction,
  type MovimientoState,
} from "@/app/finanzas/actions";
import { CATEGORIAS, todayMx } from "@/lib/finanzas/dominio";
import type { FinancialAccount, Subcategory } from "@/lib/finanzas/types";

const initial: MovimientoState = { ok: false, errors: [] };
const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function MovimientoForm({
  accounts,
  subcats = [],
  onDone,
}: {
  accounts: FinancialAccount[];
  subcats?: Subcategory[];
  onDone?: () => void;
}) {
  const [tipo, setTipo] = useState<"outflow" | "inflow">("outflow");
  const [categoria, setCategoria] = useState("");
  const [state, formAction, pending] = useActionState(
    createMovimientoAction,
    initial
  );
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);

  // Al guardar con éxito, limpiar el formulario.
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCategoria("");
      onDone?.();
      cerrarModal();
    }
  }, [state, onDone, cerrarModal]);

  const cats = CATEGORIAS.filter(
    (c) => c.tone === (tipo === "inflow" ? "in" : "out") && c.key !== "traspaso"
  );
  const subOptions = subcats.filter((s) => s.category === categoria);

  return (
    <form
      ref={formRef}
      action={formAction}
     
    >
      <input type="hidden" name="event_type" value={tipo} />

      <div className="mb-3 flex gap-2">
        <button
          type="button"
          onClick={() => setTipo("outflow")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
            tipo === "outflow"
              ? "border-danger bg-danger/10 text-danger"
              : "border-line text-muted hover:text-text"
          }`}
        >
          <ArrowUpRight size={16} /> Egreso
        </button>
        <button
          type="button"
          onClick={() => setTipo("inflow")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
            tipo === "inflow"
              ? "border-success bg-success/10 text-success"
              : "border-line text-muted hover:text-text"
          }`}
        >
          <ArrowDownLeft size={16} /> Ingreso
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <input
            name="name"
            required
            placeholder="Concepto (ej. Súper, Nómina…)"
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <input
          name="amount"
          type="number"
          step="0.01"
          placeholder="Monto (MXN)"
          className={inputCls}
        />
        <input name="event_date" type="date" defaultValue={todayMx()} className={inputCls} />
        <select name="account_id" defaultValue="" className={inputCls}>
          <option value="">Sin cuenta</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          name="category"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          className={inputCls}
        >
          <option value="">Categoría (auto)</option>
          {cats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        {subOptions.length > 0 && (
          <select name="subcategory" defaultValue="" className={`${inputCls} col-span-2`}>
            <option value="">Sin subcategoría</option>
            {subOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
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
          {pending ? "Guardando…" : "Registrar movimiento"}
        </button>
      </div>
    </form>
  );
}
