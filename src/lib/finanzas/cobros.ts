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
