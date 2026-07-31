"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * Lista larga recortada a los primeros `tope`, con "Ver más" para desplegar el
 * resto dentro de una caja con scroll propio.
 *
 * Los renglones se reciben ya renderizados desde el servidor: así el componente
 * no sabe nada de lo que lista y sirve igual para pagos, movimientos o lo que
 * venga.
 */
export default function ListaVerMas({
  items,
  tope = 5,
  etiqueta = "elementos",
}: {
  items: React.ReactNode[];
  tope?: number;
  /** Cómo nombrar lo que se lista en el botón: "8 pagos más". */
  etiqueta?: string;
}) {
  const [todo, setTodo] = useState(false);
  const sobran = items.length - tope;

  return (
    <>
      <ul
        className={`space-y-2 ${
          todo ? "scroll-estable max-h-[26rem] overflow-y-auto pr-1" : ""
        }`}
      >
        {/* Los renglones traen su propio `<li>`: aquí solo se recortan. */}
        {todo ? items : items.slice(0, tope)}
      </ul>

      {sobran > 0 && (
        <button
          type="button"
          onClick={() => setTodo((v) => !v)}
          aria-expanded={todo}
          className="mt-2 flex items-center gap-1 text-xs text-accent transition-colors hover:text-accent-hover"
        >
          {todo ? (
            <>
              <ChevronUp size={13} /> Ver menos
            </>
          ) : (
            <>
              <ChevronDown size={13} /> Ver {sobran} {etiqueta} más
            </>
          )}
        </button>
      )}
    </>
  );
}
