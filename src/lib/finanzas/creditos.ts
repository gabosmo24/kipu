// Núcleo del pago de un crédito. Lo usan tanto la ficha del crédito como la
// agenda de pagos, para que un pago se registre igual venga de donde venga.
//
// Cómo se mantiene correcto el saldo:
//   · `financial_accounts.balance_centavos` es el saldo vigente (lo que se
//     muestra en todo el módulo) y solo cambia dentro de estas funciones.
//   · Cada pago queda desglosado en `credit_payments` (interés / capital /
//     otros conceptos), así se puede auditar y revertir.
//   · Cada cotejo con el banco queda en `credit_snapshots` junto con lo que
//     Kipu estimaba, para ver la deriva. El banco siempre gana.
import type { TxQuery } from "@/lib/db";
import { desglosarPago, masMeses, type Desglose } from "./amortizacion";

/** Concepto extra del pago, con el nombre que le puso el usuario. */
export type ConceptoPago = { label: string; centavos: number };

export type DatosPago = {
  accountId: string;
  saldoCentavos: number;
  tasaAnual: number | null;
  /** Parte de la mensualidad que no baja la deuda (seguros, comisión). */
  extrasCentavos: number;
  montoCentavos: number;
  date: string;
  sourceAccountId?: string | null;
  eventId?: string | null;
  /** Pago extra: no hay interés ni seguros, todo baja capital. */
  soloCapital?: boolean;
  /** Cuenta como una mensualidad más (avanza el contador y el próximo pago). */
  avanzarMensualidad?: boolean;
  proximoPago?: string | null;
  nota?: string | null;
  /**
   * Desglose capturado del estado de cuenta. Si viene, MANDA: el saldo se mueve
   * con el capital que dice el banco, sin estimar nada con la tasa.
   */
  capturado?: {
    capital: number;
    interes: number;
    conceptos: ConceptoPago[];
  } | null;
};

/**
 * Registra el pago y mueve el saldo. Devuelve el desglose aplicado.
 * Debe correr dentro de una transacción (`withTx`).
 */
export async function aplicarPagoCredito(q: TxQuery, d: DatosPago): Promise<Desglose> {
  const conceptos = d.capturado?.conceptos ?? [];
  const desglose = d.capturado
    ? {
        interes: d.capturado.interes,
        capital: Math.min(d.capturado.capital, d.saldoCentavos),
        extras: conceptos.reduce((s, c) => s + c.centavos, 0),
        insuficiente: false,
        sobrante: Math.max(0, d.capturado.capital - d.saldoCentavos),
      }
    : d.soloCapital
      ? {
          interes: 0,
          capital: Math.min(d.montoCentavos, d.saldoCentavos),
          extras: 0,
          insuficiente: false,
          sobrante: Math.max(0, d.montoCentavos - d.saldoCentavos),
        }
      : desglosarPago({
          saldoCentavos: d.saldoCentavos,
          montoCentavos: d.montoCentavos,
          tasaAnual: d.tasaAnual,
          extrasCentavos: d.extrasCentavos,
        });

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
      // Con desglose capturado la tasa no se usó para calcular nada.
      d.capturado || d.soloCapital ? null : d.tasaAnual,
      d.sourceAccountId ?? null,
      d.eventId ?? null,
      d.nota ?? null,
      conceptos.length > 0 ? JSON.stringify(conceptos) : null,
    ]
  );

  // Si el pago no alcanzó a cubrir el interés, el capital sale negativo y la
  // deuda sube: es lo que hace el banco.
  const nuevoSaldo = Math.max(0, d.saldoCentavos - desglose.capital);
  const avanzar = d.avanzarMensualidad !== false && !d.soloCapital;
  const siguiente = avanzar
    ? masMeses(d.proximoPago && d.proximoPago >= d.date ? d.proximoPago : d.date, 1)
    : d.proximoPago ?? null;

  // El pago capturado es el mejor dato para proyectar el siguiente: la
  // mensualidad y los seguros del crédito se calibran con lo que se pagó de
  // verdad (importa en créditos de pago creciente). El usuario los puede
  // cambiar a mano en "Datos del crédito".
  const calibrar = Boolean(d.capturado) && avanzar;

  await q(
    `UPDATE financial_accounts
        SET balance_centavos = $1,
            balance_as_of = $2,
            installments_paid = CASE WHEN $3 THEN COALESCE(installments_paid, 0) + 1
                                     ELSE installments_paid END,
            next_due_date = $4,
            installment_amount_centavos = CASE WHEN $6 THEN $7 ELSE installment_amount_centavos END,
            payment_extras_centavos = CASE WHEN $6 THEN $8 ELSE payment_extras_centavos END
      WHERE id = $5`,
    [
      nuevoSaldo,
      d.date,
      avanzar,
      siguiente,
      d.accountId,
      calibrar,
      d.montoCentavos,
      desglose.extras,
    ]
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
