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
  /** Una línea de contexto bajo el control. Va como parte de la etiqueta, así
   *  que un lector de pantalla la lee junto con el nombre del campo. */
  ayuda?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={etiquetaCls}>{label}</span>
      {children}
      {ayuda && <span className="mt-1 block text-micro leading-snug text-muted">{ayuda}</span>}
    </label>
  );
}
