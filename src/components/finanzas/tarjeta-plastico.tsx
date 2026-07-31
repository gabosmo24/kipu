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
      {/* La banda diagonal es el reflejo que corre a lo largo del cristal; se
          aviva un poco en hover. Va suave a propósito: el brillo especular y
          los filos los pone `.tarjeta-plastico` en CSS, y si esta banda pesa
          demasiado los tonos del degradado se lavan. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "linear-gradient(115deg, rgba(255,255,255,.34) 0%, rgba(255,255,255,.10) 30%, rgba(255,255,255,0) 46%, rgba(255,255,255,0) 60%, rgba(255,255,255,.18) 100%)",
        }}
      />
      {children}
    </div>
  );
}
