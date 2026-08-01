/**
 * Las tres cajas que se repetían por toda la app: el panel, el estado vacío y
 * el mensaje de error.
 *
 * El panel aparecía 132 veces en 13 combinaciones distintas de radio, padding y
 * animación de entrada. El estado vacío, 31 veces con tres alturas (`py-12`,
 * `py-10`, `py-8`), a veces dos distintas dentro de la misma pantalla. El error,
 * 27 veces con cinco marcados: en `auth` salía en caja roja y en finanzas como
 * texto suelto.
 */

/** `none` es para las tarjetas que traen su propio encabezado a sangre. */
const PADDING = { none: "", sm: "p-3", md: "p-4", lg: "p-5" } as const;

export type TarjetaPadding = keyof typeof PADDING;

export type TarjetaOpts = {
  padding?: TarjetaPadding;
  /** Resalta el borde al pasar el cursor: solo si la tarjeta entera es un enlace. */
  hover?: boolean;
  /** Entrada suave. Se usa en las tarjetas que ya están al cargar la pantalla. */
  anim?: boolean;
  /**
   * Fondo hundido, un escalón por detrás de la superficie. Es para lo que
   * *contiene* tarjetas —una columna del kanban, el apartado de divisas— y no
   * debe competir con ellas.
   */
  hundida?: boolean;
  /** En rojo: el panel *es* la advertencia, no solo la contiene. */
  tono?: "linea" | "peligro";
};

/**
 * Las clases sueltas, para cuando la tarjeta no es un contenedor: un `Link` que
 * envuelve toda la ficha o un `form`. Así esos casos no vuelven a escribir el
 * borde y el radio a mano, que es justo como se desperdigaron las 13 variantes.
 */
export function clasesTarjeta({
  padding = "md",
  hover = false,
  anim = false,
  hundida = false,
  tono = "linea",
}: TarjetaOpts = {}): string {
  return [
    "rounded-panel border",
    tono === "peligro"
      ? "border-danger bg-danger/5"
      : `border-line ${hundida ? "bg-surface-2/40" : "bg-surface"}`,
    PADDING[padding],
    hover ? "transition-colors hover:border-accent" : "",
    anim ? "anim-in" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function Tarjeta({
  as: Tag = "div",
  padding,
  hover,
  anim,
  hundida,
  tono,
  className = "",
  children,
  ...resto
}: TarjetaOpts & {
  /** El elemento que se pinta. `section`/`li`/`article` cuando el marcado lo pide. */
  as?: "div" | "section" | "article" | "li";
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`${clasesTarjeta({ padding, hover, anim, hundida, tono })} ${className}`.trim()} {...resto}>
      {children}
    </Tag>
  );
}

/**
 * "Aquí no hay nada, y esto es lo que puedes hacer". El texto debe nombrar la
 * acción tal como se llama el botón que la dispara: si el botón dice "Nueva
 * tarjeta", el vacío dice “Nueva tarjeta”, no "agregar una".
 */
export function EstadoVacio({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`rounded-panel border border-dashed border-line px-4 py-10 text-center text-sm text-muted ${className}`}
    >
      {children}
    </p>
  );
}

/**
 * Errores de un formulario. `role="alert"` para que se lean solos: sin él, quien
 * usa lector de pantalla no se entera de por qué no se guardó.
 */
export function MensajeError({
  errores,
  className = "",
}: {
  errores?: string[] | string | null;
  className?: string;
}) {
  const lista = !errores ? [] : Array.isArray(errores) ? errores : [errores];
  if (lista.length === 0) return null;
  return (
    <p
      role="alert"
      className={`mt-3 rounded-app bg-danger/10 px-3 py-2 text-xs leading-snug text-danger ${className}`}
    >
      {lista.join(" · ")}
    </p>
  );
}
