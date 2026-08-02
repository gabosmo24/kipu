"use client";

import { useEffect } from "react";

/**
 * Los enlaces y las imágenes dejan de ser arrastrables.
 *
 * El navegador deja arrastrar cualquier `<a href>` por su cuenta y, mientras
 * dura, enseña la URL flotando encima. En Kipu eso nunca sirve para nada —no
 * hay ningún sitio donde soltar un enlace— y estorba: en las tarjetas salía
 * justo encima al intentar moverlas, y en la barra lateral al querer arrastrar
 * cualquier otra cosa.
 *
 * Un solo oyente en el documento en vez de `draggable={false}` repartido por
 * cada enlace de la app: eso último hay que acordarse de ponerlo cada vez, y
 * basta olvidarlo una vez para que reaparezca.
 *
 * No estorba a SortableJS: lo que él arrastra son los contenedores de cada
 * fila, no los enlaces de dentro.
 */
export default function SinArrastreDeEnlaces() {
  useEffect(() => {
    function alArrastrar(e: DragEvent) {
      const destino = e.target as HTMLElement | null;
      if (destino?.closest?.("a[href], img")) e.preventDefault();
    }
    // En captura: llega antes que cualquier manejador de la página.
    document.addEventListener("dragstart", alArrastrar, true);
    return () => document.removeEventListener("dragstart", alArrastrar, true);
  }, []);

  return null;
}
