import { fondoTarjeta, resolverEstilo } from "@/lib/finanzas/tarjeta-estilos";

/**
 * La caja con pinta de plástico: degradado, brillo diagonal, sombra y el
 * levantón al pasar el cursor.
 *
 * Vive aparte porque la usan dos pantallas (Cuentas y Tarjetas) y tener el
 * degradado definido en dos lugares es la forma segura de que se despeguen.
 * Es Server Component: solo pinta, no tiene estado.
 */
export default function TarjetaPlastico({
  kind,
  colorA,
  colorB,
  className = "",
  children,
}: {
  kind: string;
  colorA: string | null;
  colorB: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  const estilo = resolverEstilo(kind, colorA, colorB);
  return (
    <div
      className={`tarjeta-plastico group relative overflow-hidden rounded-xl p-4 ring-1 ring-black/5 ${className}`}
      style={{ background: fondoTarjeta(estilo) }}
    >
      {/* Dos reflejos en una sola capa: el lavado suave que recorre el cristal
          y, encima, la línea fina que lo cruza —el corte de luz que hace que se
          lea metálico y no solo brillante—. La línea es angosta a propósito:
          es el contraste entre el filo claro y el punto oscuro que lo sigue lo
          que se ve como metal, no la cantidad de blanco. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: [
            "linear-gradient(115deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.55) 37%, rgba(255,255,255,.62) 39%, rgba(255,255,255,0) 46%, rgba(15,23,42,.05) 52%, rgba(255,255,255,0) 62%)",
            "linear-gradient(115deg, rgba(255,255,255,.30) 0%, rgba(255,255,255,.08) 28%, rgba(255,255,255,0) 48%, rgba(255,255,255,0) 62%, rgba(255,255,255,.16) 100%)",
          ].join(","),
        }}
      />
      {children}
    </div>
  );
}
