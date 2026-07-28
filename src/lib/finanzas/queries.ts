// Queries de Finanzas (portado de hermes-pt a PostgreSQL/pg).
// Cada query lee columnas *_centavos y devuelve PESOS (/100). Los componentes
// trabajan solo con pesos — nada de aritmética de centavos fuera de aquí.

import { query } from "@/lib/db";
import type {
  FinancialAccount,
  Movimiento,
  IncomeStream,
  RecurringItem,
  InstallmentPlan,
  AgendaItem,
  PaymentsAgenda,
  Budget,
  CashflowMatrix,
  MatrixWeek,
  MatrixCell,
} from "./types";
import {
  nowMx,
  todayMx,
  addDaysIso,
  cutOnOrBefore,
  cutAfter,
  dueForCut,
  recurringOccurrences,
  msiOccurrences,
  nextWeeks,
  weeksToYearEnd,
  CATEGORIA_MAP,
  CATEGORIAS,
} from "./dominio";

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

/* ============================================================
   Movimientos (ingresos / egresos)
   ============================================================ */

type MovimientoRow = {
  id: string;
  event_date: string;
  event_type: string;
  name: string;
  amount_centavos: number | null;
  category: string | null;
  subcategory: string | null;
  is_recurring: boolean;
  status: string;
  account_id: string | null;
  metadata: { source?: string } | null;
  account_name: string | null;
};

export async function getMovements(
  opts: {
    accountId?: string;
    type?: "inflow" | "outflow";
    fromDays?: number;
    toDays?: number;
  } = {}
): Promise<Movimiento[]> {
  const from = new Date(nowMx().getTime() - (opts.fromDays ?? 120) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const to = new Date(nowMx().getTime() + (opts.toDays ?? 60) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const where = [
    "e.event_date >= $1",
    "e.event_date <= $2",
    "e.event_type IN ('inflow','outflow')",
    "e.is_forecast = false",
  ];
  const binds: unknown[] = [from, to];
  if (opts.accountId) {
    binds.push(opts.accountId);
    where.push(`e.account_id = $${binds.length}`);
  }
  if (opts.type) {
    binds.push(opts.type);
    where.push(`e.event_type = $${binds.length}`);
  }

  const rows = await query<MovimientoRow>(
    `SELECT e.id, e.event_date, e.event_type, e.name, e.amount_centavos,
            e.category, e.subcategory, e.is_recurring, e.status, e.account_id, e.metadata,
            a.name AS account_name
     FROM financial_events e
     LEFT JOIN financial_accounts a ON a.id = e.account_id
     WHERE ${where.join(" AND ")}
     ORDER BY e.event_date DESC, e.created_at DESC`,
    binds
  );

  return rows.map((r) => ({
    id: r.id,
    event_date: r.event_date,
    event_type: r.event_type as Movimiento["event_type"],
    name: r.name,
    amount: c2pn(r.amount_centavos),
    category: r.category,
    subcategory: r.subcategory,
    is_recurring: r.is_recurring,
    status: r.status as Movimiento["status"],
    account_id: r.account_id,
    account_name: r.account_name,
    added_by_app: r.metadata?.source === "claudio",
  }));
}

/* ============================================================
   Ingresos (income_streams)
   ============================================================ */

type IncomeRow = {
  id: string;
  name: string;
  amount_monthly_centavos: number | null;
  amount_annual_centavos: number | null;
  income_type: string;
  source: string | null;
  fiscal_status: string | null;
  active: boolean;
  notes: string | null;
};

export async function getIncomeStreams(): Promise<IncomeStream[]> {
  const rows = await query<IncomeRow>(
    `SELECT id, name, amount_monthly_centavos, amount_annual_centavos,
            income_type, source, fiscal_status, active, notes
     FROM income_streams
     WHERE archived_at IS NULL AND active = true
     ORDER BY amount_monthly_centavos DESC NULLS LAST`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    amount_monthly: c2pn(r.amount_monthly_centavos),
    amount_annual: c2pn(r.amount_annual_centavos),
    income_type: r.income_type as IncomeStream["income_type"],
    source: r.source,
    fiscal_status: r.fiscal_status,
    active: r.active,
    notes: r.notes,
  }));
}

