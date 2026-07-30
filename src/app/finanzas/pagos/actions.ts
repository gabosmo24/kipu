"use server";

import { revalidatePath } from "next/cache";
import { withTx } from "@/lib/db";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import { aplicarPagoCredito } from "@/lib/finanzas/creditos";
import { todayMx, mxn, esLiquida, esDeuda, esPrestamo } from "@/lib/finanzas/dominio";

export type PayState = { ok: boolean; errors: string[] };

// Paga una tarjeta/crédito desde una cuenta de débito. Registra la salida en
// origen y (si es tarjeta) el pago en el ledger de la tarjeta, en una sola
// transacción atómica. Mueve los saldos derivados de ambas cuentas.
export async function payAction(
  _prev: PayState,
  fd: FormData
): Promise<PayState> {
  const targetId = String(fd.get("target_id") ?? "").trim();
  const sourceId = String(fd.get("source_id") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const dateRaw = String(fd.get("date") ?? "").trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : todayMx();

  if (!targetId || !sourceId)
    return { ok: false, errors: ["Cuenta origen y destino requeridas"] };
  if (centavos <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };

  const accounts = await getFinancialAccounts();
  const source = accounts.find((a) => a.id === sourceId);
  const target = accounts.find((a) => a.id === targetId);
  if (!source || !esLiquida(source.kind))
    return { ok: false, errors: ["La cuenta origen debe ser de débito"] };
  if (!target || !esDeuda(target.kind))
    return { ok: false, errors: ["El destino debe ser tarjeta o crédito"] };

  const disponible = Math.round(Number(source.balance) * 100);
  if (centavos > disponible) {
    return {
      ok: false,
      errors: [`Saldo insuficiente en ${source.name}: disponible ${mxn(disponible / 100)}`],
    };
  }

  const pairId = crypto.randomUUID();
  const meta = JSON.stringify({
    source: "pago-app",
    pair: pairId,
    target_account_id: targetId,
  });
  const isCard = target.kind === "credit_card";
  // Los MSI ya vienen dentro de lo que debes a la tarjeta: sus mensualidades
  // avanzan solas cuando el pago cubre el total requerido del mes.
  const requerido = Math.round(
    Number(target.next_due_amount ?? target.balance ?? 0) * 100
  );
  const avanzarMsi = isCard && requerido > 0 && centavos >= requerido;
  const category = isCard ? "traspaso" : "creditos";

  try {
    await withTx(async (q) => {
      const ev = await q<{ id: string }>(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, category, metadata)
         VALUES ($1,'outflow',$2,$3,$4,false,'confirmed',$5,$6::jsonb)
         RETURNING id`,
        [date, `Pago ${target.name}`, centavos, sourceId, category, meta]
      );

      if (isCard) {
        await q(
          `INSERT INTO card_transactions
             (account_id, txn_date, kind, amount_centavos, category, merchant, metadata)
           VALUES ($1,$2,'payment',$3,'creditos',$4,$5::jsonb)`,
          [targetId, date, centavos, `Pago desde ${source.name}`, meta]
        );
        if (avanzarMsi) {
          await q(
            `UPDATE installment_plans
               SET installments_paid = installments_paid + 1
             WHERE account_id = $1 AND archived_at IS NULL
                   AND installments_paid < installments_total`,
            [targetId]
          );
        }
        // Descontar el pago requerido del banco: total ⇒ limpiar; parcial ⇒ restar.
        if (target.next_due_amount != null) {
          const dueCent = Math.round(Number(target.next_due_amount) * 100);
          const remaining = Math.max(0, dueCent - centavos);
          await q(
            `UPDATE financial_accounts
               SET next_due_amount_centavos = $1, next_due_date = $2
             WHERE id = $3`,
            [remaining > 0 ? remaining : null, remaining > 0 ? target.next_due_date : null, targetId]
          );
        }
      } else {
        // Crédito: el pago se reparte en interés, capital y seguros; solo el
        // capital baja la deuda. Préstamo: sin tasa, el abono baja completo.
        // Los dos quedan con su historial (mismo camino que la ficha).
        const prestamo = esPrestamo(target.kind);
        await aplicarPagoCredito(q, {
          accountId: targetId,
          saldoCentavos: Math.round(Number(target.balance) * 100),
          tasaAnual: prestamo ? null : target.interest_rate_tia,
          extrasCentavos: prestamo ? 0 : Math.round(Number(target.payment_extras ?? 0) * 100),
          montoCentavos: centavos,
          date,
          sourceAccountId: sourceId,
          eventId: ev[0].id,
          soloCapital: prestamo,
          avanzarMensualidad: !prestamo,
          proximoPago: target.next_due_date,
        });
      }
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/pagos");
  revalidatePath("/finanzas/msi");
  revalidatePath(`/finanzas/cuenta/${targetId}`);
  return { ok: true, errors: [] };
}
