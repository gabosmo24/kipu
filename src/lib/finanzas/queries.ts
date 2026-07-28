// Queries de Finanzas (portado de hermes-pt a PostgreSQL/pg).
// Cada query lee columnas *_centavos y devuelve PESOS (/100). Los componentes
// trabajan solo con pesos — nada de aritmética de centavos fuera de aquí.

import { query } from "@/lib/db";
import type { FinancialAccount } from "./types";

const c2p = (v: number | null | undefined): number => (v == null ? 0 : Number(v) / 100);
const c2pn = (v: number | null | undefined): number | null =>
  v == null ? null : Number(v) / 100;

type AccountRow = {
  id: string;
  entity: string;
  kind: string;
  name: string;
  institution: string | null;
  account_mask: string | null;
  short_label: string | null;
  balance_centavos: number;
  balance_as_of: string | null;
  currency: string;
  fx_rate: number;
  opening_balance_centavos: number | null;
  opening_date: string | null;
  credit_limit_centavos: number | null;
  interest_rate_cat: number | null;
  interest_rate_tia: number | null;
  cut_day: number | null;
  due_day: number | null;
  next_due_date: string | null;
  next_due_amount_centavos: number | null;
  total_principal_centavos: number | null;
  installments_total: number | null;
  installments_paid: number | null;
  installment_amount_centavos: number | null;
  notes: string | null;
  mirror_holder: string | null;
};

function mapAccount(r: AccountRow): FinancialAccount {
  return {
    id: r.id,
    entity: r.entity as FinancialAccount["entity"],
    kind: r.kind as FinancialAccount["kind"],
    name: r.name,
    institution: r.institution,
    account_mask: r.account_mask,
    short_label: r.short_label,
    balance: c2p(r.balance_centavos),
    balance_as_of: r.balance_as_of,
    currency: r.currency,
    fx_rate: r.fx_rate ?? 1,
    opening_balance: c2pn(r.opening_balance_centavos),
    opening_date: r.opening_date,
    derived: false,
    credit_limit: c2pn(r.credit_limit_centavos),
    interest_rate_cat: r.interest_rate_cat,
    interest_rate_tia: r.interest_rate_tia,
    cut_day: r.cut_day,
    due_day: r.due_day,
    next_due_date: r.next_due_date,
    next_due_amount: c2pn(r.next_due_amount_centavos),
    total_principal: c2pn(r.total_principal_centavos),
    installments_total: r.installments_total,
    installments_paid: r.installments_paid,
    installment_amount: c2pn(r.installment_amount_centavos),
    notes: r.notes,
    mirror_holder: r.mirror_holder,
  };
}

export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  const rows = await query<AccountRow>(
    `SELECT id, entity, kind, name, institution, account_mask, short_label,
            balance_centavos, balance_as_of, currency, fx_rate,
            opening_balance_centavos, opening_date,
            credit_limit_centavos, interest_rate_cat, interest_rate_tia,
            cut_day, due_day, next_due_date, next_due_amount_centavos,
            total_principal_centavos, installments_total, installments_paid,
            installment_amount_centavos, notes, mirror_holder
     FROM financial_accounts
     WHERE archived_at IS NULL
     ORDER BY kind ASC, balance_centavos DESC`
  );
  const accounts = rows.map(mapAccount);

  // Saldo derivado DÉBITO/inversión: apertura + Σ movimientos confirmados
  // posteriores a la fecha de apertura.
  const deltas = await query<{ aid: string; delta: number }>(
    `SELECT e.account_id AS aid,
            SUM(CASE WHEN e.event_type = 'inflow' THEN e.amount_centavos ELSE -e.amount_centavos END) AS delta
     FROM financial_events e
     JOIN financial_accounts a ON a.id = e.account_id
     WHERE e.status = 'confirmed' AND e.event_type IN ('inflow','outflow')
           AND e.amount_centavos IS NOT NULL
           AND (a.opening_date IS NULL OR e.event_date > a.opening_date)
     GROUP BY e.account_id`
  );
  const deltaMap = new Map(deltas.map((d) => [d.aid, d.delta]));

  // Deuda derivada de tarjetas: apertura + Σ cargos − Σ pagos.
  const cardDeltas = await query<{ aid: string; delta: number }>(
    `SELECT ct.account_id AS aid,
            SUM(CASE WHEN ct.kind = 'charge' THEN ct.amount_centavos ELSE -ct.amount_centavos END) AS delta
     FROM card_transactions ct
     JOIN financial_accounts a ON a.id = ct.account_id
     WHERE (a.opening_date IS NULL OR ct.txn_date > a.opening_date)
     GROUP BY ct.account_id`
  );
  const cardDeltaMap = new Map(cardDeltas.map((d) => [d.aid, d.delta]));

  for (const a of accounts) {
    if (a.kind === "debit" || a.kind === "investment") {
      const opening = a.opening_balance ?? a.balance;
      a.balance = opening + c2p(deltaMap.get(a.id) ?? 0);
      a.derived = true;
    } else if (a.kind === "credit_card" && cardDeltaMap.has(a.id)) {
      const opening = a.opening_balance ?? a.balance;
      a.balance = opening + c2p(cardDeltaMap.get(a.id) ?? 0);
      a.derived = true;
    }
  }
  return accounts;
}

export type AccountsOverview = {
  activos: number; // débito + inversión
  pasivos: number; // tarjeta + crédito (deuda, valor positivo)
  neto: number;
  ldc_total: number;
  ldc_usada: number;
  ldc_pct_uso: number;
  cuentas_count: number;
};

/** Resumen simple derivado de las cuentas (vista jurídica). La vista económica
 *  completa (espejos, por-cobrar) llega cuando portemos esos módulos. */
export function accountsOverview(accounts: FinancialAccount[]): AccountsOverview {
  let activos = 0;
  let pasivos = 0;
  let ldc_total = 0;
  let ldc_usada = 0;
  for (const a of accounts) {
    const mxnBal = a.balance * (a.fx_rate ?? 1);
    if (a.kind === "debit" || a.kind === "investment") {
      activos += mxnBal;
    } else {
      pasivos += mxnBal; // deuda (saldo positivo = lo que se debe)
      if (a.kind === "credit_card") {
        ldc_total += (a.credit_limit ?? 0) * (a.fx_rate ?? 1);
        ldc_usada += mxnBal;
      }
    }
  }
  return {
    activos,
    pasivos,
    neto: activos - pasivos,
    ldc_total,
    ldc_usada,
    ldc_pct_uso: ldc_total > 0 ? ldc_usada / ldc_total : 0,
    cuentas_count: accounts.length,
  };
}
