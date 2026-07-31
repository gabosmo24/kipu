"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { X } from "lucide-react";
import {
  saveSubcategoryAction,
  deleteSubcategoryAction,
  type SubcatState,
} from "@/app/finanzas/presupuesto/actions";
import { useCategorias, useCategoriaMap } from "./categorias-context";
import type { Subcategory } from "@/lib/finanzas/types";

const initial: SubcatState = { ok: false, errors: [] };
const inputCls =
  "rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

export default function SubcategoriaManager({ subcats }: { subcats: Subcategory[] }) {
  const [state, formAction, pending] = useActionState(saveSubcategoryAction, initial);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const catMap = useCategoriaMap();
  const outCats = useCategorias().filter((c) => c.tone === "out" && c.key !== "traspaso");

  return (
    <div className="mt-8 rounded-panel border border-line bg-surface p-4">
      <h2 className="mb-1 text-sm font-semibold">Subcategorías</h2>
      <p className="mb-3 text-xs text-muted">
        Desglosa una categoría (ej. Comida → Súper, Restaurantes) para etiquetar y presupuestar más fino.
      </p>

      <form ref={formRef} action={formAction} className="flex flex-wrap gap-2">
        <select name="category" defaultValue={outCats[0]?.key} className={inputCls}>
          {outCats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <input name="label" required placeholder="Nombre de la subcategoría" autoComplete="off" className={`${inputCls} flex-1`} />
        <button
          type="submit"
          disabled={pending}
          className="rounded-app bg-accent px-3 py-2 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
        >
          Agregar
        </button>
      </form>
      {state.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-danger">{state.errors.join("; ")}</p>}

      {subcats.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {subcats.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-1 text-xs">
              <span className="text-muted">{catMap.get(s.category)?.label ?? s.category}:</span>
              {s.label}
              <button
                type="button"
                onClick={() => startTransition(() => deleteSubcategoryAction(s.id))}
                className="area-toque text-muted hover:text-danger"
                aria-label="Borrar"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
