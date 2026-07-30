// Núcleo del pago de un crédito. Lo usan tanto la ficha del crédito como la
// agenda de pagos, para que un pago se registre igual venga de donde venga.
//
// Cómo se mantiene correcto el saldo:
//   · `financial_accounts.balance_centavos` es el saldo vigente (lo que se
//     muestra en todo el módulo) y solo cambia dentro de estas funciones.
//   · Cada pago queda desglosado en `credit_payments` (interés / capital /
//     otros conceptos), así se puede auditar y revertir.
//   · Cada cotejo con el banco queda en `credit_snapshots` junto con lo que
//     Kipu traía, para ver la diferencia. El banco siempre gana.
//
// Kipu **no estima ni proyecta** nada del crédito: el saldo se mueve solo con
// lo que el usuario registra. La tasa y el CAT son informativos.
import type { TxQuery } from "@/lib/db";

/** 'YYYY-MM-DD' + n meses, recortando al último día del mes destino. */
function masMeses(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const destino = new Date(Date.UTC(y, m - 1 + n, 1));
  const ultimo = new Date(
    Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)
  ).getUTCDate();
  destino.setUTCDate(Math.min(d, ultimo));
  return destino.toISOString().slice(0, 10);
}

export type Desglose = {
  interes: number;
  capital: number;
  extras: number;
  /** El pago excede lo que faltaba: el sobrante no se aplica. */
  sobrante: number;
};

/** Concepto extra del pago, con el nombre que le puso el usuario. */
export type ConceptoPago = { label: string; centavos: number };

export type DatosPago = {
  accountId: string;
  saldoCentavos: number;
  montoCentavos: number;
  date: string;
  sourceAccountId?: string | null;
  eventId?: string | null;
  /** Cuenta como una mensualidad más (avanza el contador y el próximo pago). */
  avanzarMensualidad?: boolean;
  proximoPago?: string | null;
  nota?: string | null;
  /**
   * Desglose capturado del estado de cuenta. Si no viene, el pago entero se
   * aplica a capital (que es lo que pasa en un préstamo o en un pago a capital).
   */
  capturado?: {
    capital: number;
    interes: number;
    conceptos: ConceptoPago[];
  } | null;
  /** Monto de la próxima mensualidad, si el banco ya lo dice. */
  proximaMensualidadCentavos?: number | null;
};

/**
 * Registra el pago y mueve el saldo. Devuelve el desglose aplicado.
 * Debe correr dentro de una transacción (`withTx`).
 */
export async function aplicarPagoCredito(q: TxQuery, d: DatosPago): Promise<Desglose> {
  const conceptos = d.capturado?.conceptos ?? [];
  // Sin desglose, todo el pago baja capital: nada se supone.
  const capitalCrudo = d.capturado ? d.capturado.capital : d.montoCentavos;
  const desglose: Desglose = {
    interes: d.capturado?.interes ?? 0,
    capital: Math.min(capitalCrudo, d.saldoCentavos),
    extras: conceptos.reduce((s, c) => s + c.centavos, 0),
    sobrante: Math.max(0, capitalCrudo - d.saldoCentavos),
  };

  await q(
    `INSERT INTO credit_payments
       (account_id, paid_on, amount_centavos, interest_centavos, principal_centavos,
        extras_centavos, saldo_antes_centavos, rate_annual_used, source_account_id,
        event_id, nota, desglose)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
    [
      d.accountId,
      d.date,
      d.montoCentavos,
      desglose.interes,
      desglose.capital,
      desglose.extras,
      d.saldoCentavos,
      null, // rate_annual_used: Kipu no calcula intereses, se capturan
      d.sourceAccountId ?? null,
      d.eventId ?? null,
      d.nota ?? null,
      conceptos.length > 0 ? JSON.stringify(conceptos) : null,
    ]
  );

  const nuevoSaldo = Math.max(0, d.saldoCentavos - desglose.capital);
  const avanzar = d.avanzarMensualidad !== false;
  const siguiente = avanzar
    ? masMeses(d.proximoPago && d.proximoPago >= d.date ? d.proximoPago : d.date, 1)
    : d.proximoPago ?? null;

  // La próxima mensualidad: la que dijo el usuario o, si no la puso, el mismo
  // monto de este pago (es el mejor dato que hay, y se puede editar después).
  const proxima = d.proximaMensualidadCentavos ?? (avanzar ? d.montoCentavos : null);

  await q(
    `UPDATE financial_accounts
        SET balance_centavos = $1,
            balance_as_of = $2,
            installments_paid = CASE WHEN $3 THEN COALESCE(installments_paid, 0) + 1
                                     ELSE installments_paid END,
            next_due_date = $4,
            next_due_amount_centavos = COALESCE($6, next_due_amount_centavos)
      WHERE id = $5`,
    [nuevoSaldo, d.date, avanzar, siguiente, d.accountId, proxima]
  );

  return desglose;
}

/** Deshace un pago: regresa el capital al saldo y destraba el contador. */
export async function revertirPagoCredito(q: TxQuery, pagoId: string): Promise<boolean> {
  const filas = await q<{
    account_id: string;
    principal_centavos: string;
    event_id: string | null;
    solo_capital: boolean;
  }>(
    `SELECT account_id, principal_centavos, event_id,
            (interest_centavos = 0 AND extras_centavos = 0) AS solo_capital
       FROM credit_payments WHERE id = $1`,
    [pagoId]
  );
  const p = filas[0];
  if (!p) return false;

  await q(`DELETE FROM credit_payments WHERE id = $1`, [pagoId]);
  if (p.event_id) await q(`DELETE FROM financial_events WHERE id = $1`, [p.event_id]);
  await q(
    `UPDATE financial_accounts
        SET balance_centavos = GREATEST(0, balance_centavos + $1),
            installments_paid = CASE WHEN $2 THEN installments_paid
                                     ELSE GREATEST(0, COALESCE(installments_paid, 0) - 1) END
      WHERE id = $3`,
    [Number(p.principal_centavos), p.solo_capital, p.account_id]
  );
  return true;
}
