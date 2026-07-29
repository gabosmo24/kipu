"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

export type IngresoState = { ok: boolean; errors: string[] };

const INCOME_TYPES = ["fixed", "variable", "reimbursement", "compensatory", "eventual"];

// CRUD de fuentes de ingreso (income_streams). En hermes solo había lectura;
// aquí agregamos alta/edición/archivo para poder gestionarlas desde la UI.
export async function saveIncomeAction(
  _prev: IngresoState,
  fd: FormData
): Promise<IngresoState> {
  const editId = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  const incomeType = INCOME_TYPES.includes(String(fd.get("income_type")))
    ? String(fd.get("income_type"))
    : "fixed";
  const monthlyRaw = String(fd.get("amount_monthly") ?? "").replace(/[^0-9.]/g, "").trim();
  const monthlyCentavos = monthlyRaw ? Math.round(Number(monthlyRaw) * 100) : null;
  const source = String(fd.get("source") ?? "").trim() || null;

  const errors: string[] = [];
  if (!name) errors.push("Nombre requerido");
  if (errors.length) return { ok: false, errors };

  try {
    if (editId) {
      await query(
        `UPDATE income_streams
           SET name=$1, income_type=$2, amount_monthly_centavos=$3, source=$4
         WHERE id=$5`,
        [name, incomeType, monthlyCentavos, source, editId]
      );
    } else {
      await query(
        `INSERT INTO income_streams (name, income_type, amount_monthly_centavos, source)
         VALUES ($1,$2,$3,$4)`,
        [name, incomeType, monthlyCentavos, source]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas/ingresos");
  return { ok: true, errors: [] };
}

export async function archiveIncomeAction(id: string) {
  await query(`UPDATE income_streams SET archived_at = now() WHERE id = $1`, [id]);
  revalidatePath("/finanzas/ingresos");
}

export async function restoreIncomeAction(id: string) {
  await query(`UPDATE income_streams SET archived_at = NULL, active = true WHERE id = $1`, [id]);
  revalidatePath("/finanzas/ingresos");
}

/** Borra la fuente de forma definitiva. */
export async function deleteIncomeAction(id: string) {
  await query(`DELETE FROM income_streams WHERE id = $1`, [id]);
  revalidatePath("/finanzas/ingresos");
}
