/**
 * Control segmentado: pocas opciones que se excluyen entre sí, todas a la vista.
 *
 * Es lo que usan Lista/Tablero, Comparativo/Configurar/Objetivos, 3m/6m/12m,
 * Evento/Recordatorio, Cargo/Pago. **No** es un filtro: un filtro se abre sobre
 * un conjunto que crece con los datos del usuario —sus proyectos, sus
 * etiquetas— y ahí va `ChipFiltro`. Aquí las opciones las decide el programa y
 * son siempre las mismas.
 *
 * Estaba escrito once veces, con seis tamaños distintos de opción, con
 * `transition-colors` de menos en una y `hover` en el inactivo solo en dos.
 */

export type SegmentoTamano = "md" | "sm";

/** La caja hundida que agrupa las opciones. */
export function Segmentado({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={`flex gap-1 rounded-app bg-surface-2 p-1 ${className}`.trim()}>{children}</div>;
}

/**
 * Clases de una opción. Va como función y no como componente porque unas son
 * `<Link>` (navegan, y el estado vive en la URL) y otras `<button>` (el estado
 * es del formulario).
 */
export function clasesSegmento(
  activo: boolean,
  { tamano = "md", lleno = false }: { tamano?: SegmentoTamano; lleno?: boolean } = {}
): string {
  return [
    "inline-flex items-center justify-center gap-1.5 rounded-chip font-medium transition-colors",
    tamano === "md" ? "px-3 py-1 text-sm" : "px-2 py-1 text-xs",
    // `flex-1` cuando el grupo ocupa todo el ancho de un formulario, para que
    // las opciones midan lo mismo y no según lo largo de su texto.
    lleno ? "flex-1" : "",
    activo ? "bg-surface text-text shadow-reposo" : "text-muted hover:text-text",
  ]
    .filter(Boolean)
    .join(" ");
}
