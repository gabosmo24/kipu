"use server";

import { revalidatePath } from "next/cache";
import { query, withTx } from "@/lib/db";
import { todayMx, guessCategory } from "@/lib/finanzas/dominio";

const toCentavos = (pesos: string | null): number =>
  Math.round((Number(pesos) || 0) * 100);

const intOrNull = (v: string | null): number | null => {
  const n = Number(v);
  return v && Number.isFinite(n) ? Math.trunc(n) : null;
};

export async function createAccountAction(formData: FormData) {
  const entity = String(formData.get("entity") ?? "personal");
  const kind = String(formData.get("kind") ?? "debit");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  const institution = String(formData.get("institution") ?? "").trim() || null;
  const currency = String(formData.get("currency") ?? "MXN").trim().toUpperCase().slice(0, 3) || "MXN";
  const saldoCentavos = toCentavos(formData.get("saldo") as string | null);

  // Débito/inversión: el saldo capturado fija la apertura (el saldo se deriva
  // de ahí + movimientos). Tarjeta/crédito: el saldo es la deuda actual.
  const isAsset = kind === "debit" || kind === "investment";
  const openingBalance = saldoCentavos;
  const openingDate = todayMx();

  const creditLimit =
    kind === "credit_card"
      ? toCentavos(formData.get("credit_limit") as string | null) || null
      : null;
  const cutDay = kind === "credit_card" ? intOrNull(formData.get("cut_day") as string | null) : null;
  const dueDay =
    kind === "credit_card" || kind === "loan"
      ? intOrNull(formData.get("due_day") as string | null)
      : null;

  await query(
    `INSERT INTO financial_accounts
       (entity, kind, name, institution, currency, balance_centavos,
        opening_balance_centavos, opening_date, credit_limit_centavos,
        cut_day, due_day)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      entity,
      kind,
      name,
      institution,
      currency,
      saldoCentavos,
      openingBalance,
      isAsset ? openingDate : null,
      creditLimit,
      cutDay,
      dueDay,
    ]
  );
  revalidatePath("/finanzas");
}

// Archivar = ocultar de listados y cálculos, sin borrar. Se puede restaurar
// desde "Cuentas archivadas" al final de la página de Cuentas.
export async function archiveAccountAction(id: string) {
  await query(
    `UPDATE financial_accounts SET archived_at = now() WHERE id = $1`,
    [id]
  );
  revalidatePath("/finanzas");
}

export async function restoreAccountAction(id: string) {
  await query(`UPDATE financial_accounts SET archived_at = NULL WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
}

/** Borra la cuenta de forma definitiva (sus movimientos quedan sin cuenta). */
export async function deleteAccountAction(id: string) {
  await query(`DELETE FROM financial_accounts WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
}

/* ---- Movimientos (ingresos / egresos) ---- */

export type MovimientoState = { ok: boolean; errors: string[] };

// Firma compatible con useActionState: (prevState, formData).
export async function createMovimientoAction(
  _prev: MovimientoState,
  fd: FormData
): Promise<MovimientoState> {
  const editId = String(fd.get("id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const type =
    String(fd.get("event_type") ?? "outflow") === "inflow" ? "inflow" : "outflow";
  const name = String(fd.get("name") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const accountId = String(fd.get("account_id") ?? "").trim() || null;
  let category = String(fd.get("category") ?? "").trim() || null;
  if ((!category || category === "otros") && name) {
    category = guessCategory(name, type);
  }
  const subcategory = String(fd.get("subcategory") ?? "").trim() || null;

  const errors: string[] = [];
  if (!name) errors.push("Concepto requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push("Fecha inválida");
  if (errors.length) return { ok: false, errors };

  try {
    if (editId) {
      await query(
        `UPDATE financial_events
           SET event_date = $1, event_type = $2, name = $3, amount_centavos = $4,
               account_id = $5, category = $6, subcategory = $7
         WHERE id = $8`,
        [date, type, name, centavos, accountId, category, subcategory, editId]
      );
    } else {
      await query(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id,
            is_recurring, status, category, subcategory, metadata)
         VALUES ($1,$2,$3,$4,$5, false, 'confirmed', $6,$7, '{"source":"claudio"}'::jsonb)`,
        [date, type, name, centavos, accountId, category, subcategory]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
  return { ok: true, errors: [] };
}

export async function deleteMovimientoAction(id: string) {
  await query(`DELETE FROM financial_events WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
}

/* ---- Traspaso entre cuentas propias (débito/inversión) ---- */

export type TransferState = { ok: boolean; errors: string[] };

export async function transferAction(
  _prev: TransferState,
  fd: FormData
): Promise<TransferState> {
  const from = String(fd.get("from_account_id") ?? "").trim();
  const to = String(fd.get("to_account_id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const note = String(fd.get("name") ?? "").trim();

  const errors: string[] = [];
  if (!from) errors.push("Cuenta origen requerida");
  if (!to) errors.push("Cuenta destino requerida");
  if (from && to && from === to) errors.push("Origen y destino deben ser distintas");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (errors.length) return { ok: false, errors };

  const accs = await query<{ id: string; name: string; kind: string }>(
    `SELECT id, name, kind FROM financial_accounts WHERE id IN ($1, $2)`,
    [from, to]
  );
  const fromAcc = accs.find((a) => a.id === from);
  const toAcc = accs.find((a) => a.id === to);
  if (!fromAcc || !toAcc) return { ok: false, errors: ["Cuenta no encontrada"] };
  const OK = ["debit", "investment"];
  if (!OK.includes(fromAcc.kind) || !OK.includes(toAcc.kind)) {
    return { ok: false, errors: ["El traspaso es solo entre cuentas de débito/inversión"] };
  }

  const meta = JSON.stringify({ source: "transfer", pair: crypto.randomUUID() });
  const outName = note || `Traspaso → ${toAcc.name}`;
  const inName = note || `Traspaso ← ${fromAcc.name}`;
  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO financial_events (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, category, metadata)
         VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','traspaso',$5::jsonb)`,
        [date, outName, centavos, from, meta]
      );
      await q(
        `INSERT INTO financial_events (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, category, metadata)
         VALUES ($1,'inflow',$2,$3,$4,false,'confirmed','traspaso',$5::jsonb)`,
        [date, inName, centavos, to, meta]
      );
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/movimientos");
  return { ok: true, errors: [] };
}
