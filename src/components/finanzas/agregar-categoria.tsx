"use client";

import { useState, useTransition } from "react";
import { mensajesDe } from "@/lib/validacion";
import { Plus } from "lucide-react";
import { clasesBoton } from "@/components/ui/boton";
import {
  agregarCategoriaAction,
  type CategoriaState,
} from "@/app/finanzas/presupuesto/actions";

/** Botón + input para sumar una fila de categoría a un grupo del presupuesto.
 *  No usa <form> porque vive dentro del formulario del presupuesto. */
export default function AgregarCategoria({
  grupo,
  tone = "out",
}: {
  grupo: string;
  tone?: "in" | "out";
}) {
  const [abierto, setAbierto] = useState(false);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function agregar() {
    const texto = label.trim();
    if (!texto) return;
    const fd = new FormData();
    fd.set("label", texto);
    fd.set("grupo", grupo);
    fd.set("tone", tone);
    startTransition(async () => {
      const res: CategoriaState = await agregarCategoriaAction({ ok: false, errors: [] }, fd);
      if (res.ok) {
        setLabel("");
        setAbierto(false);
        setError(null);
      } else setError(mensajesDe(res));
    });
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex items-center gap-1.5 rounded-app border border-dashed border-line px-3 py-2 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
      >
        <Plus size={13} /> Agregar fila
      </button>
    );
  }

  return (
    <div className="rounded-app border border-accent/50 bg-surface px-3 py-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
            if (e.key === "Escape") setAbierto(false);
          }}
          placeholder="Nombre de la categoría"
          className="min-w-0 flex-1 rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={agregar}
          disabled={pending}
          className={clasesBoton("primario", "accent", "sm")}
        >
          {pending ? "…" : "Agregar"}
        </button>
        <button
          type="button"
          onClick={() => {
            setAbierto(false);
            setError(null);
          }}
          className="rounded-app px-2 py-1.5 text-xs text-muted hover:text-text"
        >
          Cancelar
        </button>
      </div>
      {error && <p className="mt-1.5 text-micro text-danger">{error}</p>}
    </div>
  );
}
