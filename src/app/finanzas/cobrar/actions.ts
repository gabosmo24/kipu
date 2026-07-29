"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { aplicarCobro, registrarDeudor } from "@/lib/finanzas/cobros";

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
  // Forma de cobro: una sola exhibición (null) o a N meses.
  const plan = String(fd.get("plan") ?? "single");
  const mesesRaw = Number(String(fd.get("installments_total") ?? ""));
  const meses =
    plan === "msi" && Number.isFinite(mesesRaw) && mesesRaw > 1
      ? Math.min(Math.trunc(mesesRaw), 60)
      : null;

  const errors: string[] = [];
  if (!debtor) errors.push("Deudor requerido");
  if (!concept) errors.push("Concepto requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (plan === "msi" && !meses) errors.push("Los meses deben ser 2 o más");
  if (errors.length) return { ok: false, errors };

  const collectedAt = status === "collected" ? new Date().toISOString() : null;
  try {
    if (editId) {
      await query(
        `UPDATE receivables SET debtor_name=$1, concept=$2, amount_centavos=$3,
           receivable_type=$4, status=$5, due_date=$6, collected_at=$7, notes=$8,
           installments_total=$9 WHERE id=$10`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes, meses, editId]
      );
    } else {
      await query(
        `INSERT INTO receivables (debtor_name, concept, amount_centavos, receivable_type,
           status, due_date, collected_at, notes, installments_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes, meses]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  await registrarDeudor(debtor);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/flujo");
  return { ok: true, errors: [] };
}

/** Archiva un por-cobrar liquidado: sale de la vista sin borrar su historial. */
export async function archiveReceivableAction(id: string) {
  await query(`UPDATE receivables SET archived_at = now() WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
}

export async function restoreReceivableAction(id: string) {
  await query(`UPDATE receivables SET archived_at = NULL WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
}

export async function deleteReceivableAction(id: string) {
  await query(`DELETE FROM receivables WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/flujo");
}

// Cobra un por-cobrar hacia una cuenta de débito. Las reglas viven en
// `aplicarCobro` para que el registro desde Ingresos se comporte igual.
export async function collectAction(_prev: ReceivableState, fd: FormData): Promise<ReceivableState> {
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const res = await aplicarCobro({
    receivableId: String(fd.get("receivable_id") ?? "").trim(),
    accountId: String(fd.get("account_id") ?? "").trim(),
    centavos: Math.round((Number(amountRaw) || 0) * 100),
    date: String(fd.get("date") ?? "").trim(),
  });
  if (!res.ok) return res;

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/movimientos");
  return { ok: true, errors: [] };
}
