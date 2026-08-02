"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { GripVertical } from "lucide-react";
import { reordenarCuentasAction } from "@/app/finanzas/actions";

/**
 * Acomodar las tarjetas arrastrándolas.
 *
 * Con eventos de puntero y no con el arrastre de HTML: el de HTML no existe en
 * el teléfono, y aquí la tarjeta ocupa casi toda la pantalla, que es justo donde
 * más se quiere mover.
 *
 * Se arrastra desde el asa —no desde la tarjeta entera— porque la tarjeta ya
 * está cubierta por un enlace a su detalle y porque en el teléfono un arrastre
 * sobre ella competiría con el desplazamiento de la página.
 *
 * El orden se guarda al soltar, no en cada movimiento: mover una tarjeta tres
 * lugares son tres saltos, y sería una escritura por cada uno.
 */

type Ctx = {
  /** Arranca el arrastre de esta tarjeta. */
  iniciar: (id: string, e: React.PointerEvent) => void;
  /** Cuál va en el aire, para pintarla distinta. */
  arrastrando: string | null;
};

const OrdenCtx = createContext<Ctx | null>(null);

/** En el servidor no hay layout que medir, y `useLayoutEffect` avisaría por eso. */
const useLayoutEffectSeguro = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** El asa solo existe donde hay rejilla ordenable; si no, esto devuelve null. */
export function useOrdenable() {
  return useContext(OrdenCtx);
}

