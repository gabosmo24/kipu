"use client";

import { ListTree } from "lucide-react";
import { Flecha } from "@/components/ui/desplegable";

/**
 * "1/3" con cara de algo, no dos números sueltos.
 *
 * Antes el avance de las subtareas era un `0/2` del mismo tamaño y color que la
 * fecha y el proyecto, así que ni se veía ni se leía como un control. Aquí es
 * una pastilla con su ícono, su barra y —cuando abre algo— su flecha.
 *
 * En la lista se toca para desplegar; en el kanban, donde no hay espacio para
 * abrir nada, es solo el dato. Por eso `props` es opcional: sin él se pinta como
 * texto y no como botón.
 */
export default function ChipSubtareas({
  hechas,
  total,
  abierto,
  props,
}: {
  hechas: number;
  total: number;
  /** Solo cuando se puede desplegar. */
  abierto?: boolean;
  props?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  if (total === 0) return null;
  const completas = hechas === total;
  // `text-micro` va aquí y no heredado: en la lista el renglón de datos ya lo
  // trae, pero en el kanban cada dato lo lleva por su cuenta y el chip salía
  // con el tamaño base, del doble y en un renglón para él solo.
  const base = `inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-micro font-medium ${
    completas
      ? "border-success/40 text-success"
      : `border-line text-muted${props ? " transition-colors hover:border-accent hover:text-accent" : ""}`
  }`;

  const dentro = (
    <>
      <ListTree size={11} />
      <span>
        {hechas}/{total}
      </span>
      <span className="h-1 w-6 overflow-hidden rounded-full bg-surface-2">
        <span
          className={`block h-full rounded-full ${completas ? "bg-success" : "bg-accent"}`}
          style={{ width: `${(hechas / total) * 100}%` }}
        />
      </span>
      {props && <Flecha abierto={Boolean(abierto)} size={10} />}
    </>
  );

  if (!props) return <span className={base}>{dentro}</span>;
  return (
    <button {...props} title={abierto ? "Ocultar subtareas" : "Ver subtareas"} className={base}>
      {dentro}
    </button>
  );
}
