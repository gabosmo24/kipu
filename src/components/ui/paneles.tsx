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

const PADDING = { sm: "p-3", md: "p-4", lg: "p-5" } as const;

export function Tarjeta({
  padding = "md",
  hover = false,
  anim = false,
  className = "",
  children,
}: {
  padding?: keyof typeof PADDING;
  /** Resalta el borde al pasar el cursor: solo si la tarjeta entera es un enlace. */
  hover?: boolean;
  /** Entrada suave. Se usa en las tarjetas que ya están al cargar la pantalla. */
  anim?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-panel border border-line bg-surface ${PADDING[padding]} ${
        hover ? "transition-colors hover:border-accent" : ""
      } ${anim ? "anim-in" : ""} ${className}`}
    >
      {children}
    </div>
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