/* ============================================================
   Recurrentes (recurring_items)
   ============================================================ */

type RecurringRow = {
  id: string;
  name: string;
  category: string;
  flow: string;
  amount_centavos: number;
  cadence: string;
  day_of_month: number | null;
  day_of_month_2: number | null;
  active: boolean;
  notes: string | null;
};

export async function getRecurringItems(): Promise<RecurringItem[]> {
  const rows = await query<RecurringRow>(
    `SELECT id, name, category, flow, amount_centavos, cadence,
            day_of_month, day_of_month_2, active, notes
     FROM recurring_items
     ORDER BY flow DESC, category ASC, name ASC`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    flow: r.flow as RecurringItem["flow"],
    amount: c2p(r.amount_centavos),
    cadence: r.cadence as RecurringItem["cadence"],
    day_of_month: r.day_of_month,
    day_of_month_2: r.day_of_month_2,
    active: r.active,
    notes: r.notes,
  }));
}

/* ============================================================
   MSI (installment_plans)
   ============================================================ */

type MsiRow = {
  id: string;
  account_id: string | null;
  account_name_snapshot: string | null;
  plan_name: string;
  merchant: string | null;
  total_balance_centavos: number;
  installments_total: number;
  installments_paid: number;
  monthly_amount_centavos: number;
  coverage: string;
  zero_interest: boolean;
  notes: string | null;
};

