"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import {
  eliminarCategoriaAction,
  renombrarCategoriaAction,
  saveBudgetsAction,
  type BudgetState,
} from "@/app/finanzas/presupuesto/actions";
import { GRUPOS, type Grupo } from "@/lib/finanzas/dominio";
import type { SpendClass, Subcategory } from "@/lib/finanzas/types";
import { useCategorias } from "./categorias-context";
import { useConfirm } from "@/components/ui/confirm";
import AgregarCategoria from "./agregar-categoria";
import SubcategoriasDeCategoria from "./subcategorias-de-categoria";
import { Contador } from "@/components/ui/chip";
import CampoMonto from "@/components/ui/campo-monto";
import { clasesBoton } from "@/components/ui/boton";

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
  subcats = [],
}: {
  month: string;
  prefill: BudgetPrefill;
  /** Catálogo de subcategorías: el desglose de cada fila. */
  subcats?: Subcategory[];
}) {
  const [state, formAction, pending] = useActionState(saveBudgetsAction, initial);
  const [borrando, startTransition] = useTransition();
  // Fila en edición de nombre + texto en curso.
  const [editando, setEditando] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  // Qué filas tienen su desglose abierto. Varias a la vez: comparar el
  // desglose de dos categorías es justo para lo que se abre.
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());

  function alternar(key: string) {
    setAbiertas((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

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
                  const errorFila = state.campos?.[`budget_${c.key}`];
                  const misSubcats = subcats.filter((s) => s.category === c.key);
                  const abierta = abiertas.has(c.key);
                  return (
                    <div
                      key={c.key}
                      className={`rounded-app border bg-surface transition-opacity ${
                        errorFila ? "border-danger" : "border-line"
                      } ${borrando ? "opacity-60" : ""}`}
                    >
                    <div className="group flex items-center gap-3 px-3 py-2">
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
                        /* El nombre es el disparador del desglose: es lo que
                           uno va a tocar para ver qué cuelga de esta
                           categoría. Renombrar sigue en el lápiz. */
                        <button
                          type="button"
                          onClick={() => alternar(c.key)}
                          aria-expanded={abierta}
                          className="group/desglose flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <ChevronRight
                            size={14}
                            className={`shrink-0 text-muted transition-transform group-hover/desglose:text-accent ${
                              abierta ? "rotate-90" : ""
                            }`}
                          />
                          <span className="min-w-0 truncate text-sm">{c.label}</span>
                          {/* Cuántas subcategorías tiene, sin abrir nada. */}
                          {misSubcats.length > 0 && (
                            <Contador activo={abierta}>{misSubcats.length}</Contador>
                          )}
                        </button>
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
                          className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-accent hover:opacity-100 group-hover:opacity-100"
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
                          key={`${c.key}-${state.intento ?? 0}`}
                          defaultValue={
                            state.valores?.[`budget_${c.key}`] ??
                            (pf && pf.monthly > 0 ? pf.monthly.toFixed(2) : "")
                          }
                          placeholder="0"
                          aria-invalid={errorFila ? true : undefined}
                          aria-describedby={errorFila ? `err-${c.key}` : undefined}
                          className={`w-28 rounded-app border bg-surface px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-accent ${
                            errorFila ? "border-danger" : "border-line"
                          }`}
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
                          className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
                          aria-label={`Quitar ${c.label}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    {/* El renglón que no se pudo guardar lo dice aquí mismo.
                        Antes se saltaba en silencio: la pantalla decía
                        "Guardado (N categorías)" sin contar esta, y al
                        recargar la cifra vieja seguía en su sitio. */}
                    {errorFila && (
                      <p id={`err-${c.key}`} className="px-3 pb-2 text-micro text-danger">
                        {errorFila}
                      </p>
                    )}
                    {abierta && (
                      <SubcategoriasDeCategoria
                        category={c.key}
                        categoryLabel={c.label}
                        subcats={misSubcats}
                      />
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
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Guardar presupuesto"}
        </button>
        {/* El conteo va aunque algo haya fallado: las demás sí entraron y
            callarlo dejaba la duda de si se guardó algo. */}
        {state.updated > 0 && (
          <span className="text-sm text-success">Guardado ({state.updated} categorías).</span>
        )}
        {/* Cuántas quedaron fuera, para que el "Guardado (N)" no se lea como
            que entró todo. El detalle de cada una está en su renglón. */}
        {state.campos && Object.keys(state.campos).length > 0 && (
          <span role="alert" className="text-sm text-danger">
            {Object.keys(state.campos).length === 1
              ? "Una categoría no se guardó: revisa lo marcado."
              : `${Object.keys(state.campos).length} categorías no se guardaron: revisa lo marcado.`}
          </span>
        )}
        {state.errors.length > 0 && (
          <span role="alert" className="text-sm text-danger">{state.errors.join("; ")}</span>
        )}
      </div>
    </form>
  );
}
