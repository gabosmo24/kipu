"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

// Grupo de cuentas que se puede minimizar. Recuerda su estado por `id`.
export default function GrupoColapsable({
  id,
  titulo,
  cantidad,
  total,
  tono = "positivo",
  sangria = true,
  children,
}: {
  id: string;
  titulo: string;
  cantidad: number;
  total?: string;
  /** "negativo" = deuda: se muestra en rojo y con signo −. */
  tono?: "positivo" | "negativo";
  /**
   * Alinea el total con los montos de las tarjetas (que viven dentro de
   * contenedores con padding). Va en false si el grupo ya está dentro de uno.
   */
  sangria?: boolean;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(true);

  useEffect(() => {
    try {
      const cerrados = JSON.parse(localStorage.getItem("kipu.cuentas.cerrados") || "[]") as string[];
      // Hidratación desde localStorage al montar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (cerrados.includes(id)) setAbierto(false);
    } catch {
      /* noop */
    }
  }, [id]);

  function toggle() {
    setAbierto((prev) => {
      const next = !prev;
      try {
        const cerrados = new Set(
          JSON.parse(localStorage.getItem("kipu.cuentas.cerrados") || "[]") as string[]
        );
        if (next) cerrados.delete(id);
        else cerrados.add(id);
        localStorage.setItem("kipu.cuentas.cerrados", JSON.stringify([...cerrados]));
      } catch {
        /* noop */
      }
      return next;
    });
  }

  return (
    <section>
      <button
        type="button"
        onClick={toggle}
        // Línea muy suave para separar un grupo del siguiente.
        className={`mb-2 flex w-full items-center gap-2 border-b border-line/50 pb-2 text-left ${
          sangria ? "pr-4" : ""
        }`}
        aria-expanded={abierto}
      >
        <ChevronRight
          size={14}
          className={`text-muted transition-transform ${abierto ? "rotate-90" : ""}`}
        />
        <h2 className="text-sm font-semibold text-muted">{titulo}</h2>
        <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-surface-2 px-1 text-[10px] font-semibold text-muted">
          {cantidad}
        </span>
        {total && (
          <span
            className={`ml-auto font-mono text-xs font-medium ${
              tono === "negativo" ? "text-danger" : "text-success"
            }`}
          >
            {tono === "negativo" ? "−" : "+"}
            {total}
          </span>
        )}
      </button>
      {abierto && children}
    </section>
  );
}
