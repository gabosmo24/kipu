import { mxn } from "@/lib/finanzas/dominio";

/**
 * La capacidad de ahorro, con el faltante al lado cuando lo hay.
 *
 * La cifra nunca baja de cero —ahorrar de menos no existe—, pero cuando la
 * resta salió en rojo hace falta decir de cuánto: sin eso, un mes en el que te
 * pasaste por cinco mil se ve idéntico a uno que cuadró justo.
 *
 * Va **antes** del número y entre paréntesis, que es como se marca un negativo
 * en cualquier estado de cuenta —por eso no lleva además el signo menos, sería
 * decirlo dos veces—. Y en gris: es el contexto, no el titular. El titular es
 * el cero.
 *
 * Vive aquí y no repetido en el dashboard, Cuentas y Presupuesto, que son los
 * tres sitios donde se muestra.
 */
export default function CifraAhorro({
  capacidad,
  deficit,
}: {
  capacidad: number;
  deficit: number;
}) {
  return (
    <>
      {deficit > 0 && <span className="text-muted">({mxn(deficit)}) </span>}
      {mxn(capacidad)}
    </>
  );
}
