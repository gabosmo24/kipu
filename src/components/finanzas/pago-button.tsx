"use client";

import { useDesplegable, Flecha } from "@/components/ui/desplegable";
import PagoFormInline, { type Source } from "./pago-form-inline";

/**
 * "Pagar" suelto, para las fichas donde no hay una fila que tocar (el detalle
 * de una cuenta). En la agenda de pagos manda la fila entera: ahí se usa
 * `FilaPago`, que comparte este mismo formulario.
 */
export default function PagoButton({
  targetId,
  defaultAmount,
  sources,
  msi,
}: {
  targetId: string;
  defaultAmount: number;
  sources: Source[];
  msi?: { planes: number; mensual: number };
}) {
  const d = useDesplegable();

  return (
    <>
      <button
        {...d.propsBoton}
        className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
      >
        Pagar <Flecha abierto={d.abierto} size={11} />
      </button>
      {/* `order-last`: la ficha pone este botón en una fila con otros y el panel
          ocupa el ancho completo, así que sin esto los que van después
          —"Alertas"— quedaban debajo del formulario, separados de su grupo. */}
      {d.abierto && (
        <div {...d.propsPanel} className="order-last w-full">
          <PagoFormInline
            targetId={targetId}
            defaultAmount={defaultAmount}
            sources={sources}
            msi={msi}
            onCerrar={d.cerrar}
          />
        </div>
      )}
    </>
  );
}
