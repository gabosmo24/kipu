"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Sortable from "sortablejs";
import { GripVertical } from "lucide-react";

/**
 * Acomodar arrastrando, con SortableJS.
 *
 * Escribirlo a mano no acababa de salir: seguir al cursor, apartar a las
 * vecinas, elegir con qué eje comparar cuando la rejilla envuelve, no oscilar
 * al intercambiar, desplazar la página al llegar al borde. Cada una tiene su
 * truco y juntas son una librería.
 *
 * Se arrastra desde un asa y no desde la fila entera: las filas de esta app
 * llevan enlaces, casillas y botones, y un arrastre encima competiría con
 * ellos y con el desplazamiento de la página en el teléfono.
 *
 * Sortable mueve el DOM y React también quiere mandar. Al soltar se deshace lo
 * que hizo la librería y se deja que React vuelva a pintar desde el estado: si
 * no, los dos pelean por los mismos nodos.
 */

/** Cada asa se pinta solo dentro de su lista; fuera no existe. */
const ZonaCtx = createContext<string | null>(null);

/**
 * El asa. La zona la ata a su nivel: en Por cobrar hay una lista dentro de
 * otra, y sin distinguirlas tirar de un cobro movería a su deudor entero.
 */
export function Asa({ className = "", size = 15 }: { className?: string; size?: number }) {
  const zona = useContext(ZonaCtx);
  if (!zona) return null;
  return (
    <span
      // El asa que busca SortableJS. Va como `span` y no como `button`: no
      // dispara ninguna acción, y anunciarla como botón prometería un
      // comportamiento con teclado que el arrastre no tiene.
      data-asa={zona}
      role="presentation"
      className={`area-toque grid h-7 w-7 shrink-0 cursor-grab place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-accent active:cursor-grabbing ${className}`}
      title="Arrastra para mover de lugar"
    >
      <GripVertical size={size} />
    </span>
  );
}

export default function ListaOrdenable({
  zona,
  items,
  onOrden,
  as: Tag = "ul",
  className = "",
  itemClassName = "",
}: {
  /** Nombre del nivel; el asa y la lista tienen que coincidir. */
  zona: string;
  /** Cada elemento ya pintado, con su id al lado. En el orden del servidor. */
  items: Array<{ id: string; nodo: React.ReactNode }>;
  /** Se llama al soltar, con los ids en su orden nuevo. */
  onOrden: (ids: string[]) => void;
  as?: "ul" | "div";
  className?: string;
  itemClassName?: string;
}) {
  const idsIniciales = items.map((i) => i.id);
  const [orden, setOrden] = useState(idsIniciales);
  const caja = useRef<HTMLElement>(null);
  // El efecto de Sortable se monta una sola vez; sin esto usaría el `onOrden`
  // del primer render, que puede tener datos viejos en su cierre. Se actualiza
  // en un efecto y no al pintar: escribir una referencia durante el render no
  // está permitido.
  const alSoltar = useRef(onOrden);
  useEffect(() => {
    alSoltar.current = onOrden;
  });

  // Si el servidor manda otro orden —se agregó o se borró algo— se adopta. Se
  // ajusta durante el render y no en un efecto: así no hay un pintado
  // intermedio con el orden viejo.
  const firma = idsIniciales.join();
  const [firmaPrevia, setFirmaPrevia] = useState(firma);
  if (firma !== firmaPrevia) {
    setFirmaPrevia(firma);
    setOrden(idsIniciales);
  }

  useEffect(() => {
    if (!caja.current) return;
    const sortable = Sortable.create(caja.current, {
      handle: `[data-asa="${zona}"]`,
      // Solo los hijos de ESTE nivel: sin esto, en Por cobrar la lista de
      // deudores se llevaría también los cobros de dentro.
      draggable: `[data-orden-zona="${zona}"]`,
      animation: 200,
      easing: "cubic-bezier(0.77, 0, 0.175, 1)",
      // Cuánto hay que invadir a la vecina para que se aparte. Con un umbral
      // bajo se reacomoda antes de tiempo y el orden baila.
      swapThreshold: 0.65,
      // Al llegar al borde, la página se desplaza sola.
      scroll: true,
      scrollSensitivity: 100,
      scrollSpeed: 12,
      ghostClass: "orden-hueco",
      dragClass: "orden-volando",
      // Mientras dura el arrastre, el enlace que cubre la fila queda inerte:
      // es el que hace que el navegador enseñe su URL encima de la tarjeta, y
      // además un clic accidental al soltar no debe navegar a ningún lado.
      onStart() {
        document.body.classList.add("arrastrando-orden");
      },
      onEnd(evt) {
        document.body.classList.remove("arrastrando-orden");
        const { oldIndex, newIndex, item, from } = evt;
        if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;
        // Deshacer lo que Sortable hizo en el DOM: aquí manda React.
        from.removeChild(item);
        from.insertBefore(item, from.children[oldIndex] ?? null);

        // El orden vigente se lee del DOM ya restaurado, no del estado: el
        // efecto se monta una sola vez y su copia sería la del primer render.
        const actual = Array.from(from.children)
          .map((n) => (n as HTMLElement).dataset.ordenId)
          .filter((id): id is string => Boolean(id));
        const copia = [...actual];
        copia.splice(newIndex, 0, ...copia.splice(oldIndex, 1));
        setOrden(copia);
        alSoltar.current(copia);
      },
    });
    return () => sortable.destroy();
  }, [zona]);

  const porId = new Map(items.map((i) => [i.id, i.nodo]));
  // El envoltorio sigue a la lista: `li` dentro de `ul`, `div` dentro de `div`.
  const Envoltorio = Tag === "ul" ? "li" : "div";

  return (
    <ZonaCtx.Provider value={zona}>
      <Tag ref={caja as never} className={className}>
        {orden.map((id) => (
          <Envoltorio
            key={id}
            data-orden-zona={zona}
            data-orden-id={id}
            className={itemClassName}
          >
            {porId.get(id)}
          </Envoltorio>
        ))}
      </Tag>
    </ZonaCtx.Provider>
  );
}
