"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx, guessCategory } from "@/lib/finanzas/dominio";

export type CardTxnState = { ok: boolean; errors: string[] };

// Upsert de transacción de tarjeta (cargo/pago). Autocategoriza cargos por comercio.
export async function saveCardTxnAction(
  _prev: CardTxnState,
  fd: FormData
): Promise<CardTxnState> {
  const editId = String(fd.get("id") ?? "").trim();
  const accountId = String(fd.get("account_id") ?? "").trim();
  const date = String(fd.get("txn_date") ?? "").trim() || todayMx();
  const kind = String(fd.get("kind") ?? "charge") === "payment" ? "payment" : "charge";
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const merchant = String(fd.get("merchant") ?? "").trim() || null;
  let category = String(fd.get("category") ?? "").trim() || null;
  if (kind === "charge" && (!category || category === "otros") && merchant) {
    category = guessCategory(merchant, "outflow");
  }

  const errors: string[] = [];
  if (!accountId) errors.push("Cuenta requerida");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("Fecha inválida");
  if (errors.length) return { ok: false, errors };

  try {
    if (editId) {
      await query(
        `UPDATE card_transactions SET txn_date=$1, kind=$2, amount_centavos=$3,
           category=$4, merchant=$5 WHERE id=$6`,
        [date, kind, centavos, category, merchant, editId]
      );
    } else {
      await query(
        `INSERT INTO card_transactions (account_id, txn_date, kind, amount_centavos, category, merchant)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [accountId, date, kind, centavos, category, merchant]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  revalidatePath("/finanzas");
  revalidatePath(`/finanzas/cuenta/${accountId}`);
  return { ok: true, errors: [] };
}

export async function deleteCardTxnAction(id: string, accountId: string) {
  await query(`DELETE FROM card_transactions WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath(`/finanzas/cuenta/${accountId}`);
}

export type MsiState = { ok: boolean; errors: string[] };

// Captura una compra a meses (MSI): registra solo el plan; la deuda y cuotas se
// derivan de installment_plans en flujo/agenda (meter el cargo doble-contaría).
export async function saveMsiPlanAction(
  _prev: MsiState,
  fd: FormData
): Promise<MsiState> {
  const accountId = String(fd.get("account_id") ?? "").trim();
  const planName = String(fd.get("plan_name") ?? "").trim();
  const merchant = String(fd.get("merchant") ?? "").trim() || planName || null;
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const plazo = Math.trunc(Number(String(fd.get("installments_total") ?? "").trim()) || 0);

  const errors: string[] = [];
  if (!accountId) errors.push("Tarjeta requerida");
  if (!planName) errors.push("Concepto requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (plazo <= 0) errors.push("Plazo inválido");
  if (errors.length) return { ok: false, errors };

  const monthly = Math.round(centavos / plazo);
  try {
    const snap = await query<{ name: string }>(
      `SELECT name FROM financial_accounts WHERE id = $1`,
      [accountId]
    );
    await query(
      `INSERT INTO installment_plans
         (account_id, account_name_snapshot, plan_name, merchant,
          total_balance_centavos, installments_total, installments_paid,
          monthly_amount_centavos, coverage, zero_interest, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,0,$7,'self',true,'{"source":"captura"}'::jsonb)`,
      [accountId, snap[0]?.name ?? null, planName, merchant, centavos, plazo, monthly]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  revalidatePath("/finanzas");
  revalidatePath(`/finanzas/cuenta/${accountId}`);
  return { ok: true, errors: [] };
}
