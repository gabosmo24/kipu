"use client";

import { cloneElement, isValidElement, useId } from "react";

/**
 * Campos de formulario.
 *
 * Antes cada archivo declaraba su propio `inputCls` y su propio `labelCls`: 34
 * y 24 declaraciones para 325 usos, ya divergiendo en cinco variantes —unas con
 * `placeholder:text-muted`, otras sin él; unas a 12 px, otras a 11—. El mismo
 * formulario se veía distinto según por dónde entraras.
 *
 * `Campo` envuelve el control en un `<label>` de verdad: la asociación queda
 * implícita, sin `id` que inventar ni que se pueda olvidar, y al hacer clic en
 * el texto se enfoca el control.
 *
 * **La ayuda va fuera de esa etiqueta, enlazada con `aria-describedby`.** Antes
 * vivía dentro, y el algoritmo que calcula el nombre accesible concatena todo
 * lo que encuentra ahí: el campo de MSI se anunciaba como *"Tarjeta donde se
 * cargaLa mensualidad se sumará al pago de esa tarjeta cada mes."* —la
 * explicación pegada al nombre, sin ni un espacio, y repetida cada vez que
 * caes en el campo—. Como descripción se lee después, y quien ya la conoce
 * puede saltársela.
 *
 * Es `"use client"` solo por el `useId` que hace falta para ese enlace. No
 * cambia nada: los 30 archivos que importan de aquí ya eran de cliente.
 */

/** Clases del control. Se exporta para los casos que no pasan por `Campo`. */
export const campoCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

/** Versión compacta, para controles dentro de filas de lista o tablas. */
export const campoClsSm =
  "w-full rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none placeholder:text-muted focus:border-accent";

/** Igual que la compacta, alineada a la derecha: montos. */
export const campoClsMonto = `${campoClsSm} text-right font-mono`;

export const etiquetaCls = "mb-1 block text-xs font-medium text-muted";

export default function Campo({
  label,
  ayuda,
  children,
  className = "",
}: {
  label: string;
  /** Una línea de contexto bajo el control, como descripción del campo. */
  ayuda?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ayudaId = useId();

  // Se le cuelga al control que venga dentro. Si `children` no es un elemento
  // suelto —dos controles, un fragmento— se deja como está: enlazar la ayuda a
  // uno solo de ellos sería peor que no enlazarla, y esos casos no usan `ayuda`.
  const control =
    ayuda && isValidElement<{ "aria-describedby"?: string }>(children)
      ? cloneElement(children, { "aria-describedby": ayudaId })
      : children;

  return (
    <div className={`block ${className}`}>
      <label className="block">
        <span className={etiquetaCls}>{label}</span>
        {control}
      </label>
      {ayuda && (
        <span id={ayudaId} className="mt-1 block text-micro leading-snug text-muted">
          {ayuda}
        </span>
      )}
    </div>
  );
}
