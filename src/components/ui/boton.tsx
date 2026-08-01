/**
 * El botón del sistema.
 *
 * La matriz de variantes ya existía, pero encerrada dentro de `BotonModal`, así
 * que fuera de ahí se rehacía a mano: 6 formas distintas del primario (unas con
 * `transition-colors` de más, otras con `disabled:opacity-50` y otras con 60),
 * 12 del de contorno y 5 del de solo ícono. Aquí vive una sola vez y
 * `BotonModal` la usa también.
 *
 * Nada de `transition-colors` ni de `active:scale`: `globals.css` ya se los da
 * a todos los botones, y repetirlos solo servía para que unos se hundieran más
 * que otros.
 */

export type BotonVariante = "primario" | "contorno" | "texto";
export type BotonTono = "accent" | "success" | "danger";
export type BotonTamano = "md" | "sm";

const PRIMARIO: Record<BotonTono, string> = {
  accent: "bg-accent text-accent-fg hover:bg-accent-hover",
  success: "bg-success text-white hover:opacity-90",
  danger: "bg-danger text-white hover:opacity-90",
};

const CONTORNO: Record<BotonTono, string> = {
  accent: "border border-line text-muted hover:border-accent hover:text-text",
  success: "border border-success/40 text-success hover:bg-success/10",
  // Neutro en reposo y rojo al tocarlo, no rojo desde el principio: cerrar
  // sesión, desactivar avisos y borrar un proyecto son acciones secundarias que
  // no deben gritar desde que entras a la pantalla. Es el mismo criterio que ya
  // seguía `TEXTO.danger`. (La versión roja en reposo no la usaba nadie.)
  danger: "border border-line text-muted hover:border-danger hover:text-danger",
};

const TEXTO: Record<BotonTono, string> = {
  accent: "text-muted hover:bg-surface-2 hover:text-text",
  success: "text-success hover:bg-success/10",
  danger: "text-muted hover:bg-danger/10 hover:text-danger",
};

const TAMANO: Record<BotonTamano, string> = {
  md: "px-3.5 py-2 text-sm",
  sm: "px-2.5 py-1 text-xs",
};

export function clasesBoton(
  variante: BotonVariante = "primario",
  tono: BotonTono = "accent",
  tamano: BotonTamano = "md"
): string {
  const paleta = variante === "primario" ? PRIMARIO : variante === "contorno" ? CONTORNO : TEXTO;
  return `inline-flex items-center justify-center gap-1.5 rounded-app font-medium disabled:opacity-50 ${TAMANO[tamano]} ${paleta[tono]}`;
}

export default function Boton({
  variante = "primario",
  tono = "accent",
  tamano = "md",
  className = "",
  type = "button",
  children,
  ...resto
}: {
  variante?: BotonVariante;
  tono?: BotonTono;
  tamano?: BotonTamano;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={`${clasesBoton(variante, tono, tamano)} ${className}`} {...resto}>
      {children}
    </button>
  );
}
