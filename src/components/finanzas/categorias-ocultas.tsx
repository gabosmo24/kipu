"use client";

import { useTransition } from "react";
import { RotateCcw } from "lucide-react";
import type { Categoria } from "@/lib/finanzas/dominio";
import { GRUPOS } from "@/lib/finanzas/dominio";
import { restaurarCategoriaAction } from "@/app/finanzas/presupuesto/actions";

export default function CategoriasOcultas({ ocultas }: { ocultas: Categoria[] }) {
  const [pending, startTransition] = useTransition();
  if (ocultas.length === 0) return null;

  return (
    <section className={`mt-8 transition-opacity ${pending ? "opacity-60" : ""}`}>
      <h2 className="mb-2 text-sm font-semibold text-muted">Filas quitadas</h2>
      <div className="flex flex-wrap gap-2">
        {ocultas.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => startTransition(() => restaurarCategoriaAction(c.key))}
            className="flex items-center gap-1.5 rounded-app border border-dashed border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
          >
            <RotateCcw size={12} /> {c.label}
            <span className="text-[10px] opacity-70">· {GRUPOS[c.grupo]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
