"use client";

import { Children, cloneElement, isValidElement, useId } from "react";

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

/** Etiquetas que solo maquetan: si el control viene dentro de una de estas, hay
 *  que entrar a buscarlo en vez de colgarle el mensaje a la caja. */
const CAJAS = new Set(["div", "span", "p"]);

export default function Campo({
  label,
  ayuda,
  error,
  children,
  className = "",
}: {
  label: string;
  /** Una línea de contexto bajo el control, como descripción del campo. */
  ayuda?: string;
  /**
   * Lo que el servidor rechazó de ESTE campo. Sale de `campos` en el estado de
   * la acción (ver `lib/validacion.ts`). Se pinta debajo y se enlaza al
   * control, así que un lector lo anuncia al llegar al campo en vez de dejar
   * el motivo en una lista al pie del formulario.
   */
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ayudaId = useId();
  const errorId = useId();

  const describedby = [ayuda ? ayudaId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  // La ayuda y el error se le cuelgan al control, que es **el primer elemento**
  // de dentro. Va por posición y no adivinando cuál es un control: aquí entran
  // `<input>`, `<select>` y componentes propios como `CampoMonto`, y no hay
  // forma fiable de distinguirlos desde fuera.
  //
  // Recorrer los hijos y no mirar solo `children` importa: varios campos traen
  // el control MÁS una nota o un chip al lado, y ahí `children` es un arreglo.
  // Cuando eso pasaba, el enlace se saltaba en silencio —el mensaje se pintaba
  // pero el control no lo señalaba—, que es peor que no tenerlo.
  const control = (() => {
    if (!describedby) return children;
    const extra = {
      "aria-describedby": describedby,
      // `aria-invalid` es lo que hace que se anuncie COMO error y no como un
      // comentario más: sin él, el mensaje se lee igual que la ayuda.
      ...(error ? { "aria-invalid": true } : {}),
    };
    let yaMarcado = false;

    function marcar(nodos: React.ReactNode): React.ReactNode {
      return Children.map(nodos, (hijo) => {
        if (yaMarcado || !isValidElement<{ children?: React.ReactNode }>(hijo)) return hijo;
        // Una caja de maquetación no es el control: hay campos donde el input va
        // dentro de un `<div className="flex">` junto a su unidad ("cada [2]
        // semanas"). Marcarla a ella dejaba el mensaje colgado de un `<div>`,
        // que para un lector de pantalla no existe. Se entra a buscar dentro.
        if (typeof hijo.type === "string" && CAJAS.has(hijo.type)) {
          return cloneElement(hijo, undefined, marcar(hijo.props.children));
        }
        yaMarcado = true;
        return cloneElement(hijo as React.ReactElement<Record<string, unknown>>, extra);
      });
    }
    return marcar(children);
  })();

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
      {error && (
        <span id={errorId} className="mt-1 block text-micro leading-snug text-danger">
          {error}
        </span>
      )}
    </div>
  );
}

/**
 * Lo mismo que `Campo`, pero para **varios controles que responden a una sola
 * pregunta**: los siete días de la semana, la cantidad más su unidad, los
 * puntos de color.
 *
 * Una etiqueta nombra a UN control. Envolver siete casillas en un `<label>`
 * —que es lo que se hacía— no las nombra a ninguna: el nombre accesible se
 * calcula concatenando lo que hay dentro, así que cada casilla acababa
 * anunciándose con el texto de todas. Y si cada control ya trae su propio
 * `<label>`, quedan etiquetas anidadas, que es HTML inválido.
 *
 * `role="group"` con su propio nombre sí existe para esto: un lector anuncia
 * "¿Qué días?, grupo" al entrar y luego cada control con su nombre. El error
 * se cuelga del grupo, no de un control, porque el problema es del conjunto.
 */
export function Grupo({
  label,
  ayuda,
  error,
  children,
  className = "",
}: {
  label: string;
  ayuda?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ayudaId = useId();
  const errorId = useId();
  const describedby = [ayuda ? ayudaId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={className}>
      {/* Sin `aria-invalid`: no está definido para `group` —es de los controles
          que se llenan— y ponerlo igual es de las cosas que un lector ignora en
          silencio. El mensaje llega por `aria-describedby`, que sí vale aquí. */}
      <div role="group" aria-label={label} aria-describedby={describedby || undefined}>
        <span className={etiquetaCls}>{label}</span>
        {children}
      </div>
      {ayuda && (
        <span id={ayudaId} className="mt-1 block text-micro leading-snug text-muted">
          {ayuda}
        </span>
      )}
      {error && (
        <span id={errorId} className="mt-1 block text-micro leading-snug text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