/** El asa que se toma para arrastrar. La pinta cada tarjeta junto a sus acciones. */
export function AsaOrden({ id, oscuro = true }: { id: string; oscuro?: boolean }) {
  const ctx = useOrdenable();
  if (!ctx) return null;
  return (
    <button
      type="button"
      // `touch-action: none` para que el dedo arrastre la tarjeta en vez de
      // desplazar la página; sin esto en el teléfono no se puede mover nada.
      style={{ touchAction: "none" }}
      onPointerDown={(e) => ctx.iniciar(id, e)}
      className={`area-toque grid h-7 w-7 cursor-grab place-items-center rounded-full transition-colors active:cursor-grabbing ${
        oscuro
          ? "text-slate-600 hover:bg-white/70 hover:text-slate-900"
          : "text-muted hover:bg-surface-2 hover:text-accent"
      }`}
      aria-label="Mover de lugar"
      title="Arrastra para mover de lugar"
    >
      <GripVertical size={15} />
    </button>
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
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const caja = useRef<HTMLDivElement>(null);
  // Dónde está el puntero. En una referencia y no en estado porque lo consulta
  // el bucle de desplazamiento en cada cuadro y no debe repintar nada.
  const puntero = useRef({ x: 0, y: 0 });
  // Dónde estaban el puntero y la tarjeta cuando se la tomó. Con esas dos
  // anclas se calcula cuánto tiene que correrse la tarjeta para quedar pegada
  // al cursor, aunque su hueco se haya movido de sitio mientras tanto.
  const anclas = useRef<{
    id: string;
    puntero: { x: number; y: number };
    hueco: { x: number; y: number };
  } | null>(null);
  // El orden con el que se arrancó el arrastre: al soltar solo se guarda si de
  // verdad cambió algo.
  const [ordenAlTomar, setOrdenAlTomar] = useState<string[]>([]);

  /** El envoltorio de una tarjeta y la capa de dentro, que es la que se mueve. */
  const capasDe = useCallback((id: string) => {
    const hueco = caja.current?.querySelector<HTMLElement>(
      `[data-orden-id="${CSS.escape(id)}"]`
    );
    return { hueco, capa: hueco?.firstElementChild as HTMLElement | undefined };
  }, []);

  /**
   * Pega la tarjeta al cursor.
   *
   * No basta con el desplazamiento del puntero: mientras arrastras, su hueco se
   * va cambiando de lugar entre las demás. Por eso se le resta cuánto se movió
   * el hueco — si no, la tarjeta daría un brinco cada vez que se reacomoda.
   *
   * Se escribe directo en el nodo y no por estado: son decenas de eventos por
   * segundo y repintar React en cada uno se sentiría pesado.
   */
  const pegarAlCursor = useCallback(() => {
    const a = anclas.current;
    if (!a) return;
    const { hueco, capa } = capasDe(a.id);
    if (!hueco || !capa) return;
    const dx = puntero.current.x + window.scrollX - a.puntero.x - (hueco.offsetLeft - a.hueco.x);
    const dy = puntero.current.y + window.scrollY - a.puntero.y - (hueco.offsetTop - a.hueco.y);
    // `translate` no lleva transición mientras se arrastra: la tarjeta tiene
    // que estar donde está el cursor, no ir camino a donde estuvo.
    capa.style.translate = `${dx}px ${dy}px`;
  }, [capasDe]);

  // Si el servidor manda otro orden —se agregó o se archivó una tarjeta— se
  // adopta. Se ajusta durante el render y no en un efecto: así no hay un pintado
  // intermedio con el orden viejo. Se compara por contenido porque el array
  // llega nuevo en cada render.
  const firma = idsIniciales.join();
  const [firmaPrevia, setFirmaPrevia] = useState(firma);
  if (firma !== firmaPrevia) {
    setFirmaPrevia(firma);
    setOrden(idsIniciales);
  }

  const iniciar = useCallback(
    (id: string, e: React.PointerEvent) => {
      // Solo el botón principal; con el derecho se abre el menú del navegador.
      if (e.button !== 0) return;
      e.preventDefault();
      const hueco = (e.target as HTMLElement).closest<HTMLElement>("[data-orden-id]");
      if (!hueco) return;
      puntero.current = { x: e.clientX, y: e.clientY };
      anclas.current = {
        id,
        puntero: { x: e.clientX + window.scrollX, y: e.clientY + window.scrollY },
        hueco: { x: hueco.offsetLeft, y: hueco.offsetTop },
      };
      hueco.firstElementChild?.classList.add("levantada");
      setOrdenAlTomar(orden);
      setArrastrando(id);
    },
    [orden]
  );

  const ctx = useMemo(() => ({ iniciar, arrastrando }), [iniciar, arrastrando]);

  useEffect(() => {
    if (!arrastrando) return;

    /** Sobre cuál tarjeta está el puntero ahora mismo, y reacomodar si cambió. */
    function reacomodar() {
      const { x, y } = puntero.current;
      // Todas las capas bajo el cursor y no solo la primera: la tarjeta en el
      // aire va pegada al cursor, y aunque su envoltorio deja pasar el puntero,
      // sus botones de acción lo reponen. Sin recorrer hacia abajo, el cursor
      // se encontraba a sí mismo y no reacomodaba nada.
      let bajo: HTMLElement | null = null;
      for (const capa of document.elementsFromPoint(x, y)) {
        const env = (capa as HTMLElement).closest<HTMLElement>("[data-orden-id]");
        if (!env || env.dataset.ordenId === arrastrando) continue;
        bajo = env;
        break;
      }
      const destino = bajo?.dataset.ordenId;
      if (!destino) return;
      if (!caja.current?.contains(bajo!)) return; // otra rejilla: no se mezclan

      setOrden((actual) => {
        const desde = actual.indexOf(arrastrando!);
        const hasta = actual.indexOf(destino);
        if (desde < 0 || hasta < 0 || desde === hasta) return actual;

        // Hay que haber rebasado el CENTRO de la vecina, no solo haberla
        // tocado. Sin esto el orden oscila: al intercambiarse, el cursor cae
        // sobre la otra y la manda de vuelta, ida y vuelta en cada cuadro.
        // Pasado el centro, deshacer el cambio exige volver a cruzarlo, que es
        // lo que da el "clic" de que se acomodó.
        const rD = bajo!.getBoundingClientRect();
        const rA = capasDe(arrastrando!).hueco?.getBoundingClientRect();
        if (rA) {
          const cD = { x: rD.x + rD.width / 2, y: rD.y + rD.height / 2 };
          const cA = { x: rA.x + rA.width / 2, y: rA.y + rA.height / 2 };
          // El eje que decide es si están en renglones distintos, no cuál
          // distancia es mayor: con la rejilla envuelta, la última de una fila
          // y la primera de la siguiente están lejos en horizontal y pegadas
          // en vertical, y comparando la horizontal el orden se volvía loco.
          const otraFila = Math.abs(cD.y - cA.y) > rD.height / 2;
          const donde = otraFila ? y : x;
          const centro = otraFila ? cD.y : cD.x;
          if (hasta > desde ? donde < centro : donde > centro) return actual;
        }

        const copia = [...actual];
        copia.splice(hasta, 0, ...copia.splice(desde, 1));
        return copia;
      });
    }

    function alMover(e: PointerEvent) {
      puntero.current = { x: e.clientX, y: e.clientY };
      pegarAlCursor();
      reacomodar();
    }

    /**
     * Arrimar la tarjeta al borde desplaza la página.
     *
     * Sin esto, en el teléfono las tarjetas se apilan y solo caben tres o
     * cuatro: mover una al final era imposible, porque el destino ni siquiera
     * estaba en pantalla y no hay nada bajo el dedo que detectar.
     *
     * Va en un bucle de cuadro y no dentro de `alMover` porque el dedo puede
     * quedarse quieto pegado al borde, y ahí ya no llegan más movimientos.
     */
    let cuadro = 0;
    function desplazar() {
      const { y } = puntero.current;
      const alto = window.innerHeight;
      const ZONA = 100; // franja sensible arriba y abajo
      const VEL = 16; // píxeles por cuadro a fondo
      let dy = 0;
      if (y > 0 && y < ZONA) dy = -VEL * (1 - y / ZONA);
      else if (y > alto - ZONA) dy = VEL * (1 - (alto - y) / ZONA);
      if (dy !== 0) {
        window.scrollBy(0, dy);
        // Al desplazarse cambia lo que hay bajo el dedo aunque él no se mueva,
        // y la tarjeta tiene que seguir pegada a él.
        pegarAlCursor();
        reacomodar();
      }
      cuadro = requestAnimationFrame(desplazar);
    }
    cuadro = requestAnimationFrame(desplazar);

    // `orden` viene del cierre y está al día: el efecto se rearma en cada
    // reacomodo, que es justo lo que hace falta para guardar el orden final.
    function alSoltar() {
      const a = anclas.current;
      if (a) {
        const { capa } = capasDe(a.id);
        if (capa) {
          // Aterriza: ahora sí con transición en `translate`, para que la
          // tarjeta viaje del cursor a su hueco en vez de aparecer allí.
          capa.classList.add("aterrizando");
          capa.classList.remove("levantada");
          capa.style.translate = "";
          const fin = () => {
            capa.classList.remove("aterrizando");
            capa.removeEventListener("transitionend", fin);
          };
          capa.addEventListener("transitionend", fin);
        }
      }
      anclas.current = null;
      setArrastrando(null);
      if (orden.join() !== ordenAlTomar.join()) {
        startTransition(() => reordenarCuentasAction(orden));
      }
    }

    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    // Si el sistema se lleva el puntero (una llamada, un gesto del navegador)
    // se guarda igual: soltar a medias no debe perder lo que ya se movió.
    window.addEventListener("pointercancel", alSoltar);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
    };
  }, [arrastrando, orden, ordenAlTomar, pegarAlCursor, capasDe]);

  /**
   * Que las demás se hagan a un lado en vez de saltar.
   *
   * Cuando el orden cambia, React las repinta ya en su sitio nuevo: aquí se
   * mide dónde quedó cada una, se la devuelve de un salto a donde estaba —sin
   * transición, así que no se ve— y se la suelta en el cuadro siguiente para
   * que viaje sola. Es el truco de siempre: medir, invertir, soltar.
   *
   * Se miden posiciones relativas al contenedor (`offsetTop`) y no al hueco de
   * la ventana: al arrastrar contra el borde la página se desplaza, y con
   * coordenadas de pantalla toda la rejilla parecería moverse en cada cuadro.
   *
   * La que va en el aire se queda fuera: está bajo el dedo, y animarla sería
   * verla llegar tarde a donde ya está el puntero.
   */
  const sitios = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffectSeguro(() => {
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const nodo of caja.current?.querySelectorAll<HTMLElement>("[data-orden-id]") ?? []) {
      const id = nodo.dataset.ordenId;
      if (!id) continue;
      const ahora = { x: nodo.offsetLeft, y: nodo.offsetTop };
      const antes = sitios.current.get(id);
      sitios.current.set(id, ahora);
      if (!antes || !suave || id === arrastrando) continue;
      const dx = antes.x - ahora.x;
      const dy = antes.y - ahora.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      nodo.style.transition = "none";
      nodo.style.translate = `${dx}px ${dy}px`;
      requestAnimationFrame(() => {
        nodo.style.transition = "";
        nodo.style.translate = "";
      });
    }
    // El hueco de la arrastrada también acaba de cambiar de sitio: hay que
    // recalcular su desplazamiento antes de pintar, o daría un brinco.
    if (arrastrando) pegarAlCursor();
  });

  // Indexadas por id, para pintarlas en el orden del estado sin volver a
  // pedirle nada al servidor.
  const porId = new Map(tarjetas.map((t) => [t.id, t.nodo]));

  return (
    <OrdenCtx.Provider value={ctx}>
      <div ref={caja} className={className}>
        {orden.map((id) => (
          // Dos capas a propósito: la de fuera es la que viaja a su nuevo sitio
          // (y a la que se le pone la transformación del FLIP), la de dentro es
          // la que se levanta. Juntas se pisarían: `transform` es una sola.
          <div
            key={id}
            data-orden-id={id}
            // `transition-transform` tiene que estar en la clase: al soltar, el
            // FLIP borra la transición en línea y cae en esta.
            className={`orden-hueco ${
              // En el aire: por encima de las demás y dejando pasar el puntero,
              // para que la prueba de qué hay debajo encuentre a las vecinas.
              arrastrando === id ? "pointer-events-none relative z-10" : ""
            }`}
          >
            {/* La capa de dentro es la que se pega al cursor y la que se
                levanta. Ver `.orden-capa` en globals.css: son dos propiedades
                separadas justamente para poder animar una y la otra no. */}
            <div className="orden-capa">
              {porId.get(id)}
            </div>
          </div>
        ))}
      </div>
    </OrdenCtx.Provider>
  );
}