export async function getInstallmentPlans(): Promise<InstallmentPlan[]> {
  const rows = await query<MsiRow>(
    `SELECT id, account_id, account_name_snapshot, plan_name, merchant,
            total_balance_centavos, installments_total, installments_paid,
            monthly_amount_centavos, coverage, zero_interest, notes
     FROM installment_plans
     WHERE archived_at IS NULL
     ORDER BY total_balance_centavos DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    account_id: r.account_id,
    account_name_snapshot: r.account_name_snapshot,
    plan_name: r.plan_name,
    merchant: r.merchant,
    total_balance: c2p(r.total_balance_centavos),
    installments_total: r.installments_total,
    installments_paid: r.installments_paid,
    monthly_amount: c2p(r.monthly_amount_centavos),
    coverage: r.coverage as InstallmentPlan["coverage"],
    zero_interest: r.zero_interest,
    notes: r.notes,
  }));
}

/* ============================================================
   Agenda de pagos (desembolsos comprometidos, ventana de días)
   ============================================================ */

export async function getPaymentsAgenda(days: number = 30): Promise<PaymentsAgenda> {
  const [accounts, plans, recurring] = await Promise.all([
    getFinancialAccounts(),
    getInstallmentPlans(),
    getRecurringItems(),
  ]);
  const today = todayMx();
  const horizon = addDaysIso(today, days);
  const floor = addDaysIso(today, -7);
  const items: AgendaItem[] = [];

  // 1) Vencimientos de tarjeta/crédito — pagables.
  for (const a of accounts) {
    if (a.kind !== "credit_card" && a.kind !== "loan") continue;
    if (!a.next_due_date || a.next_due_date < floor || a.next_due_date > horizon) continue;
    const amount =
      a.next_due_amount != null && Number(a.next_due_amount) > 0
        ? Number(a.next_due_amount)
        : Number(a.balance);
    if (amount <= 0) continue;
    items.push({
      id: `due-${a.id}`,
      date: a.next_due_date,
      name: `${a.name}${a.account_mask ? ` ${a.account_mask}` : ""}`,
      meta:
        a.kind === "credit_card"
          ? "Fecha límite · pago para no generar intereses"
          : "Mensualidad del crédito",
      tipo: "deuda",
      kind: a.kind === "credit_card" ? "card" : "loan",
      amount,
      account_id: a.id,
    });
  }

  // 2) Mensualidades MSI (factura al corte, paga en la fecha límite del ciclo).
  const acctById = new Map(accounts.map((a) => [a.id, a]));
  const bankDueByAcct = new Map<string, string>();
  for (const a of accounts) {
    if (a.kind !== "credit_card") continue;
    if (
      a.next_due_amount != null &&
      Number(a.next_due_amount) > 0 &&
      a.next_due_date &&
      a.next_due_date >= today
    ) {
      bankDueByAcct.set(a.id, a.next_due_date);
    }
  }
  const payRows = await query<{ account_id: string; last_pay: string }>(
    `SELECT account_id, MAX(txn_date) AS last_pay
     FROM card_transactions WHERE kind = 'payment' GROUP BY account_id`
  );
  const lastPayByAcct = new Map(payRows.map((r) => [r.account_id, r.last_pay]));
  for (const p of plans) {
    const remaining = p.installments_total - p.installments_paid;
    if (remaining <= 0 || p.monthly_amount <= 0) continue;
    const acc = p.account_id ? acctById.get(p.account_id) : undefined;
    if (!acc?.cut_day || !acc?.due_day) continue;
    let cutUsed = cutOnOrBefore(acc.cut_day, today);
    let due = dueForCut(cutUsed, acc.cut_day, acc.due_day);
    if (due < today) {
      cutUsed = cutAfter(acc.cut_day, today);
      due = dueForCut(cutUsed, acc.cut_day, acc.due_day);
    }
    if (due > horizon) continue;
    const bd = p.account_id ? bankDueByAcct.get(p.account_id) : undefined;
    if (bd && due <= bd) continue;
    const lastPay = p.account_id ? lastPayByAcct.get(p.account_id) : undefined;
    if (lastPay && lastPay >= cutUsed) continue;
    items.push({
      id: `msi-${p.id}`,
      date: due,
      name: `MSI · ${p.plan_name}`,
      meta: `Mensualidad ${Math.min(p.installments_paid + 1, p.installments_total)} de ${p.installments_total} · ${acc.name}`,
      tipo: "deuda",
      kind: "msi",
      amount: Number(p.monthly_amount),
      account_id: null,
    });
  }

  // 3) Recurrentes de egreso.
  for (const r of recurring) {
    if (!r.active || r.flow !== "outflow" || r.amount <= 0) continue;
    const doms = r.cadence === "biweekly" ? [r.day_of_month, r.day_of_month_2] : [r.day_of_month];
    for (const dom of doms) {
      if (!dom) continue;
      for (const occ of recurringOccurrences(dom, today, horizon)) {
        items.push({
          id: `rec-${r.id}-${occ}`,
          date: occ,
          name: r.name,
          meta: `Recurrente · ${CATEGORIA_MAP.get(r.category)?.label ?? r.category}`,
          tipo: "gasto",
          kind: r.category === "servicios" || r.category === "suscripciones" ? "bolt" : "home",
          amount: r.amount,
          account_id: null,
        });
      }
    }
  }

  // 4) Plantillas recurrentes de egreso (is_recurring=true) con dedup keep-latest.
  const recRows = await query<{
    event_date: string;
    name: string;
    amount_centavos: number;
    category: string | null;
  }>(
    `SELECT event_date, name, amount_centavos, category
     FROM financial_events
     WHERE is_recurring = true AND status IN ('expected','confirmed')
           AND event_type = 'outflow' AND amount_centavos IS NOT NULL
     ORDER BY event_date DESC`
  );
  const recKey = (name: string, day: number) =>
    `${name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim()}|${day}`;
  const seen = new Set<string>();
  for (const e of recRows) {
    if (/seg atlas/i.test(e.name)) continue;
    if (e.category === "traspaso") continue;
    const day = Number(e.event_date.slice(8, 10));
    const key = recKey(e.name, day);
    if (seen.has(key)) continue;
    seen.add(key);
    const esDeuda = e.category === "creditos";
    for (const occ of recurringOccurrences(day, today, horizon)) {
      items.push({
        id: `tpl-${key}-${occ}`,
        date: occ,
        name: e.name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim(),
        meta: `Compromiso mensual · ${CATEGORIA_MAP.get(e.category ?? "")?.label ?? e.category ?? "otros"}`,
        tipo: esDeuda ? "deuda" : "gasto",
        kind: esDeuda ? "loan" : e.category === "servicios" || e.category === "suscripciones" ? "bolt" : "home",
        amount: c2p(e.amount_centavos),
        account_id: null,
      });
    }
  }

  items.sort((x, y) => x.date.localeCompare(y.date));

  const debitMxn = accounts.filter((a) => a.kind === "debit" && a.currency === "MXN");
  const saldo_hoy = debitMxn.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  const sources = debitMxn
    .map((a) => ({ id: a.id, name: a.name, balance: Number(a.balance) || 0 }))
    .sort((x, y) => y.balance - x.balance);

  return { today, days, items, saldo_hoy, sources };
}

/* ============================================================
   Presupuesto efectivo (copia perezosa: hereda el último mes presupuestado)
   ============================================================ */

type BudgetRow = {
  month: string;
  category: string;
  subcategory: string;
  scenario: string;
  monthly_centavos: number;
  spend_class: string;
  max_pct_income: number | null;
  active: boolean;
  notes: string | null;
};

export async function getEffectiveBudgets(
  month: string,
  scenario: string = "base"
): Promise<{ source_month: string | null; budgets: Budget[] }> {
  const mr = await query<{ m: string | null }>(
    `SELECT MAX(month) AS m FROM budgets WHERE month <= $1 AND scenario = $2`,
    [month, scenario]
  );
  const src = mr[0]?.m ?? null;
  if (!src) return { source_month: null, budgets: [] };

  const rows = await query<BudgetRow>(
    `SELECT month, category, subcategory, scenario, monthly_centavos,
            spend_class, max_pct_income, active, notes
     FROM budgets
     WHERE month = $1 AND scenario = $2
     ORDER BY category ASC, subcategory ASC`,
    [src, scenario]
  );
  return {
    source_month: src,
    budgets: rows.map((r) => ({
      month: r.month,
      category: r.category,
      subcategory: r.subcategory,
      scenario: r.scenario,
      monthly: c2p(r.monthly_centavos),
      spend_class: r.spend_class as Budget["spend_class"],
      max_pct_income: r.max_pct_income,
      active: r.active,
      notes: r.notes,
    })),
  };
}

/* ============================================================
   Matriz de flujo de caja semanal (getCashflowMatrix) — el módulo estrella.
   Proyección semana a semana hasta fin de año, con saldo acumulado y runway.
   ============================================================ */

type FlowEventRow = {
  event_date: string;
  event_type: string;
  name: string;
  amount_centavos: number;
  category: string | null;
};

export async function getCashflowMatrix(weeksCount?: number): Promise<CashflowMatrix> {
  const accounts = await getFinancialAccounts();
  const balanceHoy = accounts
    .filter((a) => a.kind === "debit" || a.kind === "investment")
    .reduce((s, a) => s + Number(a.balance) * (a.fx_rate ?? 1), 0);

  const now = nowMx();
  const todayIso = todayMx();
  const count = weeksCount ?? weeksToYearEnd(now);
  const weeks = nextWeeks(now, count);
  const firstMonday = weeks[0].start;
  const lastSunday = weeks[weeks.length - 1].end;

  // Flujo REAL de la ventana (confirmados en débito/inversión): se revierte el
  // saldo al lunes 0 (balance de hoy − neto real) para no duplicar contra saldo.
  const realRows = await query<FlowEventRow>(
    `SELECT e.event_date, e.event_type, e.name, e.amount_centavos, e.category
     FROM financial_events e
     JOIN financial_accounts a ON a.id = e.account_id
     WHERE e.status = 'confirmed' AND e.is_forecast = false AND e.is_recurring = false
           AND e.event_type IN ('inflow','outflow') AND e.amount_centavos IS NOT NULL
           AND (a.kind = 'debit' OR a.kind = 'investment')
           AND COALESCE(e.category,'otros') <> 'traspaso'
           AND e.event_date >= $1 AND e.event_date <= $2`,
    [firstMonday, lastSunday]
  );
  const realNet = realRows.reduce(
    (s, r) => s + (r.event_type === "inflow" ? c2p(r.amount_centavos) : -c2p(r.amount_centavos)),
    0
  );
  const saldo_inicial = balanceHoy - realNet;

  // Eventos de una-vez (expected) dentro de la ventana; se excluyen pronósticos
  // ya realizados.
  const onceRows = await query<FlowEventRow>(
    `SELECT event_date, event_type, name, amount_centavos, category
     FROM financial_events
     WHERE is_recurring = false
           AND event_date >= $1 AND event_date <= $2
           AND status = 'expected'
           AND event_type IN ('inflow','outflow')
           AND amount_centavos IS NOT NULL
           AND NOT (is_forecast = true AND EXISTS
               (SELECT 1 FROM financial_events r WHERE r.forecast_id = financial_events.id))
     ORDER BY event_date ASC`,
    [firstMonday, lastSunday]
  );

  // Plantillas recurrentes (proyectadas por toda la ventana).
  const recRows = await query<FlowEventRow>(
    `SELECT event_date, event_type, name, amount_centavos, category
     FROM financial_events
     WHERE is_recurring = true
           AND status IN ('expected','confirmed')
           AND event_type IN ('inflow','outflow')
           AND amount_centavos IS NOT NULL
     ORDER BY event_date DESC`
  );

  type PivotRec = { in: number; out: number; det: Map<string, { in: number; out: number }> };
  const pivot = new Map<number, Map<string, PivotRec>>();
  for (let i = 0; i < weeks.length; i++) pivot.set(i, new Map());
  const usedCategories = new Set<string>();

  const bucket = (
    date: string,
    type: "inflow" | "outflow",
    category: string,
    amount: number,
    label: string
  ) => {
    if (!amount) return;
    const idx = weeks.findIndex((w) => date >= w.start && date <= w.end);
    if (idx === -1) return;
    usedCategories.add(category);
    const wmap = pivot.get(idx)!;
    if (!wmap.has(category)) wmap.set(category, { in: 0, out: 0, det: new Map() });
    const rec = wmap.get(category)!;
    if (!rec.det.has(label)) rec.det.set(label, { in: 0, out: 0 });
    const d = rec.det.get(label)!;
    if (type === "inflow") {
      rec.in += amount;
      d.in += amount;
    } else {
      rec.out += amount;
      d.out += amount;
    }
  };

  const recKey = (type: string, name: string, day: number) =>
    `${type}|${name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim()}|${day}`;

  // 1) Plantillas recurrentes con dedup keep-first (ORDER BY fecha DESC).
  const templateKeys = new Set<string>();
  const templates: Array<{
    day: number;
    type: "inflow" | "outflow";
    category: string;
    amount: number;
    name: string;
  }> = [];
  for (const e of recRows) {
    if (/seg atlas/i.test(e.name)) continue;
    const day = Number(e.event_date.slice(8, 10));
    const type = e.event_type as "inflow" | "outflow";
    const key = recKey(type, e.name, day);
    if (templateKeys.has(key)) continue;
    templateKeys.add(key);
    templates.push({
      day,
      type,
      category: e.category || "otros",
      amount: c2p(e.amount_centavos),
      name: e.name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim(),
    });
  }
  for (const t of templates) {
    for (const d of recurringOccurrences(t.day, todayIso, lastSunday)) {
      bucket(d, t.type, t.category, t.amount, t.name);
    }
  }

  // 2) Eventos de una-vez (omite los que chocan con una plantilla).
  for (const e of onceRows) {
    const day = Number(e.event_date.slice(8, 10));
    if (templateKeys.has(recKey(e.event_type, e.name, day))) continue;
    bucket(
      e.event_date,
      e.event_type as "inflow" | "outflow",
      e.category || "otros",
      c2p(e.amount_centavos),
      e.name
    );
  }

  // MSI derivados de installment_plans (factura al corte, sale en fecha límite).
  const plans = await getInstallmentPlans();
  const cutByAccount = new Map(accounts.map((a) => [a.id, a.cut_day]));
  const dueByAccount = new Map(accounts.map((a) => [a.id, a.due_day]));
  const nameByAccount = new Map(accounts.map((a) => [a.id, a.name]));

  // M3 — pago requerido del banco (next_due) manda sobre el derivado.
  const bankDue = new Map<string, { date: string; amount: number }>();
  for (const a of accounts) {
    if (a.kind !== "credit_card") continue;
    if (
      a.next_due_amount != null &&
      a.next_due_amount > 0 &&
      a.next_due_date &&
      a.next_due_date >= todayIso &&
      a.next_due_date <= lastSunday
    ) {
      bankDue.set(a.id, { date: a.next_due_date, amount: a.next_due_amount });
    }
  }

  let deuda_msi_inicial = 0;
  const msiPagoSemana = new Array(weeks.length).fill(0);
  for (const p of plans) {
    const remaining = p.installments_total - p.installments_paid;
    if (remaining <= 0) continue;
    const cutDay = p.account_id ? cutByAccount.get(p.account_id) : null;
    if (!cutDay) continue;
    deuda_msi_inicial += remaining * p.monthly_amount;
    const dueDay = (p.account_id ? dueByAccount.get(p.account_id) : null) ?? cutDay;
    const dates = msiOccurrences(cutDay, cutOnOrBefore(cutDay, todayIso), lastSunday, remaining)
      .map((c) => dueForCut(c, cutDay, dueDay))
      .filter((d) => d >= todayIso && d <= lastSunday);
    const card = p.account_id ? nameByAccount.get(p.account_id) : null;
    const msiLabel = card ?? p.plan_name;
    const bd = p.account_id ? bankDue.get(p.account_id) : undefined;
    for (const d of dates) {
      if (!bd || d > bd.date) {
        bucket(d, "outflow", "creditos", p.monthly_amount, msiLabel);
      }
      if (p.coverage === "company") bucket(d, "inflow", "reembolsos", p.monthly_amount, p.plan_name);
      const idx = weeks.findIndex((w) => d >= w.start && d <= w.end);
      if (idx !== -1) msiPagoSemana[idx] += p.monthly_amount;
    }
  }

  // M2 — pago del saldo revolvente/no-MSI por ciclo de facturación.
  const msiBalByAccount = new Map<string, number>();
  for (const p of plans) {
    const rem = p.installments_total - p.installments_paid;
    if (rem <= 0 || !p.account_id) continue;
    msiBalByAccount.set(
      p.account_id,
      (msiBalByAccount.get(p.account_id) ?? 0) + rem * p.monthly_amount
    );
  }
  const floorIso = new Date(new Date(`${todayIso}T00:00:00Z`).getTime() - 45 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const chargeRows = await query<{ account_id: string; txn_date: string; amount_centavos: number }>(
    `SELECT account_id, txn_date, amount_centavos
     FROM card_transactions
     WHERE kind = 'charge' AND txn_date > $1 AND txn_date <= $2`,
    [floorIso, todayIso]
  );
  for (const a of accounts) {
    if (a.kind !== "credit_card") continue;
    const bank = bankDue.get(a.id);
    const noMsi = Number(a.balance) - (msiBalByAccount.get(a.id) ?? 0);
    if (noMsi <= 1 && !bank) continue;

    let postCut = 0;
    if (a.cut_day && noMsi > 0) {
      const lastCut = cutOnOrBefore(a.cut_day, todayIso);
      for (const c of chargeRows) {
        if (c.account_id === a.id && c.txn_date > lastCut) postCut += c.amount_centavos / 100;
      }
      postCut = Math.min(postCut, noMsi);
    }

    if (bank) {
      bucket(bank.date, "outflow", "creditos", bank.amount, a.name);
    } else {
      const statement = noMsi - postCut;
      if (statement > 1) {
        let payDate: string | null = null;
        if (a.next_due_date && a.next_due_date >= todayIso && a.next_due_date <= lastSunday) {
          payDate = a.next_due_date;
        } else if (a.due_day) {
          payDate = msiOccurrences(a.due_day, todayIso, lastSunday, 1)[0] ?? null;
        }
        if (payDate) bucket(payDate, "outflow", "creditos", statement, a.name);
      }
    }

    if (postCut > 1 && a.cut_day && a.due_day) {
      const dueNext = dueForCut(cutAfter(a.cut_day, todayIso), a.cut_day, a.due_day);
      if (dueNext <= lastSunday) {
        bucket(dueNext, "outflow", "creditos", postCut, a.name);
      }
    }
  }

  // Recurrentes del usuario (aditivo a las plantillas de eventos).
  const recurring = await getRecurringItems();
  for (const it of recurring) {
    if (!it.active || it.amount <= 0) continue;
    const days =
      it.cadence === "biweekly" ? [it.day_of_month, it.day_of_month_2] : [it.day_of_month];
    for (const day of days) {
      if (!day) continue;
      for (const occ of recurringOccurrences(day, todayIso, lastSunday)) {
        bucket(occ, it.flow, it.category, it.amount, it.name);
      }
    }
  }

  // Presupuesto discrecional prorrateado a semana (×12÷52).
  const { budgets } = await getEffectiveBudgets(todayIso.slice(0, 7));
  const budgetMonthlyByCat = new Map<string, number>();
  for (const b of budgets) {
    if (!b.active || b.monthly <= 0) continue;
    budgetMonthlyByCat.set(b.category, (budgetMonthlyByCat.get(b.category) ?? 0) + b.monthly);
  }
  for (const [cat, monthly] of budgetMonthlyByCat) {
    const semanal = (monthly * 12) / 52;
    for (const w of weeks) bucket(w.start, "outflow", cat, semanal, "Presupuesto semanal");
  }

  // Flujo real de la ventana → bucketeado como flujo del periodo.
  for (const r of realRows) {
    bucket(
      r.event_date,
      r.event_type as "inflow" | "outflow",
      r.category || "otros",
      c2p(r.amount_centavos),
      r.name
    );
  }

  // Construir MatrixWeek[]
  const outWeeks: MatrixWeek[] = [];
  let saldo_acum = saldo_inicial;
  let msi_acum = deuda_msi_inicial;
  let runway_week_index: number | null = null;

  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    const wmap = pivot.get(i)!;
    const cells: MatrixCell[] = [];
    let entradas = 0;
    let salidas = 0;

    for (const [cat, { in: entrada, out: salida, det }] of wmap.entries()) {
      const meta = CATEGORIA_MAP.get(cat);
      const detailFor = (tone: "in" | "out") =>
        [...det.entries()]
          .map(([label, v]) => ({ label, amount: tone === "in" ? v.in : v.out }))
          .filter((d) => d.amount > 0)
          .sort((a, b) => b.amount - a.amount);
      if (entrada > 0) {
        cells.push({
          category: cat,
          categoryLabel: meta?.label ?? cat,
          grupo: meta?.grupo ?? "otros",
          tone: "in",
          amount: entrada,
          detail: detailFor("in"),
        });
        entradas += entrada;
      }
      if (salida > 0) {
        cells.push({
          category: cat,
          categoryLabel: meta?.label ?? cat,
          grupo: meta?.grupo ?? "otros",
          tone: "out",
          amount: salida,
          detail: detailFor("out"),
        });
        salidas += salida;
      }
    }

    const neto = entradas - salidas;
    saldo_acum += neto;
    msi_acum = Math.max(0, msi_acum - msiPagoSemana[i]);
    if (runway_week_index === null && saldo_acum < 0) runway_week_index = i;

    outWeeks.push({
      index: i,
      start: w.start,
      end: w.end,
      label: w.label,
      entradas,
      salidas,
      neto,
      saldo_final: saldo_acum,
      deuda_msi_restante: msi_acum,
      estado: i === 0 ? "en_curso" : "proyectado",
      cells,
    });
  }

  const catShape = (c: (typeof CATEGORIAS)[number]) => ({
    key: c.key,
    label: c.label,
    grupo: c.grupo,
    tone: c.tone,
  });

  return {
    saldo_inicial,
    deuda_msi_inicial,
    weeks: outWeeks,
    categorias_activas: CATEGORIAS.filter((c) => usedCategories.has(c.key)).map(catShape),
    categorias_catalogo: CATEGORIAS.map(catShape),
    totales: {
      entradas: outWeeks.reduce((s, w) => s + w.entradas, 0),
      salidas: outWeeks.reduce((s, w) => s + w.salidas, 0),
      neto: outWeeks.reduce((s, w) => s + w.neto, 0),
      saldo_final_last: outWeeks[outWeeks.length - 1]?.saldo_final ?? saldo_inicial,
    },
    runway_week_index,
  };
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
