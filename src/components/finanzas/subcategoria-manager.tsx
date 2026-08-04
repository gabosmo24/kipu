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
import { campoCls } from "@/components/ui/campo";
import { MensajeError, Tarjeta } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { Chip } from "@/components/ui/chip";
import { avisar } from "@/components/ui/avisar";

const initial: SubcatState = { ok: false, errors: [] };
export default function SubcategoriaManager({ subcats }: { subcats: Subcategory[] }) {
  const [state, formAction, pending] = useActionState(saveSubcategoryAction, initial);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      avisar.exito("Subcategoría guardada");
    }
  }, [state]);

  const catMap = useCategoriaMap();
  const outCats = useCategorias().filter((c) => c.tone === "out" && c.key !== "traspaso");

  return (
    <Tarjeta className="mt-8">
      <h2 className="mb-1 text-sm font-semibold">Subcategorías</h2>
      <p className="mb-3 text-xs text-muted">
        Desglosa una categoría (ej. Comida → Súper, Restaurantes) para etiquetar y presupuestar más fino.
      </p>

      <form ref={formRef} action={formAction} className="flex flex-wrap gap-2">
        <select name="category" defaultValue={outCats[0]?.key} className={campoCls}>
          {outCats.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          name="label"
          required
          key={state.intento ?? 0}
          defaultValue={state.valores?.label ?? ""}
          aria-label="Nombre de la subcategoría"
          aria-invalid={state.campos?.label ? true : undefined}
          placeholder="Nombre de la subcategoría"
          autoComplete="off"
          className={`${campoCls} flex-1`}
        />
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          Agregar
        </button>
      </form>
      {/* Es una sola línea de captura: el error del nombre y el del formulario
          caben en el mismo sitio, así que se juntan en vez de inventar un hueco
          bajo un campo que ya es el único. */}
      <MensajeError errores={[...state.errors, ...Object.values(state.campos ?? {})]} />

      {subcats.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {subcats.map((s) => (
            <Chip key={s.id} tamano="md" className="border border-line">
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
            </Chip>
          ))}
        </div>
      )}
    </Tarjeta>
  );
}
