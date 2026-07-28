"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";

export type SaldosState = {
  ok: boolean;
  updated: number;
  skipped: number;
  errors: string[];
};

// Captura masiva de saldos. Campos: as_of + balance_<accountId> (pesos).
// Capturar un saldo = fijar la APERTURA (ancla) a esa fecha; para débito el
// saldo mostrado se deriva de apertura + movimientos posteriores.
export async function updateBalancesAction(
  _prev: SaldosState,
  fd: FormData
): Promise<SaldosState> {
  const asOf = (fd.get("as_of") as string | null)?.trim() || todayMx();

  const updates: Array<{ id: string; centavos: number }> = [];
  for (const [key, val] of fd.entries()) {
    if (!key.startsWith("balance_")) continue;
    const id = key.slice("balance_".length);
    const raw = String(val ?? "").replace(/[^0-9.\-]/g, "").trim();
    if (raw === "" || raw === "-") continue;
    const pesos = Number(raw);
    if (!Number.isFinite(pesos)) continue;
    updates.push({ id, centavos: Math.round(pesos * 100) });
  }
  if (updates.length === 0) return { ok: true, updated: 0, skipped: 0, errors: [] };

  const ids = updates.map((u) => u.id);
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
  const current = await query<{ id: string; balance_centavos: number }>(
    `SELECT id, balance_centavos FROM financial_accounts WHERE id IN (${placeholders})`,
    ids
  );
  const currentMap = new Map(current.map((r) => [r.id, r.balance_centavos]));

  const errors: string[] = [];
  let updated = 0;
  let skipped = 0;
  for (const u of updates) {
    if (currentMap.get(u.id) === u.centavos) {
      skipped++;
      continue;
    }
    try {
      await query(
        `UPDATE financial_accounts
           SET balance_centavos = $1, balance_as_of = $2,
               opening_balance_centavos = $3, opening_date = $4
         WHERE id = $5`,
        [u.centavos, asOf, u.centavos, asOf, u.id]
      );
      updated++;
    } catch (e) {
      errors.push(`${u.id}: ${e instanceof Error ? e.message : "err"}`);
    }
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/saldos");
  return { ok: errors.length === 0, updated, skipped, errors };
}
