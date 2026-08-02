import { fondoTarjeta, reflejoTarjeta, resolverEstilo } from "@/lib/finanzas/tarjeta-estilos";

/**
 * La caja con pinta de plástico: degradado, reflejo, sombra y el levantón al
 * pasar el cursor.
 *
 * Vive aparte porque la usan dos pantallas (Cuentas y Tarjetas) y tener el
 * degradado definido en dos lugares es la forma segura de que se despeguen.
 * Solo pinta: no tiene estado. Acepta los atributos sueltos de un `div`
 * porque quien la usa a veces necesita un manejador de clic encima.
 *
 * Con `metalico` se le suma el corte de luz que la cruza y el destello que la
 * recorre en hover; sin él queda el reflejo suave, que es como se ve un
 * plástico mate.
 */
export default function TarjetaPlastico({
  kind,
  colorA,
  colorB,
  metalico = true,
  className = "",
  children,
  ...resto
}: {
  kind: string;
  colorA: string | null;
  colorB: string | null;
  metalico?: boolean;
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  const estilo = resolverEstilo(kind, colorA, colorB);

  return (
    <div
      className={`tarjeta-plastico group relative overflow-hidden rounded-panel p-4 ring-1 ring-black/5 ${
        metalico ? "metal" : ""
      } ${className}`}
      style={{ background: fondoTarjeta(estilo) }}
      {...resto}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: reflejoTarjeta(metalico) }}
      />
      {children}
    </div>
  );
}
