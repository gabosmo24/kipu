"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";
import type { EstadoForm } from "@/lib/validacion";

export type SaldosState = EstadoForm & { updated: number; skipped: number };

// Captura masiva de saldos. Campos: as_of + balance_<accountId> (pesos).
// Capturar un saldo = fijar la APERTURA (ancla) a esa fecha; para débito el
// saldo mostrado se deriva de apertura + movimientos posteriores.
//
// Se guarda además la HORA en que se fijó (`opening_set_at`), porque del día
// del ancla cuenta lo que se registre después de ese momento: si no, capturar
// el saldo en la mañana dejaba fuera todo lo que compraras el resto del día.
export async function updateBalancesAction(
  _prev: SaldosState,
  fd: FormData
): Promise<SaldosState> {
  const asOf = (fd.get("as_of") as string | null)?.trim() || todayMx();

  // Vacío es "no lo toqué" y es legítimo. Lo que no puede pasar en silencio
  // es un número ilegible: antes hacía `continue` y ese renglón simplemente no
  // se guardaba, con la pantalla diciendo "listo".
  const campos: Record<string, string> = {};
  const updates: Array<{ id: string; centavos: number }> = [];
  for (const [key, val] of fd.entries()) {
    if (!key.startsWith("balance_")) continue;
    const id = key.slice("balance_".length);
    const raw = String(val ?? "").replace(/[^0-9.\-]/g, "").trim();
    if (raw === "" || raw === "-") continue;
    const pesos = Number(raw);
    if (!Number.isFinite(pesos)) {
      campos[key] = "Escribe una cantidad";
      continue;
    }
    updates.push({ id, centavos: Math.round(pesos * 100) });
  }
  const hayCampos = Object.keys(campos).length > 0;
  if (updates.length === 0)
    return { ok: !hayCampos, updated: 0, skipped: 0, errors: [], ...(hayCampos ? { campos } : {}) };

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
        // `opening_set_at = now()` y no una hora de JS: se compara contra el
        // `created_at` de los movimientos, que lo pone Postgres. Los relojes de
        // la app (WSL) y de la base (Windows) no son el mismo, y unos segundos
        // de diferencia deciden si lo que capturas hoy cuenta o no.
        `UPDATE financial_accounts
           SET balance_centavos = $1, balance_as_of = $2,
               opening_balance_centavos = $3, opening_date = $4,
               opening_set_at = now()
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
  return {
    ok: errors.length === 0 && !hayCampos,
    updated,
    skipped,
    errors,
    ...(hayCampos ? { campos } : {}),
  };
}
