"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import Sortable from "sortablejs";
import { GripVertical } from "lucide-react";
import { reordenarCuentasAction } from "@/app/finanzas/actions";

/**
 * Acomodar las tarjetas arrastrándolas, con SortableJS.
 *
 * Esto estuvo escrito a mano y no acababa de salir: seguir al cursor, apartar a
 * las vecinas, elegir con qué eje comparar en una rejilla que envuelve, no
 * oscilar al intercambiar, desplazar la página al llegar al borde. Cada una
 * tiene su truco y juntas son una librería.
 *
 * Se arrastra desde el asa —no desde la tarjeta entera— porque la tarjeta ya
 * está cubierta por un enlace a su detalle, y porque en el teléfono un arrastre
 * sobre ella competiría con el desplazamiento de la página.
 */

/** Solo existe donde hay rejilla ordenable; si no, el asa no se pinta. */
const OrdenCtx = createContext(false);

export function AsaOrden({ oscuro = true }: { oscuro?: boolean }) {
  const hayRejilla = useContext(OrdenCtx);
  if (!hayRejilla) return null;
  return (
    <span
      // El asa que busca SortableJS. Va como `span` y no como `button`: no
      // dispara ninguna acción, y anunciarla como botón prometería un
      // comportamiento con teclado que el arrastre no tiene.
      data-asa-orden
      role="presentation"
      className={`area-toque grid h-7 w-7 cursor-grab place-items-center rounded-full transition-colors active:cursor-grabbing ${
        oscuro
          ? "text-slate-600 hover:bg-white/70 hover:text-slate-900"
          : "text-muted hover:bg-surface-2 hover:text-accent"
      }`}
      title="Arrastra para mover de lugar"
    >
      <GripVertical size={15} />
    </span>
  );
}

export default function RejillaOrdenable({
  tarjetas,
  className = "",
}: {
  /** Cada tarjeta ya pintada, con su id al lado. En el orden del servidor. */
  tarjetas: Array<{ id: string; nodo: React.ReactNode }>;
  className?: string;
}) {
  const idsIniciales = tarjetas.map((t) => t.id);
  const [orden, setOrden] = useState(idsIniciales);
  const [, startTransition] = useTransition();
  const caja = useRef<HTMLDivElement>(null);

  // Si el servidor manda otro orden —se agregó o se archivó una tarjeta— se
  // adopta. Se ajusta durante el render y no en un efecto: así no hay un
  // pintado intermedio con el orden viejo.
  const firma = idsIniciales.join();
  const [firmaPrevia, setFirmaPrevia] = useState(firma);
  if (firma !== firmaPrevia) {
    setFirmaPrevia(firma);
    setOrden(idsIniciales);
  }

  useEffect(() => {
    if (!caja.current) return;
    const sortable = Sortable.create(caja.current, {
      handle: "[data-asa-orden]",
      animation: 200,
      easing: "cubic-bezier(0.77, 0, 0.175, 1)",
      // Cuánto hay que invadir a la vecina para que se aparte. Con las tarjetas
      // grandes, un umbral bajo las reacomoda antes de tiempo; a 0.65 hay que
      // meterse de verdad, y así el orden no baila.
      swapThreshold: 0.65,
      // La implementación propia de la librería en vez del arrastre de HTML:
      // esa no existe en el teléfono, que es donde más se quiere mover una
      // tarjeta, y además deja estilar lo que va en el aire.
      // Al llegar al borde, la página se desplaza sola.
      scroll: true,
      scrollSensitivity: 100,
      scrollSpeed: 12,
      // Sin `forceFallback`: con él, la detección de sobre quién estás no
      // encontraba nunca a la vecina en esta rejilla —el arrastre arrancaba
      // pero no reordenaba nada— y la librería ya cae a su propia
      // implementación por su cuenta en pantallas táctiles.
      ghostClass: "orden-hueco",
      dragClass: "orden-volando",
      onEnd(evt) {
        const { oldIndex, newIndex, item, from } = evt;
        if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;
        // Deshacer lo que Sortable hizo en el DOM: aquí manda React, y dejarle
        // el nodo movido hace que el siguiente render pelee con la librería.
        from.removeChild(item);
        from.insertBefore(item, from.children[oldIndex] ?? null);

        // El orden vigente se lee del DOM ya restaurado, y no del estado: el
        // efecto se monta una sola vez, así que su copia de `orden` sería la
        // del primer render. Guardar y avisar van fuera del actualizador, que
        // tiene que ser puro.
        const actual = Array.from(from.children)
          .map((n) => (n as HTMLElement).dataset.ordenId)
          .filter((id): id is string => Boolean(id));
        const copia = [...actual];
        copia.splice(newIndex, 0, ...copia.splice(oldIndex, 1));
        setOrden(copia);
        startTransition(() => reordenarCuentasAction(copia));
      },
    });
    return () => sortable.destroy();
  }, []);

  // Indexadas por id, para pintarlas en el orden del estado sin volver a
  // pedirle nada al servidor.
  const porId = new Map(tarjetas.map((t) => [t.id, t.nodo]));

  return (
    <OrdenCtx.Provider value>
      <div ref={caja} className={className}>
        {orden.map((id) => (
          <div key={id} data-orden-id={id}>
            {porId.get(id)}
          </div>
        ))}
      </div>
    </OrdenCtx.Provider>
  );
}
