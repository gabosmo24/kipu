"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";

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
       (entity, kind, name, institution, balance_centavos,
        opening_balance_centavos, opening_date, credit_limit_centavos,
        cut_day, due_day)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      entity,
      kind,
      name,
      institution,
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

export async function archiveAccountAction(id: string) {
  await query(
    `UPDATE financial_accounts SET archived_at = now() WHERE id = $1`,
    [id]
  );
  revalidatePath("/finanzas");
}
