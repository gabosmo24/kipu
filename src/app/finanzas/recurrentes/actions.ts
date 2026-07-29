"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

export type RecurringState = { ok: boolean; errors: string[] };

function parseDay(v: FormDataEntryValue | null): number | null {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

export async function saveRecurringAction(
  _prev: RecurringState,
  fd: FormData
): Promise<RecurringState> {
  const editId = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  const category = String(fd.get("category") ?? "otros").trim() || "otros";
  const flow = String(fd.get("flow") ?? "outflow") === "inflow" ? "inflow" : "outflow";
  const cadence =
    String(fd.get("cadence") ?? "monthly") === "biweekly" ? "biweekly" : "monthly";
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const d1 = parseDay(fd.get("day_of_month"));
  const d2 = cadence === "biweekly" ? parseDay(fd.get("day_of_month_2")) : null;
  const active = String(fd.get("active") ?? "1") !== "0";
  const accountId = String(fd.get("account_id") ?? "").trim() || null;
  const notes = String(fd.get("notes") ?? "").trim() || null;

  const errors: string[] = [];
  if (!name) errors.push("Nombre requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (!d1) errors.push("Día del mes requerido (1–31)");
  if (cadence === "biweekly" && !d2) errors.push("Segundo día requerido para quincenal");
  if (errors.length) return { ok: false, errors };

  try {
    if (editId) {
      await query(
        `UPDATE recurring_items
           SET name=$1, category=$2, flow=$3, amount_centavos=$4, cadence=$5,
               day_of_month=$6, day_of_month_2=$7, active=$8, notes=$9, account_id=$10
         WHERE id=$11`,
        [name, category, flow, centavos, cadence, d1, d2, active, notes, accountId, editId]
      );
    } else {
      await query(
        `INSERT INTO recurring_items
           (name, category, flow, amount_centavos, cadence, day_of_month, day_of_month_2, active, notes, account_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [name, category, flow, centavos, cadence, d1, d2, active, notes, accountId]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas/recurrentes");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/movimientos");
  revalidatePath("/finanzas/flujo");
  return { ok: true, errors: [] };
}

export async function deleteRecurringAction(id: string) {
  await query(`DELETE FROM recurring_items WHERE id = $1`, [id]);
  revalidatePath("/finanzas/recurrentes");
}
