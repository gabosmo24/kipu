"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import {
  eliminarCategoriaAction,
  renombrarCategoriaAction,
  saveBudgetsAction,
  type BudgetState,
} from "@/app/finanzas/presupuesto/actions";
import { GRUPOS, type Grupo } from "@/lib/finanzas/dominio";
import type { SpendClass } from "@/lib/finanzas/types";
import { useCategorias } from "./categorias-context";
import { useConfirm } from "@/components/ui/confirm";
import AgregarCategoria from "./agregar-categoria";
import CampoMonto from "@/components/ui/campo-monto";

const initial: BudgetState = { ok: false, updated: 0, errors: [] };
const CLASSES: SpendClass[] = ["fijo", "variable", "discrecional", "deuda", "ahorro"];
const CLASS_LABEL: Record<SpendClass, string> = {
  fijo: "Fijo",
  variable: "Variable",
  discrecional: "Discrecional",
  deuda: "Deuda",
  ahorro: "Ahorro",
};

// No se pueden quitar: son el destino por defecto de lo no categorizado.
const FIJAS = new Set(["otros", "traspaso"]);

export type BudgetPrefill = Record<string, { monthly: number; cls: SpendClass }>;

export default function PresupuestoForm({
  month,
  prefill,
}: {
  month: string;
  prefill: BudgetPrefill;
}) {
  const [state, formAction, pending] = useActionState(saveBudgetsAction, initial);
  const [borrando, startTransition] = useTransition();
  // Fila en edición de nombre + texto en curso.
  const [editando, setEditando] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");

  function renombrar(key: string) {
    const label = nombre.trim();
    if (!label) return;
    const fd = new FormData();
    fd.set("key", key);
    fd.set("label", label);
    startTransition(async () => {
      await renombrarCategoriaAction({ ok: false, errors: [] }, fd);
      setEditando(null);
    });
  }
  const confirmar = useConfirm();
  const catalogo = useCategorias();

  const outCats = catalogo.filter((c) => c.tone === "out" && c.key !== "traspaso");
  // Se muestran todos los grupos de egreso, aunque estén vacíos: así siempre
  // hay dónde agregar una fila.
  const grupos = (Object.keys(GRUPOS) as Grupo[]).filter((g) => g !== "ingresos");

  return (
    <form action={formAction}>
      <input type="hidden" name="month" value={month} />
      <div className="space-y-6">
        {grupos.map((g) => (
          <section key={g}>
            <h2 className="mb-2 text-sm font-semibold text-muted">{GRUPOS[g]}</h2>
            <div className="space-y-2">
              {outCats
                .filter((c) => c.grupo === g)
                .map((c) => {
                  const pf = prefill[c.key];
                  return (
                    <div
                      key={c.key}
                      className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2 transition-opacity ${
                        borrando ? "opacity-60" : ""
                      }`}
                    >
                      {editando === c.key ? (
                        <input
                          autoFocus
                          value={nombre}
                          onChange={(e) => setNombre(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              renombrar(c.key);
                            }
                            if (e.key === "Escape") setEditando(null);
                          }}
                          className="min-w-0 flex-1 rounded-app border border-accent bg-surface px-2 py-1 text-sm outline-none"
                        />
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-sm">{c.label}</span>
                      )}
                      {editando === c.key ? (
                        <>
                          <button
                            type="button"
                            onClick={() => renombrar(c.key)}
                            className="shrink-0 text-accent transition-opacity hover:opacity-80"
                            aria-label="Guardar nombre"
                          >
                            <Check size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditando(null)}
                            className="shrink-0 text-muted transition-colors hover:text-text"
                            aria-label="Cancelar"
                          >
                            <X size={15} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setNombre(c.label);
                            setEditando(c.key);
                          }}
                          className="area-toque shrink-0 text-muted opacity-0 transition-opacity hover:text-accent group-hover:opacity-100"
                          aria-label={`Renombrar ${c.label}`}
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      <select
                        name={`class_${c.key}`}
                        defaultValue={pf?.cls ?? "discrecional"}
                        className="rounded-app border border-line bg-surface px-2 py-1.5 text-xs outline-none focus:border-accent"
                      >
                        {CLASSES.map((cl) => (
                          <option key={cl} value={cl}>
                            {CLASS_LABEL[cl]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <span className="text-sm text-muted">$</span>
                        <CampoMonto
                          name={`budget_${c.key}`}
                          defaultValue={pf && pf.monthly > 0 ? pf.monthly.toFixed(2) : ""}
                          placeholder="0"
                          className="w-28 rounded-app border border-line bg-surface px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-accent"
                        />
                      </div>
                      {FIJAS.has(c.key) ? (
                        <span className="w-[14px] shrink-0" />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            confirmar({
                              mensaje: `¿Quitar la fila "${c.label}"? Los movimientos ya registrados con ella se conservan.`,
                              peligro: true,
                              confirmLabel: "Quitar",
                              onConfirm: () =>
                                startTransition(() => eliminarCategoriaAction(c.key)),
                            })
                          }
                          className="area-toque shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                          aria-label={`Quitar ${c.label}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              <AgregarCategoria grupo={g} />
            </div>
          </section>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50 active:scale-[0.98]"
        >
          {pending ? "Guardando…" : "Guardar presupuesto"}
        </button>
        {state.ok && state.updated > 0 && (
          <span className="text-sm text-success">Guardado ({state.updated} categorías).</span>
        )}
        {state.errors.length > 0 && (
          <span role="alert" className="text-sm text-danger">{state.errors.join("; ")}</span>
        )}
      </div>
    </form>
  );
}
