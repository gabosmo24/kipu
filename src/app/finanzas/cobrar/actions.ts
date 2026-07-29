"use server";

import { revalidatePath } from "next/cache";
import { query, withTx } from "@/lib/db";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import { todayMx, mxn } from "@/lib/finanzas/dominio";

export type ReceivableState = { ok: boolean; errors: string[] };
const TYPES = new Set(["liquid", "mirror_debt", "compensation"]);
const STATUS = new Set(["open", "partial", "collected", "written_off"]);

export async function saveReceivableAction(
  _prev: ReceivableState,
  fd: FormData
): Promise<ReceivableState> {
  const editId = String(fd.get("id") ?? "").trim();
  const debtor = String(fd.get("debtor_name") ?? "").trim();
  const concept = String(fd.get("concept") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const typeRaw = String(fd.get("receivable_type") ?? "liquid");
  const type = TYPES.has(typeRaw) ? typeRaw : "liquid";
  const statusRaw = String(fd.get("status") ?? "open");
  const status = STATUS.has(statusRaw) ? statusRaw : "open";
  const due = String(fd.get("due_date") ?? "").trim() || null;
  const notes = String(fd.get("notes") ?? "").trim() || null;

  const errors: string[] = [];
  if (!debtor) errors.push("Deudor requerido");
  if (!concept) errors.push("Concepto requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (errors.length) return { ok: false, errors };

  const collectedAt = status === "collected" ? new Date().toISOString() : null;
  try {
    if (editId) {
      await query(
        `UPDATE receivables SET debtor_name=$1, concept=$2, amount_centavos=$3,
           receivable_type=$4, status=$5, due_date=$6, collected_at=$7, notes=$8 WHERE id=$9`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes, editId]
      );
    } else {
      await query(
        `INSERT INTO receivables (debtor_name, concept, amount_centavos, receivable_type, status, due_date, collected_at, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}

export async function deleteReceivableAction(id: string) {
  await query(`DELETE FROM receivables WHERE id = $1`, [id]);
  revalidatePath("/finanzas/cobrar");
}

// Cobra un por-cobrar hacia una cuenta de débito, en transacción atómica.
export async function collectAction(_prev: ReceivableState, fd: FormData): Promise<ReceivableState> {
  const receivableId = String(fd.get("receivable_id") ?? "").trim();
  const accountId = String(fd.get("account_id") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const dateRaw = String(fd.get("date") ?? "").trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : todayMx();

  if (!receivableId || !accountId)
    return { ok: false, errors: ["Por cobrar y cuenta destino requeridos"] };
  if (centavos <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };

  const accounts = await getFinancialAccounts();
  const account = accounts.find((a) => a.id === accountId);
  if (!account || account.kind !== "debit")
    return { ok: false, errors: ["La cuenta destino debe ser de débito"] };

  const recvRows = await query<{
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
  }>(
    `SELECT debtor_name, concept, amount_centavos, receivable_type, status
     FROM receivables WHERE id = $1 AND archived_at IS NULL`,
    [receivableId]
  );
  const recv = recvRows[0];
  if (!recv) return { ok: false, errors: ["Por cobrar no encontrado"] };
  if (recv.status === "collected" || recv.status === "written_off")
    return { ok: false, errors: ["Este por cobrar ya está cerrado"] };
  if (centavos > recv.amount_centavos)
    return { ok: false, errors: [`El cobro excede el restante (${mxn(recv.amount_centavos / 100)})`] };

  const full = centavos === recv.amount_centavos;
  const meta = JSON.stringify({ source: "cobro-app", receivable_id: receivableId });
  const category = recv.receivable_type === "mirror_debt" ? "reembolsos" : "ventas";

  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id, receivable_id, is_recurring, status, category, metadata)
         VALUES ($1,'inflow',$2,$3,$4,$5,false,'confirmed',$6,$7::jsonb)`,
        [date, `Cobro ${recv.debtor_name} · ${recv.concept}`, centavos, accountId, receivableId, category, meta]
      );
      if (full) {
        await q(`UPDATE receivables SET status='collected', collected_at=$1 WHERE id=$2`, [date, receivableId]);
      } else {
        await q(
          `UPDATE receivables SET status='partial', amount_centavos = amount_centavos - $1 WHERE id=$2`,
          [centavos, receivableId]
        );
      }
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}
