/**
 * Pastillas: filtros, datos y contadores.
 *
 * Tres piezas que se parecen y no son lo mismo:
 *
 * - **`clasesChipFiltro`** — filtra sobre un conjunto que crece con los datos
 *   del usuario: sus proyectos, sus etiquetas, los tipos de alerta que tiene.
 *   Se prende y se apaga. No confundir con `Segmentado`, que es para opciones
 *   fijas que decide el programa y se excluyen entre sí.
 * - **`Chip`** — no se toca: dice algo del renglón (el proyecto, "Liquidado",
 *   la prioridad). Estaba escrito 19 veces, con tres paddings y cinco formas de
 *   pintar el mismo tono.
 * - **`Contador`** — el número redondo del badge. Estaba cinco veces, y una de
 *   ellas sin el alto mínimo, así que salía más chica que las demás.
 */

export type ChipTono = "neutro" | "accent" | "success" | "danger" | "warning";

const TONO: Record<ChipTono, string> = {
  neutro: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
  warning: "bg-warning/10 text-warning",
};

/**
 * Clases de un chip de filtro. Va como función porque unos son `<Link>` —el
 * filtro vive en la URL— y otros `<label>` con una casilla escondida.
 */
export function clasesChipFiltro(
  activo: boolean,
  {
    color,
    circulo = false,
  }: {
    /** El chip trae color propio (una etiqueta); el fondo lo pone el `style`. */
    color?: string;
    /** Redondo y del mismo ancho que alto: los días de la semana, que son una
     *  letra y deben formar una fila pareja. */
    circulo?: boolean;
  } = {}
): string {
  const base = `inline-flex items-center gap-1.5 rounded-full border transition-colors ${
    circulo ? "h-8 w-8 justify-center text-xs" : "px-3 py-1 text-sm"
  }`;
  // Con color propio solo se reserva el sitio del borde: sin `border-transparent`
  // el chip mediría un píxel menos que sus vecinos y la fila se desalinearía.
  if (color) return `${base} border-transparent`;
  return `${base} ${
    activo ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
  }`;
}

/**
 * El color de una etiqueta, que lo elige el usuario y no la paleta.
 *
 * `1f` sobre el hexadecimal ≈ 12% de opacidad y `33` ≈ 20%: apagado se lee como
 * un fondo suave, prendido sube y se le dibuja el borde de su mismo color.
 */
export function estiloChipColor(color: string, activo = false): React.CSSProperties {
  return {
    backgroundColor: `${color}${activo ? "33" : "1f"}`,
    color,
    borderColor: activo ? color : "transparent",
  };
}

/**
 * Un dato del renglón. `color` es para lo que trae color propio del usuario
 * —las etiquetas—: ahí el tono se calcula del color y no de la paleta.
 */
export type ChipTamano = "sm" | "md";

/** Forma y tamaño, sin color: lo que comparten todos los chips. */
function formaChip(tamano: ChipTamano): string {
  return `inline-flex items-center gap-1 rounded-full font-medium ${
    tamano === "sm" ? "px-1.5 py-0.5 text-micro" : "px-2 py-1 text-xs"
  }`;
}

/** Solo el color de un tono. Para piezas que no son chips pero comparten paleta:
 *  el círculo del ícono en el calendario, por ejemplo. */
export function clasesTonoChip(tono: ChipTono): string {
  return TONO[tono];
}

/** Clases sueltas, para cuando el chip es un `<Link>` o un `<button>`. */
export function clasesChip(tono: ChipTono = "neutro", tamano: ChipTamano = "sm"): string {
  return `${formaChip(tamano)} ${TONO[tono]}`;
}

export function Chip({
  tono = "neutro",
  tamano = "sm",
  color,
  className = "",
  children,
}: {
  tono?: ChipTono;
  /**
   * `sm` es el dato al vuelo dentro de un renglón. `md` es el chip de un
   * formulario —una etiqueta, una subtarea— que trae su botón de quitar dentro
   * y necesita sitio para el dedo.
   */
  tamano?: ChipTamano;
  /** Color hexadecimal propio; gana sobre `tono`. */
  color?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      // Con color propio no se pone tono de la paleta: lo pinta el `style`.
      className={`${color ? formaChip(tamano) : clasesChip(tono, tamano)} ${className}`.trim()}
      style={color ? estiloChipColor(color) : undefined}
    >
      {children}
    </span>
  );
}

/** El número del badge. Cuadrado mínimo para que un 1 y un 99 midan igual. */
export function Contador({
  activo = false,
  className = "",
  children,
}: {
  activo?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-micro font-semibold ${
        activo ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"
      } ${className}`.trim()}
    >
      {children}
    </span>
  );
}
