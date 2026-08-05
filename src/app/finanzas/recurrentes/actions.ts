"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { esquemaRecurrente } from "@/lib/finanzas/esquemas";
import { revisar, type EstadoForm } from "@/lib/validacion";

export type RecurringState = EstadoForm;

function parseDay(v: FormDataEntryValue | null): number | null {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

export async function saveRecurringAction(
  prev: RecurringState,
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

  const revision = revisar(
    esquemaRecurrente({ quincenal: cadence === "biweekly" }),
    { name, amount: centavos, day_of_month: d1, day_of_month_2: d2 },
    fd,
    prev
  );
  if (!revision.ok) return revision;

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
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/flujo");
  return { ok: true, errors: [] };
}

export async function deleteRecurringAction(id: string) {
  await query(`DELETE FROM recurring_items WHERE id = $1`, [id]);
  revalidatePath("/finanzas/recurrentes");
}
