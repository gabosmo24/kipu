// Núcleo del cobro de un por-cobrar. Lo usan tanto la sección "Por cobrar"
// (botón Cobrar) como "Ingresos" (registrar un ingreso marcado como cobro),
// para que las reglas sean idénticas en ambos lados.

import { query, withTx, type TxQuery } from "@/lib/db";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn, todayMx, esCredito, esPrestamo } from "@/lib/finanzas/dominio";

export type CobroResult = { ok: boolean; errors: string[] };

/** Guarda (o refresca) al deudor en el catálogo que alimenta el autocompletado. */
export async function registrarDeudor(nombre: string, q?: TxQuery): Promise<void> {
  const n = nombre.trim();
  if (!n) return;
  const sql = `INSERT INTO deudores (nombre) VALUES ($1)
     ON CONFLICT (usuario_id, nombre)
     DO UPDATE SET usos = deudores.usos + 1, ultimo_uso = now()`;
  try {
    if (q) await q(sql, [n]);
    else await query(sql, [n]);
  } catch {
    // Sin la tabla (migración pendiente) el flujo principal no debe romperse.
  }
}

export async function aplicarCobro(input: {
  receivableId: string;
  accountId: string;
  centavos: number;
  date?: string;
  /** Nombre del movimiento; si no viene se arma "Cobro <deudor> · <concepto>". */
  concepto?: string;
}): Promise<CobroResult> {
  const { receivableId, accountId, centavos } = input;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date ?? "") ? input.date! : todayMx();

  if (!receivableId || !accountId)
    return { ok: false, errors: ["Por cobrar y cuenta destino requeridos"] };
  if (centavos <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };

  const accounts = await getFinancialAccounts();
  const account = accounts.find((a) => a.id === accountId);
  if (!account) return { ok: false, errors: ["Cuenta destino no encontrada"] };

  const recvRows = await query<{
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
    installments_total: number | null;
    installments_paid: number;
  }>(
    `SELECT debtor_name, concept, amount_centavos, receivable_type, status,
            installments_total, installments_paid
     FROM receivables WHERE id = $1 AND archived_at IS NULL`,
    [receivableId]
  );
  const recv = recvRows[0];
  if (!recv) return { ok: false, errors: ["Por cobrar no encontrado"] };
  if (recv.status === "collected" || recv.status === "written_off")
    return { ok: false, errors: ["Este por cobrar ya está cerrado"] };
  // Regla clave: nunca cobrar más de lo que resta.
  if (centavos > recv.amount_centavos)
    return {
      ok: false,
      errors: [`El cobro excede el restante (${mxn(recv.amount_centavos / 100)})`],
    };

  const full = centavos === recv.amount_centavos;
  const meta = JSON.stringify({ source: "cobro-app", receivable_id: receivableId });
  const category = recv.receivable_type === "mirror_debt" ? "reembolsos" : "ventas";
  const nombre = input.concepto?.trim() || `Cobro ${recv.debtor_name} · ${recv.concept}`;

  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id, receivable_id,
            is_recurring, status, category, metadata)
         VALUES ($1,'inflow',$2,$3,$4,$5,false,'confirmed',$6,$7::jsonb)`,
        [date, nombre, centavos, accountId, receivableId, category, meta]
      );

      // Si te pagan directo a una tarjeta o a un crédito, además de contarlo
      // como ingreso hay que bajar esa deuda.
      if (account.kind === "credit_card") {
        await q(
          `INSERT INTO card_transactions
             (account_id, txn_date, kind, amount_centavos, category, merchant, metadata)
           VALUES ($1,$2,'payment',$3,'creditos',$4,$5::jsonb)`,
          [accountId, date, centavos, nombre, meta]
        );
      } else if (esCredito(account.kind) || esPrestamo(account.kind)) {
        await q(
          `UPDATE financial_accounts
             SET balance_centavos = GREATEST(0, balance_centavos - $1), balance_as_of = $2
           WHERE id = $3`,
          [centavos, date, accountId]
        );
      }
      if (full) {
        await q(
          `UPDATE receivables
              SET status='collected', collected_at=$1,
                  installments_paid = COALESCE(installments_total, installments_paid)
            WHERE id=$2`,
          [date, receivableId]
        );
      } else {
        // Cobro a meses: además de abonar, la fecha esperada avanza un mes
        // para que el flujo proyecte la siguiente parcialidad.
        await q(
          `UPDATE receivables
              SET status='partial',
                  amount_centavos = amount_centavos - $1,
                  installments_paid = LEAST(installments_paid + 1, COALESCE(installments_total, installments_paid + 1)),
                  due_date = CASE
                    WHEN installments_total > 1 AND due_date IS NOT NULL
                      THEN due_date + INTERVAL '1 month'
                    ELSE due_date
                  END
            WHERE id=$2`,
          [centavos, receivableId]
        );
      }
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  return { ok: true, errors: [] };
}

/**
 * Deshace un cobro: devuelve al por-cobrar lo que ese ingreso le había bajado.
 *
 * Sin esto, borrar el ingreso dejaba la deuda encogida para siempre: el abono
 * desaparecía de los movimientos pero el por-cobrar seguía diciendo que faltaba
 * menos, y como el total original **no se guarda** —se reconstruye sumando lo
 * cobrado— tampoco quedaba rastro de que alguna vez fue más. La deuda se
 * achicaba sola y nada en la pantalla lo delataba.
 *
 * Corre **dentro de la misma transacción** que borra el evento: si se hicieran
 * por separado, un fallo en medio dejaría justo el descuadre que esto viene a
 * evitar.
 *
 * No recibe el monto por parámetro ni recalcula nada a ojo: lee el evento que
 * se va a borrar y cuenta los que quedan. `installments_paid` se reconstruye
 * como **cuántos cobros quedan vivos**, que es lo único que sigue siendo cierto
 * después de borrar uno —restar 1 fallaría con el cobro que liquida de golpe
 * las parcialidades que faltaban—.
 */
export async function revertirCobro(eventId: string, q: TxQuery): Promise<void> {
  const evento = (
    await q<{
      receivable_id: string | null;
      amount_centavos: number;
      event_date: string;
      account_id: string | null;
      kind: string | null;
    }>(
      `SELECT e.receivable_id, e.amount_centavos, e.event_date, e.account_id, a.kind
         FROM financial_events e
         LEFT JOIN financial_accounts a ON a.id = e.account_id
        WHERE e.id = $1 AND e.event_type = 'inflow'`,
      [eventId]
    )
  )[0];
  if (!evento?.receivable_id) return;
  const { receivable_id: recvId, amount_centavos: centavos } = evento;

  const recv = (
    await q<{ status: string; installments_total: number | null }>(
      `SELECT status, installments_total FROM receivables WHERE id = $1`,
      [recvId]
    )
  )[0];
  if (!recv) return;

  const quedan = Number(
    (
      await q<{ n: string }>(
        `SELECT count(*) AS n FROM financial_events
          WHERE receivable_id = $1 AND event_type = 'inflow' AND id <> $2`,
        [recvId, eventId]
      )
    )[0].n
  );

  // El cobro que liquida la deuda se comporta distinto: solo marca
  // `collected` y **no baja `amount_centavos`** —lo deja en lo que faltaba,
  // que es justo lo que se cobró—, ni adelanta la fecha. Así que al deshacerlo
  // no hay que devolver nada ni echar el mes atrás: basta con reabrirlo. Sin
  // esta distinción la deuda salía al doble.
  const eraElQueLiquido = recv.status === "collected";

  await q(
    `UPDATE receivables
        SET amount_centavos = CASE
              WHEN $3::boolean THEN amount_centavos ELSE amount_centavos + $1 END,
            status = CASE WHEN $2::int = 0 THEN 'open' ELSE 'partial' END,
            collected_at = NULL,
            installments_paid = LEAST($2::int, COALESCE(installments_total, $2::int)),
            due_date = CASE
              WHEN $3::boolean = false AND installments_total > 1 AND due_date IS NOT NULL
                THEN due_date - INTERVAL '1 month'
              ELSE due_date
            END
      WHERE id = $4`,
    [centavos, quedan, eraElQueLiquido, recvId]
  );

  // Los saldos de débito y efectivo se derivan de los movimientos, así que
  // borrar el evento ya los deja bien. Estos dos no: el cobro les dejó una
  // huella aparte que hay que levantar a mano.
  if (evento.kind === "credit_card") {
    // No hay columna que ligue el cargo con su evento, así que se busca por lo
    // que lo identifica —misma tarjeta, mismo día, mismo monto, mismo
    // por-cobrar— y se borra uno solo: dos cobros idénticos el mismo día son
    // dos cargos, y llevarse los dos descuadraría la tarjeta.
    await q(
      `DELETE FROM card_transactions WHERE id = (
         SELECT id FROM card_transactions
          WHERE account_id = $1 AND txn_date = $2 AND amount_centavos = $3
            AND kind = 'payment' AND metadata->>'receivable_id' = $4
          LIMIT 1)`,
      [evento.account_id, evento.event_date, centavos, recvId]
    );
  } else if (evento.kind && (esCredito(evento.kind) || esPrestamo(evento.kind))) {
    // Ojo: si al cobrar el saldo topó en 0 (`GREATEST`), aquí vuelve de más.
    // Es preferible a dejarlo de menos, y se corrige con “Cotejar con el banco”.
    await q(
      `UPDATE financial_accounts
          SET balance_centavos = balance_centavos + $1
        WHERE id = $2`,
      [centavos, evento.account_id]
    );
  }
}
