"use client";

import { useCallback, useId, useState } from "react";
import { ChevronRight } from "lucide-react";

/**
 * Filas que esconden algo debajo: el formulario de pago en la agenda, el cobro
 * de un por-cobrar, las subtareas de un pendiente.
 *
 * Dos cosas que faltaban. Una, que el mismo gesto que abre cierre: había filas
 * que solo se cerraban con "Cancelar", y otras sin ninguna salida. Dos, que se
 * pueda tocar la fila entera y no un botón de 12 px, que en el teléfono es la
 * diferencia entre atinarle y no.
 *
 * La flecha sigue siendo un botón de verdad —es la que anuncia el estado a un
 * lector de pantalla y la que responde al teclado—; el clic en la fila es un
 * atajo para el dedo y el ratón, no la única puerta.
 */

/** Lo que ya es clicable por su cuenta: ahí el clic no es de la fila. */
const CONTROLES =
  "button, a, input, select, textarea, label, summary, [role='checkbox'], [contenteditable='true']";

/**
 * Convierte una acción en un manejador de clic para toda una fila, ignorando lo
 * que ya tiene dueño. Se usa suelto cuando la fila no despliega nada sino que
 * abre algo —la tarjeta del tablero abre la edición—.
 */
export function alClicDeFila(accion: () => void) {
  return (e: React.MouseEvent) => {
    const destino = e.target as HTMLElement | null;
    // Un clic sobre un control de la fila le pertenece a ese control.
    if (destino?.closest(CONTROLES)) return;
    // Y soltar el botón al terminar de seleccionar texto no es un clic: sin
    // esto, copiar el nombre de una cuenta cerraba la fila.
    if (window.getSelection()?.toString()) return;
    accion();
  };
}

export function useDesplegable(inicial = false) {
  const [abierto, setAbierto] = useState(inicial);
  const panelId = useId();

  const alternar = useCallback(() => setAbierto((v) => !v), []);
  const cerrar = useCallback(() => setAbierto(false), []);
  const abrir = useCallback(() => setAbierto(true), []);

  const alFila = useCallback((e: React.MouseEvent) => alClicDeFila(alternar)(e), [alternar]);

  return {
    abierto,
    alternar,
    abrir,
    cerrar,
    /** Va en el renglón de encabezado, nunca en el contenedor: si envolviera al
     *  panel, tocar dentro del formulario abierto lo cerraría. */
    propsFila: { onClick: alFila, className: "cursor-pointer" },
    /** Va en la flecha. */
    propsBoton: {
      type: "button" as const,
      onClick: alternar,
      "aria-expanded": abierto,
      "aria-controls": panelId,
    },
    /** Va en lo que se despliega. */
    propsPanel: { id: panelId },
  };
}

/** La flecha, con el giro que ya usaban la barra lateral y los archivados. */
export function Flecha({ abierto, size = 12 }: { abierto: boolean; size?: number }) {
  return (
    <ChevronRight
      size={size}
      className={`shrink-0 transition-transform ${abierto ? "rotate-90" : ""}`}
    />
  );
}
