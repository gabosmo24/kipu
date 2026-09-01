"use client";

import { useState, useTransition } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  saveSubcategoryAction,
  renombrarSubcategoriaAction,
  deleteSubcategoryAction,
} from "@/app/finanzas/presupuesto/actions";
import type { Subcategory } from "@/lib/finanzas/types";
import { useConfirm } from "@/components/ui/confirm";
import { mensajesDe } from "@/lib/validacion";
import { avisar } from "@/components/ui/avisar";

/**
 * El desglose de UNA categoría, desplegado bajo su renglón del presupuesto:
 * las subcategorías que ya tiene y un campo para agregar otra.
 *
 * Antes vivían todas juntas en una tarjeta al pie de la pantalla, sin relación
 * visible con la categoría de la que cuelgan: para saber qué tenía Comida
 * había que leer chips de todas las categorías y quedarse con los que
 * empezaban con "Comida:".
 *
 * **Aquí adentro no hay `<form>`**: esto se pinta dentro del formulario del
 * presupuesto y un `<form>` anidado es HTML inválido —rompe la hidratación—.
 * Por eso las acciones se llaman a mano, los botones son `type="button"` y el
 * Enter del campo se atrapa: si no, guardaría el presupuesto entero.
 */
export default function SubcategoriasDeCategoria({
  category,
  categoryLabel,
  subcats,
}: {
  category: string;
  categoryLabel: string;
  subcats: Subcategory[];
}) {
  const [pending, startTransition] = useTransition();
  const [editando, setEditando] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState<string | null>(null);
  const confirmar = useConfirm();

  function agregar() {
    const label = nueva.trim();
    if (!label) return;
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("category", category);
      fd.set("label", label);
      const res = await saveSubcategoryAction({ ok: false, errors: [] }, fd);
      if (res.ok) {
        setNueva("");
        avisar.exito("Subcategoría guardada");
      } else setError(mensajesDe(res));
    });
  }

  function renombrar(id: string) {
    const label = nombre.trim();
    if (!label) return;
    setError(null);
    startTransition(async () => {
      const res = await renombrarSubcategoriaAction(id, label);
      if (res.ok) setEditando(null);
      else setError(res.error ?? "error");
    });
  }

  return (
    <div className={`border-t border-line px-3 py-2 ${pending ? "opacity-60" : ""}`}>
      {subcats.length === 0 ? (
        <p className="mb-2 pl-3 text-micro text-muted">
          {categoryLabel} no tiene desglose todavía.
        </p>
      ) : (
        <ul className="mb-2 space-y-1">
          {subcats.map((s) => (
            <li key={s.id} className="group/sub flex items-center gap-2 pl-3">
              {editando === s.id ? (
                <>
                  <input
                    autoFocus
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        renombrar(s.id);
                      }
                      if (e.key === "Escape") setEditando(null);
                    }}
                    className="min-w-0 flex-1 rounded-app border border-accent bg-surface px-2 py-1 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => renombrar(s.id)}
                    className="area-toque shrink-0 text-accent transition-opacity hover:opacity-80"
                    aria-label="Guardar nombre"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditando(null)}
                    className="area-toque shrink-0 text-muted transition-colors hover:text-text"
                    aria-label="Cancelar"
                  >
                    <X size={14} />
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">{s.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setNombre(s.label);
                      setEditando(s.id);
                    }}
                    className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-accent hover:opacity-100 group-hover/sub:opacity-100"
                    aria-label={`Renombrar ${s.label}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      confirmar({
                        mensaje: `¿Quitar la subcategoría "${s.label}"? Los movimientos que ya la usan la conservan.`,
                        peligro: true,
                        confirmLabel: "Quitar",
                        onConfirm: () => startTransition(() => deleteSubcategoryAction(s.id)),
                      })
                    }
                    className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover/sub:opacity-100"
                    aria-label={`Quitar ${s.label}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2 pl-3">
        <input
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
          placeholder="Nueva subcategoría"
          aria-label={`Nueva subcategoría de ${categoryLabel}`}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-app border border-line bg-surface px-2 py-1 text-xs outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={agregar}
          disabled={pending || !nueva.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-app border border-line px-2 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          <Plus size={13} /> Agregar
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 pl-3 text-micro text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
