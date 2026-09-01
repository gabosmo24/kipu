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
  Subcategory,
  CreditoDetalle,
  SpendClass,
  BudgetStatus,
  BudgetComparison,
  BudgetComparisonRow,
  BudgetAlert,
  Goal,
  GoalProgress,
  GoalsProgress,
  Analytics,
  AnalyticsMonth,
  AnalyticsCategory,
  Receivable,
  CobroRegistrado,
  CardTransaction,
  Forecast,
  FinancialKpis,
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
  mxn,
  FRENTES_BASE,
  esActivo,
  esLiquida,
  esDeuda,
  esCredito,
  sumaPatrimonio,
  pagoDelPeriodo,
  CATEGORIA_MAP,
  type Categoria,
} from "./dominio";
import { getCategorias, getCategoriaMap } from "./categorias";
import { getToBaseRates } from "./fx";

/* ---- helpers de presupuesto ---- */
function monthEndIso(m: string): string {
  const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  return `${m}-${String(last).padStart(2, "0")}`;
}
function prevMonthOf(m: string): string {
  return new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 2, 1))
    .toISOString()
    .slice(0, 7);
}
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function defaultSpendClass(cat: string, catMap = CATEGORIA_MAP): SpendClass {
  if (cat === "creditos") return "deuda";
  const g = catMap.get(cat)?.grupo;
  return g === "fijos" ? "fijo" : "discrecional";
}

const c2p = (v: number | null | undefined): number => (v == null ? 0 : Number(v) / 100);
const c2pn = (v: number | null | undefined): number | null =>
  v == null ? null : Number(v) / 100;

/**
 * El ancla de saldo: qué movimientos se le suman a la cifra capturada.
 *
 * Capturar un saldo fija el ancla —cuánto había y cuándo—, y de ahí en
 * adelante el saldo se deriva sumándole lo que pasó después. La pregunta es
 * qué cuenta como "después", y la fecha sola no alcanza justo el día en que se
 * captura: capturas el saldo a las 9 de la mañana, compras a mediodía, y esas
 * compras traen la fecha de hoy igual que el ancla. Comparando solo fechas
 * quedaban fuera y el saldo se congelaba hasta el día siguiente.
 *
 * Por eso el desempate del mismo día es la HORA DE CAPTURA (`created_at`, no
 * la fecha del movimiento): lo que ya estaba anotado cuando fijaste el saldo
 * está dentro de esa cifra —es lo que traía tu banco en ese momento—, y lo que
 * anotaste después se le suma. Un movimiento con fecha anterior al ancla nunca
 * cuenta: eso es historia, ya está adentro.
 *
 * Nada se pierde por no contar: el movimiento sigue en su lista, en el
 * presupuesto y en el análisis. Lo único que no vuelve a mover es el saldo.
 *
 * `opening_set_at` NULL = ancla sin hora (las de antes de esta columna): se
 * comporta como antes, todo el día del ancla queda dentro.
 *
 * @param fecha   columna con la fecha del movimiento (`e.event_date`…)
 * @param creado  columna con el momento en que se capturó (`e.created_at`…)
 */
function posteriorAlAncla(fecha: string, creado: string): string {
  return `(a.opening_date IS NULL
           OR ${fecha} > a.opening_date
           OR (${fecha} = a.opening_date
               AND a.opening_set_at IS NOT NULL
               AND ${creado} > a.opening_set_at))`;
}

type AccountRow = {
  id: string;
  entity: string;
  kind: string;
  name: string;
  institution: string | null;
  account_mask: string | null;
  short_label: string | null;
  balance_centavos: number;
  // TIMESTAMPTZ: el driver lo entrega como Date (solo DATE viene como string).
  balance_as_of: string | Date | null;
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
  credit_type: string | null;
  bien_credito_id: string | null;
  color_a: string | null;
  color_b: string | null;
  metalico: boolean;
  notes: string | null;
  mirror_holder: string | null;
};

/** Normaliza un timestamp a 'YYYY-MM-DD' (el driver puede dar Date o string). */
function soloFecha(v: string | Date | null): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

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
    balance_as_of: soloFecha(r.balance_as_of),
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
    credit_type: r.credit_type,
    bien_credito_id: r.bien_credito_id,
    color_a: r.color_a,
    color_b: r.color_b,
    metalico: r.metalico,
    notes: r.notes,
    mirror_holder: r.mirror_holder,
    balance_base: c2p(r.balance_centavos), // se recalcula abajo con FX
    rate_base: 1,
  };
}

/** Moneda base del usuario en sesión (default MXN). */
export async function getMonedaBase(): Promise<string> {
  const rows = await query<{ moneda_base: string }>(
    `SELECT moneda_base FROM usuarios WHERE id = NULLIF(current_setting('app.usuario_id', true), '')::uuid`
  );
  return rows[0]?.moneda_base ?? "MXN";
}

export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  const rows = await query<AccountRow>(
    `SELECT id, entity, kind, name, institution, account_mask, short_label,
            balance_centavos, balance_as_of, currency, fx_rate,
            opening_balance_centavos, opening_date,
            credit_limit_centavos, interest_rate_cat, interest_rate_tia,
            cut_day, due_day, next_due_date, next_due_amount_centavos,
            total_principal_centavos, installments_total, installments_paid,
            installment_amount_centavos, credit_type, bien_credito_id, color_a, color_b, metalico,
            notes, mirror_holder
     FROM financial_accounts
     WHERE archived_at IS NULL
     -- El tipo va primero porque todas las pantallas agrupan por tipo. Dentro
     -- de cada uno manda el orden que puso el usuario arrastrando; lo que nunca
     -- acomodó (orden NULL) sigue por saldo, como siempre.
     ORDER BY kind ASC, orden ASC NULLS LAST, balance_centavos DESC`
  );
  const accounts = rows.map(mapAccount);

  // Saldo derivado DÉBITO/inversión: apertura + Σ movimientos confirmados
  // posteriores al ancla (ver `posteriorAlAncla`).
  const deltas = await query<{ aid: string; delta: number }>(
    `SELECT e.account_id AS aid,
            SUM(CASE WHEN e.event_type = 'inflow' THEN e.amount_centavos ELSE -e.amount_centavos END) AS delta
     FROM financial_events e
     JOIN financial_accounts a ON a.id = e.account_id
     WHERE e.status = 'confirmed' AND e.event_type IN ('inflow','outflow')
           AND e.amount_centavos IS NOT NULL
           AND ${posteriorAlAncla("e.event_date", "e.created_at")}
     GROUP BY e.account_id`
  );
  const deltaMap = new Map(deltas.map((d) => [d.aid, d.delta]));

  // Deuda derivada de tarjetas: apertura + Σ cargos − Σ pagos posteriores al
  // ancla.
  const cardDeltas = await query<{ aid: string; delta: number }>(
    `SELECT ct.account_id AS aid,
            SUM(CASE WHEN ct.kind = 'charge' THEN ct.amount_centavos ELSE -ct.amount_centavos END) AS delta
     FROM card_transactions ct
     JOIN financial_accounts a ON a.id = ct.account_id
     WHERE ${posteriorAlAncla("ct.txn_date", "ct.created_at")}
     GROUP BY ct.account_id`
  );
  const cardDeltaMap = new Map(cardDeltas.map((d) => [d.aid, d.delta]));

  // La tarjeta tiene DOS libretas y las dos son deuda suya: los cargos y pagos
  // capturados en su ficha (`card_transactions`) y los movimientos capturados
  // en Egresos con la tarjeta como forma de pago (`financial_events`). Esta
  // segunda no se sumaba, así que un gasto pagado con la tarjeta salía en
  // Egresos y en el presupuesto pero no movía ni el saldo ni el uso de la
  // línea: la tarjeta se quedaba en lo que decía su apertura.
  //
  // Se suma en vez de duplicar la fila en la otra libreta a propósito: el
  // egreso ya cuenta como gasto en análisis, presupuesto y proyectos, y un
  // cargo espejo lo contaría dos veces.
  const cardEventDeltas = await query<{ aid: string; delta: number }>(
    `SELECT e.account_id AS aid,
            SUM(CASE WHEN e.event_type = 'outflow' THEN e.amount_centavos ELSE -e.amount_centavos END) AS delta
     FROM financial_events e
     JOIN financial_accounts a ON a.id = e.account_id
     WHERE a.kind = 'credit_card' AND e.status = 'confirmed' AND e.is_forecast = false
           AND e.event_type IN ('inflow','outflow') AND e.amount_centavos IS NOT NULL
           -- Un cobro que entró a la tarjeta ya dejó su pago en
           -- card_transactions (huellaEnCuenta); contarlo aquí otra vez
           -- bajaría la deuda dos veces. Es solo el ingreso: un EGRESO con
           -- receivable_id es de los espejo viejos —un gasto de verdad, que
           -- sí cargó la tarjeta— y ese sí cuenta.
           AND NOT (e.event_type = 'inflow' AND e.receivable_id IS NOT NULL)
           AND ${posteriorAlAncla("e.event_date", "e.created_at")}
     GROUP BY e.account_id`
  );
  const cardEventDeltaMap = new Map(cardEventDeltas.map((d) => [d.aid, d.delta]));

  for (const a of accounts) {
    if (esActivo(a.kind)) {
      const opening = a.opening_balance ?? a.balance;
      a.balance = opening + c2p(deltaMap.get(a.id) ?? 0);
      a.derived = true;
    } else if (
      a.kind === "credit_card" &&
      (cardDeltaMap.has(a.id) || cardEventDeltaMap.has(a.id))
    ) {
      const opening = a.opening_balance ?? a.balance;
      const delta = (cardDeltaMap.get(a.id) ?? 0) + (cardEventDeltaMap.get(a.id) ?? 0);
      a.balance = opening + c2p(delta);
      a.derived = true;
    }
  }

  // Conversión a la moneda base del usuario (carteras multi-divisa). Con FX en
  // vivo (Frankfurter) cuando aplica; si la divisa no está cubierta o no hay red,
  // se usa el fx_rate manual de la cuenta.
  const base = await getMonedaBase();
  const toBase = await getToBaseRates(base);
  for (const a of accounts) {
    const rate = a.currency === base ? 1 : toBase[a.currency] ?? a.fx_rate ?? 1;
    a.rate_base = rate;
    a.balance_base = a.balance * rate;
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
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  is_recurring: boolean;
  status: string;
  account_id: string | null;
  metadata: { source?: string; pair?: string } | null;
  account_name: string | null;
  pair_account_id?: string | null;
  receivable_id?: string | null;
  deudas?: Array<{ id: string; deudor: string; monto: number; status: string }> | null;
  receivable_debtor?: string | null;
  receivable_status?: string | null;
  receivable_amount?: number | null;
};

export async function getMovements(
  opts: {
    accountId?: string;
    type?: "inflow" | "outflow";
    proyectoId?: string;
    fromDays?: number;
    toDays?: number;
  } = {}
): Promise<Movimiento[]> {
  // Filtrando por proyecto se quiere ver TODO lo que lleva, no los últimos
  // meses: un proyecto puede haber empezado hace un año.
  const dias = opts.fromDays ?? (opts.proyectoId ? 3650 : 120);
  const from = new Date(nowMx().getTime() - dias * 86_400_000)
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
  if (opts.proyectoId) {
    binds.push(opts.proyectoId);
    where.push(`e.proyecto_id = $${binds.length}`);
  }

  const rows = await query<MovimientoRow>(
    `SELECT e.id, e.event_date, e.event_type, e.name, e.amount_centavos,
            e.category, e.subcategory, e.is_recurring, e.status, e.account_id, e.metadata,
            e.proyecto_id, pr.nombre AS proyecto_nombre,
            a.name AS account_name,
            -- Traspaso: la cuenta de la otra pata, para poder editarlo completo.
            par.account_id AS pair_account_id,
            -- Para un INGRESO, la deuda que este abono baja (1 a 1).
            e.receivable_id,
            r.debtor_name AS receivable_debtor,
            r.status AS receivable_status,
            r.amount_centavos AS receivable_amount,
            -- Para un EGRESO, las deudas que salieron de él. Van en arreglo
            -- porque un mismo gasto puede repartirse entre varias personas:
            -- pagaste la cena de cuatro y cada quien te debe su parte.
            COALESCE(deudas.lista, '[]'::json) AS deudas
     FROM financial_events e
     LEFT JOIN financial_accounts a ON a.id = e.account_id
     LEFT JOIN receivables r ON r.id = e.receivable_id
     LEFT JOIN LATERAL (
       SELECT json_agg(json_build_object(
                'id', o.id, 'deudor', o.debtor_name,
                'monto', o.amount_centavos, 'status', o.status
              ) ORDER BY o.debtor_name) AS lista
         FROM receivables o
        WHERE o.egreso_id = e.id AND o.archived_at IS NULL
     ) deudas ON e.event_type = 'outflow'
     LEFT JOIN proyectos pr ON pr.id = e.proyecto_id
     LEFT JOIN financial_events par
            ON par.metadata->>'pair' = e.metadata->>'pair'
           AND e.metadata->>'pair' IS NOT NULL
           AND par.id <> e.id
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
    proyecto_id: r.proyecto_id,
    proyecto_nombre: r.proyecto_nombre,
    is_recurring: r.is_recurring,
    status: r.status as Movimiento["status"],
    account_id: r.account_id,
    account_name: r.account_name,
    added_by_app: r.metadata?.source === "claudio",
    pair_id: r.metadata?.pair ?? null,
    pair_account_id: r.pair_account_id ?? null,
    receivable_id: r.receivable_id ?? null,
    receivable_debtor: r.receivable_debtor ?? null,
    receivable_status: (r.receivable_status ?? null) as Movimiento["receivable_status"],
    receivable_amount:
      r.receivable_amount != null ? Number(r.receivable_amount) / 100 : null,
    deudas: (r.deudas ?? []).map((d) => ({
      id: d.id,
      deudor: d.deudor,
      monto: c2p(d.monto),
      status: d.status,
    })),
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
  account_id: string | null;
  account_name: string | null;
  active: boolean;
  notes: string | null;
};

export async function getRecurringItems(): Promise<RecurringItem[]> {
  const rows = await query<RecurringRow>(
    `SELECT r.id, r.name, r.category, r.flow, r.amount_centavos, r.cadence,
            r.day_of_month, r.day_of_month_2, r.account_id, r.active, r.notes,
            a.name AS account_name
     FROM recurring_items r
     LEFT JOIN financial_accounts a ON a.id = r.account_id
     ORDER BY r.flow DESC, r.category ASC, r.name ASC`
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
    account_id: r.account_id,
    account_name: r.account_name,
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
  const catMap = await getCategoriaMap();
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
    if (!esDeuda(a.kind)) continue;
    if (!a.next_due_date || a.next_due_date < floor || a.next_due_date > horizon) continue;
    // En un crédito el pago del mes es la mensualidad, no el saldo total.
    const amount = pagoDelPeriodo(a);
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
          meta: `Recurrente · ${catMap.get(r.category)?.label ?? r.category}`,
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
    const esCompromisoDeuda = e.category === "creditos";
    for (const occ of recurringOccurrences(day, today, horizon)) {
      items.push({
        id: `tpl-${key}-${occ}`,
        date: occ,
        name: e.name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim(),
        meta: `Compromiso mensual · ${catMap.get(e.category ?? "")?.label ?? e.category ?? "otros"}`,
        tipo: esCompromisoDeuda ? "deuda" : "gasto",
        kind: esCompromisoDeuda ? "loan" : e.category === "servicios" || e.category === "suscripciones" ? "bolt" : "home",
        amount: c2p(e.amount_centavos),
        account_id: null,
      });
    }
  }

  items.sort((x, y) => x.date.localeCompare(y.date));

  const debitMxn = accounts.filter((a) => esLiquida(a.kind) && a.currency === "MXN");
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
  is_forecast?: boolean;
};

// Categorías sintéticas del flujo: lo pronosticado se muestra aparte, para no
// confundirlo con lo ya comprometido. No entran al catálogo del usuario.
const PRONOSTICO_IN = "pronostico_in";
const PRONOSTICO_OUT = "pronostico_out";
const CATS_PRONOSTICO: Categoria[] = [
  { key: PRONOSTICO_IN, label: "Pronóstico ingresos", grupo: "ingresos", tone: "in" },
  { key: PRONOSTICO_OUT, label: "Pronóstico egresos", grupo: "otros", tone: "out" },
];

export async function getCashflowMatrix(weeksCount?: number): Promise<CashflowMatrix> {
  const catalogo = [...(await getCategorias()), ...CATS_PRONOSTICO];
  const catMap = await getCategoriaMap();
  for (const c of CATS_PRONOSTICO) catMap.set(c.key, c);
  const accounts = await getFinancialAccounts();
  const balanceHoy = accounts
    .filter((a) => esActivo(a.kind))
    .reduce((s, a) => s + a.balance_base, 0);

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
           AND a.kind IN ('debit','cash','investment')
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
    `SELECT event_date, event_type, name, amount_centavos, category, is_forecast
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

  // 2) Eventos de una-vez (omite los que chocan con una plantilla). Lo
  //    pronosticado va a su propia fila, hasta que se registre el real.
  for (const e of onceRows) {
    const day = Number(e.event_date.slice(8, 10));
    if (templateKeys.has(recKey(e.event_type, e.name, day))) continue;
    const tipo = e.event_type as "inflow" | "outflow";
    const cat = e.is_forecast
      ? tipo === "inflow"
        ? PRONOSTICO_IN
        : PRONOSTICO_OUT
      : e.category || "otros";
    bucket(e.event_date, tipo, cat, c2p(e.amount_centavos), e.name);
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
  // Cargos posteriores al corte, de las dos libretas de la tarjeta: los de su
  // ficha y los egresos capturados con la tarjeta como forma de pago.
  const chargeRows = await query<{ account_id: string; txn_date: string; amount_centavos: number }>(
    `SELECT account_id, txn_date, amount_centavos
       FROM card_transactions
      WHERE kind = 'charge' AND txn_date > $1 AND txn_date <= $2
     UNION ALL
     SELECT e.account_id, e.event_date AS txn_date, e.amount_centavos
       FROM financial_events e
       JOIN financial_accounts a ON a.id = e.account_id
      WHERE a.kind = 'credit_card' AND e.event_type = 'outflow'
        AND e.status = 'confirmed' AND e.is_forecast = false
        AND e.amount_centavos IS NOT NULL
        AND e.event_date > $1 AND e.event_date <= $2`,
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

  // Cobros esperados de "Por cobrar": el espejo entra como ingreso proyectado
  // en su grupo (para que se vea contra el egreso espejo que lo originó) y el
  // resto como reembolso. A meses, una mensualidad por mes.
  const porCobrar = await getReceivables();
  for (const r of porCobrar) {
    if (r.amount <= 0) continue;
    const cat = r.receivable_type === "mirror_debt" ? "espejo" : "reembolsos";
    const pendientes = r.installments_total
      ? Math.max(1, r.installments_total - r.installments_paid)
      : 1;
    const mensual = r.amount / pendientes;
    // Vencido o sin fecha → se espera desde hoy.
    const desde = r.due_date && r.due_date > todayIso ? r.due_date : todayIso;
    const fechas = msiOccurrences(Number(desde.slice(8, 10)), desde, lastSunday, pendientes);
    for (const d of fechas.length > 0 ? fechas : [desde]) {
      bucket(d, "inflow", cat, mensual, `Cobro ${r.debtor_name}`);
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
      const meta = catMap.get(cat);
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

  const catShape = (c: Categoria) => ({
    key: c.key,
    label: c.label,
    grupo: c.grupo,
    tone: c.tone,
  });

  return {
    saldo_inicial,
    deuda_msi_inicial,
    weeks: outWeeks,
    categorias_activas: catalogo.filter((c) => usedCategories.has(c.key)).map(catShape),
    categorias_catalogo: catalogo.map(catShape),
    totales: {
      entradas: outWeeks.reduce((s, w) => s + w.entradas, 0),
      salidas: outWeeks.reduce((s, w) => s + w.salidas, 0),
      neto: outWeeks.reduce((s, w) => s + w.neto, 0),
      saldo_final_last: outWeeks[outWeeks.length - 1]?.saldo_final ?? saldo_inicial,
    },
    runway_week_index,
  };
}

/* ============================================================
   Subcategorías + Comparativo de presupuesto (Presupuesto vs Pronóstico vs Real)
   ============================================================ */

export async function getSubcategories(): Promise<Subcategory[]> {
  const rows = await query<{ id: string; category: string; label: string; active: boolean; sort: number }>(
    `SELECT id, category, label, active, sort FROM subcategories
     WHERE active = true ORDER BY category ASC, sort ASC, label ASC`
  );
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    label: r.label,
    active: r.active,
    sort: r.sort,
  }));
}

export async function getBudgetComparison(month?: string): Promise<BudgetComparison> {
  const catalogo = await getCategorias();
  const catMap = await getCategoriaMap();
  const todayIso = todayMx();
  const curMonth = todayIso.slice(0, 7);
  const m = month ?? curMonth;
  const isClosed = m < curMonth;
  const isCurrent = m === curMonth;
  const mEnd = monthEndIso(m);
  const daysInM = Number(mEnd.slice(8, 10));
  const fromExcl = isCurrent ? todayIso : `${m}-00`;

  const [{ source_month, budgets }, accounts, incomes, recurring, plans, subcats] =
    await Promise.all([
      getEffectiveBudgets(m),
      getFinancialAccounts(),
      getIncomeStreams(),
      getRecurringItems(),
      getInstallmentPlans(),
      getSubcategories(),
    ]);

  // REAL del mes (devengado) por categoría/subcategoría.
  const evRows = await query<{
    category: string;
    subcategory: string;
    name: string;
    event_type: string;
    total: number;
    n: number;
  }>(
    `SELECT COALESCE(category,'otros') AS category, COALESCE(subcategory,'') AS subcategory,
            name, event_type, SUM(amount_centavos) AS total, COUNT(*) AS n
     FROM financial_events
     WHERE status = 'confirmed' AND event_type IN ('inflow','outflow')
           AND amount_centavos IS NOT NULL AND is_forecast = false
           AND to_char(event_date,'YYYY-MM') = $1 AND COALESCE(category,'otros') <> 'traspaso'
     GROUP BY category, subcategory, name, event_type`,
    [m]
  );
  const chRows = await query<{ category: string; subcategory: string; total: number }>(
    `SELECT COALESCE(category,'otros') AS category, COALESCE(subcategory,'') AS subcategory,
            SUM(amount_centavos) AS total
     FROM card_transactions
     WHERE kind = 'charge' AND to_char(txn_date,'YYYY-MM') = $1
           AND COALESCE(category,'otros') <> 'traspaso'
     GROUP BY category, subcategory`,
    [m]
  );

  // Cuánto de los gastos de este mes está respaldado por deudas de alguien.
  // Se acota por la fecha del GASTO, no de la deuda: un viaje de enero que se
  // sigue cobrando en marzo no le quita gasto propio a marzo.
  const cubiertoRows = await query<{ total: string }>(
    `SELECT COALESCE(SUM(r.amount_centavos + COALESCE(ab.total, 0)), 0) AS total
       FROM receivables r
       JOIN financial_events e ON e.id = r.egreso_id
       LEFT JOIN LATERAL (
         SELECT SUM(a.amount_centavos) AS total
           FROM financial_events a
          WHERE a.receivable_id = r.id AND a.event_type = 'inflow'
       ) ab ON true
      WHERE r.archived_at IS NULL
        AND to_char(e.event_date,'YYYY-MM') = $1`,
    [m]
  );
  const cubiertoPorDeudas = c2p(Number(cubiertoRows[0]?.total ?? 0));

  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cardPatterns = accounts
    .filter((a) => a.kind === "credit_card")
    .map((a) => new RegExp(`\\b${esc(norm(a.name))}\\b`));
  const isCardPayment = (name: string) => {
    const nm = norm(name);
    return /\bpago\b.*\b(tdc|tarjeta)\b/.test(nm) || cardPatterns.some((re) => re.test(nm));
  };

  const realByCat = new Map<string, number>();
  const realBySub = new Map<string, Map<string, number>>();
  const addReal = (cat: string, sub: string, amount: number) => {
    realByCat.set(cat, (realByCat.get(cat) ?? 0) + amount);
    if (!realBySub.has(cat)) realBySub.set(cat, new Map());
    const sm = realBySub.get(cat)!;
    sm.set(sub, (sm.get(sub) ?? 0) + amount);
  };
  let ingRealMes = 0;
  for (const r of evRows) {
    if (r.event_type === "inflow") {
      ingRealMes += c2p(r.total);
      continue;
    }
    if (r.category === "creditos" && isCardPayment(r.name)) continue;
    addReal(r.category, r.subcategory, c2p(r.total));
  }
  for (const r of chRows) addReal(r.category, r.subcategory, c2p(r.total));

  // SEÑALES futuras del mes (solo mes en curso/futuro).
  const sigOutByCat = new Map<string, number>();
  let sigInflow = 0;
  const addSig = (cat: string, amount: number) => {
    if (amount <= 0) return;
    sigOutByCat.set(cat, (sigOutByCat.get(cat) ?? 0) + amount);
  };
  const occIso = (day: number) => `${m}-${String(Math.min(day, daysInM)).padStart(2, "0")}`;

  if (!isClosed) {
    for (const it of recurring) {
      if (!it.active || it.amount <= 0) continue;
      const days = it.cadence === "biweekly" ? [it.day_of_month, it.day_of_month_2] : [it.day_of_month];
      for (const day of days) {
        if (!day) continue;
        if (occIso(day) <= fromExcl) continue;
        if (it.flow === "outflow") addSig(it.category, it.amount);
        else sigInflow += it.amount;
      }
    }

    const recRows = await query<{
      event_date: string;
      event_type: string;
      name: string;
      amount_centavos: number;
      category: string | null;
    }>(
      `SELECT event_date, event_type, name, amount_centavos, category
       FROM financial_events
       WHERE is_recurring = true AND status IN ('expected','confirmed')
             AND event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
       ORDER BY event_date DESC`
    );
    const recKey = (type: string, name: string, day: number) =>
      `${type}|${name.replace(/\s*\(?\d+\/\d+\)?\s*$/, "").trim()}|${day}`;
    const templateKeys = new Set<string>();
    for (const e of recRows) {
      if (/seg atlas/i.test(e.name)) continue;
      const day = Number(e.event_date.slice(8, 10));
      const key = recKey(e.event_type, e.name, day);
      if (templateKeys.has(key)) continue;
      templateKeys.add(key);
      if (occIso(day) <= fromExcl) continue;
      if (e.event_type === "outflow") addSig(e.category || "otros", c2p(e.amount_centavos));
      else sigInflow += c2p(e.amount_centavos);
    }

    const onceRows = await query<{
      event_date: string;
      event_type: string;
      name: string;
      amount_centavos: number;
      category: string | null;
    }>(
      `SELECT event_date, event_type, name, amount_centavos, category
       FROM financial_events
       WHERE is_recurring = false AND status = 'expected'
             AND event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
             AND event_date > $1 AND event_date <= $2
             AND COALESCE(category,'otros') <> 'traspaso'
             AND NOT (is_forecast = true AND EXISTS
                 (SELECT 1 FROM financial_events r WHERE r.forecast_id = financial_events.id))`,
      [fromExcl, mEnd]
    );
    for (const e of onceRows) {
      const day = Number(e.event_date.slice(8, 10));
      if (templateKeys.has(recKey(e.event_type, e.name, day))) continue;
      if (e.event_type === "outflow") addSig(e.category || "otros", c2p(e.amount_centavos));
      else sigInflow += c2p(e.amount_centavos);
    }

    const cutBy = new Map(accounts.map((a) => [a.id, a.cut_day]));
    const dueBy = new Map(accounts.map((a) => [a.id, a.due_day]));
    for (const p of plans) {
      const remaining = p.installments_total - p.installments_paid;
      if (remaining <= 0 || !p.account_id) continue;
      const cutDay = cutBy.get(p.account_id);
      if (!cutDay) continue;
      const dueDay = dueBy.get(p.account_id) ?? cutDay;
      const dues = msiOccurrences(cutDay, cutOnOrBefore(cutDay, todayIso), mEnd, remaining)
        .map((cc) => dueForCut(cc, cutDay, dueDay))
        .filter((d) => d > fromExcl && d.slice(0, 7) === m);
      dues.forEach(() => addSig("creditos", p.monthly_amount));
    }
  }

  // Presupuesto por categoría (suma subcategorías).
  const budByCat = new Map<string, { presupuesto: number; spend_class: SpendClass; max_pct: number | null }>();
  const budBySub = new Map<string, Map<string, number>>();
  for (const b of budgets) {
    if (!b.active) continue;
    const e = budByCat.get(b.category) ?? {
      presupuesto: 0,
      spend_class: b.spend_class,
      max_pct: b.max_pct_income,
    };
    e.presupuesto += b.monthly;
    if (b.subcategory === "") {
      e.spend_class = b.spend_class;
      e.max_pct = b.max_pct_income;
    }
    budByCat.set(b.category, e);
    if (!budBySub.has(b.category)) budBySub.set(b.category, new Map());
    budBySub.get(b.category)!.set(b.subcategory, (budBySub.get(b.category)!.get(b.subcategory) ?? 0) + b.monthly);
  }
  const subLabel = new Map(subcats.map((s) => [s.id, s.label]));

  const ingStreams = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);
  const ingEconomico = incomes
    .filter((i) => i.income_type !== "reimbursement")
    .reduce((s, i) => s + (i.amount_monthly ?? 0), 0);
  const ingProy = Math.max(ingStreams, ingRealMes + sigInflow);

  const dayToday = Number(todayIso.slice(8, 10));
  const outCats = catalogo.filter((c) => c.tone === "out" && c.key !== "traspaso").map((c) => c.key);
  const extraCats = [...realByCat.keys(), ...sigOutByCat.keys(), ...budByCat.keys()].filter(
    (c) => !outCats.includes(c) && c !== "traspaso" && catMap.get(c)?.tone !== "in"
  );
  const rows: BudgetComparisonRow[] = [];
  for (const cat of [...outCats, ...new Set(extraCats)]) {
    const P = budByCat.get(cat)?.presupuesto ?? 0;
    const cls = budByCat.get(cat)?.spend_class ?? defaultSpendClass(cat, catMap);
    const real = realByCat.get(cat) ?? 0;
    const sig = sigOutByCat.get(cat) ?? 0;
    if (P <= 0 && real <= 0 && sig <= 0) continue;

    let pronostico: number;
    if (isClosed) pronostico = real;
    else if (cls === "fijo" || cls === "deuda") pronostico = real + sig;
    else pronostico = Math.max(real + sig, P);

    const prorated = isCurrent && cls !== "fijo" && cls !== "deuda" ? (P * dayToday) / daysInM : P;
    const pct_ritmo = prorated > 0 ? real / prorated : null;

    let estatus: BudgetStatus = "saludable";
    if (P > 0 && real > P) estatus = "excedido";
    else if (P > 0 && pronostico > P + 0.5) estatus = "riesgo";
    else if (pct_ritmo != null && pct_ritmo >= 0.8) estatus = "observacion";

    const subIds = new Set<string>([
      ...(budBySub.get(cat)?.keys() ?? []),
      ...(realBySub.get(cat)?.keys() ?? []),
      ...subcats.filter((s) => s.category === cat).map((s) => s.id),
    ]);
    let subrows: BudgetComparisonRow["subrows"] = [];
    if ([...subIds].some((s) => s !== "")) {
      subrows = [...subIds]
        .map((id) => ({
          id,
          label: id === "" ? "Sin desglosar" : subLabel.get(id) ?? id,
          presupuesto: budBySub.get(cat)?.get(id) ?? 0,
          real: realBySub.get(cat)?.get(id) ?? 0,
        }))
        .filter((s) => s.id !== "" || s.presupuesto > 0 || s.real > 0)
        .sort((a, b) => (a.id === "" ? 1 : b.id === "" ? -1 : b.real + b.presupuesto - (a.real + a.presupuesto)));
    }

    const meta = catMap.get(cat);
    rows.push({
      category: cat,
      categoryLabel: meta?.label ?? cat,
      grupo: meta?.grupo ?? "otros",
      spend_class: cls,
      presupuesto: P,
      pronostico,
      real,
      disponible: Math.max(0, P - real),
      var_pesos: real - P,
      var_pct: P > 0 ? (real - P) / P : null,
      pct_ejecucion: P > 0 ? real / P : null,
      pct_ritmo,
      pct_vs_ingresos: ingProy > 0 && P > 0 ? P / ingProy : null,
      estatus,
      presupuestado: P > 0,
      subrows,
    });
  }
  rows.sort((a, b) => b.pronostico - a.pronostico);

  const totalP = rows.reduce((s, r) => s + r.presupuesto, 0);
  const totalPron = rows.reduce((s, r) => s + r.pronostico, 0);
  const totalReal = rows.reduce((s, r) => s + r.real, 0);
  const comprometido = rows
    .filter((r) => r.spend_class === "fijo" || r.spend_class === "deuda")
    .reduce((s, r) => s + r.pronostico, 0);
  // Para la capacidad de ahorro no cuenta el ahorro (no es un gasto), y del
  // gasto ESPEJO solo cuenta **tu parte**.
  //
  // Antes se excluía la categoría espejo entera, porque espejo significaba "lo
  // pagas tú pero lo debe otra persona" y restarlo lo cobraba dos veces: ya
  // está contado como "por cobrar". Pero desde que un gasto se puede repartir,
  // una parte puede ser tuya —pagaste el viaje de tres y uno de esos tres eres
  // tú—, y esa sí es gasto propio. Excluirla entera inflaba la capacidad de
  // ahorro por dinero que sí salió y nadie va a devolver.
  //
  // `cubierto` es lo que está respaldado por deudas, contando el total original
  // de cada una (lo que falta más lo cobrado): si se contara lo que falta, tu
  // gasto "crecería" conforme te pagan, que es al revés de lo que pasa.
  const espejoDelMes = rows
    .filter((r) => catMap.get(r.category)?.grupo === "espejo")
    .reduce((s, r) => s + r.pronostico, 0);
  const tuyoDelEspejo = Math.max(0, espejoDelMes - cubiertoPorDeudas);
  const pronNoAhorro =
    rows
      .filter((r) => r.spend_class !== "ahorro" && catMap.get(r.category)?.grupo !== "espejo")
      .reduce((s, r) => s + r.pronostico, 0) + tuyoDelEspejo;

  const clases: SpendClass[] = ["fijo", "variable", "discrecional", "deuda", "ahorro"];
  const por_clase = clases
    .map((sc) => ({
      spend_class: sc,
      presupuesto: rows.filter((r) => r.spend_class === sc).reduce((s, r) => s + r.presupuesto, 0),
      pronostico: rows.filter((r) => r.spend_class === sc).reduce((s, r) => s + r.pronostico, 0),
      real: rows.filter((r) => r.spend_class === sc).reduce((s, r) => s + r.real, 0),
    }))
    .filter((cc) => cc.presupuesto > 0 || cc.pronostico > 0 || cc.real > 0);

  let saldo_cierre: number | null = null;
  let runwayInMonth = false;
  if (!isClosed) {
    const matrix = await getCashflowMatrix();
    const wk = matrix.weeks.find((w) => mEnd >= w.start && mEnd <= w.end);
    if (wk) saldo_cierre = wk.saldo_final;
    if (matrix.runway_week_index != null) {
      const rw = matrix.weeks[matrix.runway_week_index];
      runwayInMonth = rw.start.slice(0, 7) === m || rw.end.slice(0, 7) === m;
    }
  }

  const alerts: BudgetAlert[] = [];
  if (ingProy > 0 && totalP > ingProy) {
    alerts.push({
      kind: "sobre_ingresos",
      severity: "danger",
      message: `El presupuesto total (${mxn(totalP)}) supera los ingresos proyectados (${mxn(ingProy)})`,
    });
  }
  for (const r of rows) {
    if (r.estatus === "excedido") {
      alerts.push({
        kind: "excedido",
        severity: "danger",
        category: r.category,
        message: `${r.categoryLabel}: el gasto real (${mxn(r.real)}) ya superó el presupuesto (${mxn(r.presupuesto)})`,
      });
    } else if (r.estatus === "riesgo") {
      alerts.push({
        kind: "pronostico_excede",
        severity: "warning",
        category: r.category,
        message: `${r.categoryLabel}: el pronóstico (${mxn(r.pronostico)}) supera el presupuesto (${mxn(r.presupuesto)})`,
      });
    } else if (r.estatus === "observacion") {
      alerts.push({
        kind: "cerca_limite",
        severity: "warning",
        category: r.category,
        message: `${r.categoryLabel}: vas al ${Math.round((r.pct_ritmo ?? 0) * 100)}% del ritmo presupuestado`,
      });
    }
    if (!r.presupuestado && r.real > 0) {
      alerts.push({
        kind: "no_presupuestado",
        severity: "warning",
        category: r.category,
        message: `${r.categoryLabel}: ${mxn(r.real)} gastados sin presupuesto asignado`,
      });
    }
    const maxPct = budByCat.get(r.category)?.max_pct;
    if (maxPct != null && ingProy > 0 && r.presupuesto / ingProy > maxPct) {
      alerts.push({
        kind: "tope_pct",
        severity: "warning",
        category: r.category,
        message: `${r.categoryLabel}: el presupuesto es ${Math.round((r.presupuesto / ingProy) * 100)}% del ingreso (tope ${Math.round(maxPct * 100)}%)`,
      });
    }
  }
  if (runwayInMonth || (saldo_cierre != null && saldo_cierre < 0)) {
    alerts.push({
      kind: "liquidez",
      severity: "danger",
      message:
        saldo_cierre != null && saldo_cierre < 0
          ? `Liquidez insuficiente: saldo proyectado al cierre ${mxn(saldo_cierre)}`
          : "El runway del flujo cae en este mes",
    });
  }
  // Lo que sobra del ingreso una vez pagado todo. **No baja de cero**: ahorrar
  // de menos no existe. Cuando la resta sale en rojo lo que hay no es "ahorro
  // negativo" sino un faltante, y ese es otro dato: se guarda aparte en
  // `deficit` para no perderlo, porque saber CUÁNTO te pasas es justo lo que
  // sirve para corregir.
  const sobrante = ingProy - pronNoAhorro;
  const cap_ahorro = Math.max(0, sobrante);
  const deficit = sobrante < 0 ? -sobrante : 0;
  if (!isClosed && ingProy > 0 && sobrante <= 0) {
    alerts.push({
      kind: "ahorro_minimo",
      severity: "warning",
      message:
        deficit > 0
          ? `Sin capacidad de ahorro este mes: gastas ${mxn(deficit)} más de lo que ingresas`
          : "Sin capacidad de ahorro este mes",
    });
  }
  if (!isClosed) {
    const prevRows = await query<{ name: string; total: number; n: number }>(
      `SELECT name, SUM(amount_centavos) AS total, COUNT(*) AS n
       FROM financial_events
       WHERE status = 'confirmed' AND event_type = 'outflow'
             AND amount_centavos IS NOT NULL AND to_char(event_date,'YYYY-MM') = $1
       GROUP BY name`,
      [prevMonthOf(m)]
    );
    const prevByName = new Map(prevRows.map((r) => [norm(r.name), c2p(r.total) / r.n]));
    for (const it of recurring) {
      if (!it.active || it.flow !== "outflow") continue;
      const prev = prevByName.get(norm(it.name));
      if (prev != null && prev > 0 && it.amount > prev * 1.02) {
        alerts.push({
          kind: "recurrente_subio",
          severity: "warning",
          category: it.category,
          message: `"${it.name}" subió a ${mxn(it.amount)} (mes pasado ${mxn(prev)})`,
        });
      }
    }
  }

  return {
    month: m,
    source_month: source_month ?? m,
    is_closed: isClosed,
    rows,
    totals: { presupuesto: totalP, pronostico: totalPron, real: totalReal, por_clase },
    income: {
      ing_proyectado: ingProy,
      ing_economico: ingEconomico,
      ing_real: ingRealMes,
      comprometido,
      pct_comprometido: ingProy > 0 ? comprometido / ingProy : null,
      disponible: ingProy - totalPron,
      cap_ahorro,
      deficit,
      margen: ingProy > 0 ? (ingProy - totalP) / ingProy : null,
      saldo_cierre,
    },
    alerts,
  };
}

/* ============================================================
   Objetivos / metas
   ============================================================ */

type GoalRow = {
  id: string;
  name: string;
  goal_type: string;
  target_centavos: number;
  target_date: string | null;
  category: string | null;
  account_id: string | null;
  baseline_centavos: number | null;
  active: boolean;
  notes: string | null;
  created_at: string;
};

export async function getGoals(): Promise<Goal[]> {
  const rows = await query<GoalRow>(
    `SELECT id, name, goal_type, target_centavos, target_date, category,
            account_id, baseline_centavos, active, notes, created_at
     FROM goals WHERE active = true ORDER BY created_at`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    goal_type: r.goal_type as Goal["goal_type"],
    target: c2p(r.target_centavos),
    target_date: r.target_date,
    category: r.category,
    account_id: r.account_id,
    baseline: c2pn(r.baseline_centavos),
    active: r.active,
    notes: r.notes,
    created_at: r.created_at,
  }));
}

function monthsUntil(iso: string): number {
  const today = todayMx();
  const m =
    (Number(iso.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
    (Number(iso.slice(5, 7)) - Number(today.slice(5, 7)));
  return Math.max(1, m);
}

export async function getGoalsProgress(month: string): Promise<GoalsProgress> {
  const [goals, accounts, comparison] = await Promise.all([
    getGoals(),
    getFinancialAccounts(),
    getBudgetComparison(month),
  ]);
  const ov = accountsOverview(accounts);
  // Ya viene sin negativos de `getBudgetComparison`; el `Math.max` de aquí era
  // el único sitio que lo acotaba y ahora la regla vive en el origen.
  const capAhorro = comparison.income.cap_ahorro;
  const amortMensual = accounts
    .filter((a) => esCredito(a.kind) && !a.mirror_holder)
    .reduce((s, a) => s + pagoDelPeriodo(a), 0);
  const balanceById = new Map(accounts.map((a) => [a.id, Number(a.balance) || 0]));
  const realByCat = new Map(comparison.rows.map((r) => [r.category, r.real]));

  const out: GoalProgress[] = goals.map((g) => {
    let actual: number;
    if (g.goal_type === "pagar_deuda") {
      actual = g.account_id ? balanceById.get(g.account_id) ?? 0 : ov.pasivos;
    } else if (g.goal_type === "reducir_gasto") {
      actual = g.category ? realByCat.get(g.category) ?? 0 : 0;
    } else {
      actual = g.account_id ? balanceById.get(g.account_id) ?? 0 : ov.activos;
    }

    const baseline_eff = g.baseline ?? actual;
    const avance =
      g.goal_type === "ahorro" || g.goal_type === "fondo_emergencia" || g.goal_type === "compra"
        ? Math.max(0, actual - baseline_eff)
        : Math.max(0, baseline_eff - actual);
    const target = g.target > 0 ? g.target : g.goal_type === "pagar_deuda" ? baseline_eff : 0;
    const restante = Math.max(0, target - avance);
    const pct = target > 0 ? Math.min(1, avance / target) : 0;
    const ritmo = g.goal_type === "pagar_deuda" ? capAhorro + amortMensual : capAhorro;
    const eta_months = restante <= 0 ? 0 : ritmo > 0 ? Math.ceil(restante / ritmo) : null;
    const requerido_mensual =
      g.target_date && restante > 0 ? restante / monthsUntil(g.target_date) : null;
    const alcanza = requerido_mensual == null ? null : requerido_mensual <= ritmo;

    return { ...g, actual, baseline_eff, avance, restante, pct, ritmo, eta_months, requerido_mensual, alcanza };
  });

  return { month, goals: out, cap_ahorro: capAhorro, amort_mensual: amortMensual };
}

/* ============================================================
   Análisis histórico (getAnalytics)
   ============================================================ */

const SUM_IN = "SUM(CASE WHEN event_type='inflow' THEN amount_centavos ELSE 0 END)";
const SUM_OUT = "SUM(CASE WHEN event_type='outflow' THEN amount_centavos ELSE 0 END)";

export async function getAnalytics(
  opts: { months?: number; accountId?: string } = {}
): Promise<Analytics> {
  const catMap = await getCategoriaMap();
  const monthsBack = opts.months ?? 6;
  const d = nowMx();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - (monthsBack - 1));
  const from = d.toISOString().slice(0, 10);

  const NO_TRASPASO = "AND COALESCE(category,'otros') <> 'traspaso'";
  const acctEv = opts.accountId ? " AND account_id = $2" : "";
  const acctCard = opts.accountId ? " AND account_id = $2" : "";
  const binds: unknown[] = opts.accountId ? [from, opts.accountId] : [from];

  const monthRows = await query<{ ym: string; inflow: number; outflow: number }>(
    `SELECT to_char(event_date,'YYYY-MM') AS ym, ${SUM_IN} AS inflow, ${SUM_OUT} AS outflow
     FROM financial_events
     WHERE event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
           AND event_date >= $1${acctEv} ${NO_TRASPASO}
     GROUP BY ym`,
    binds
  );
  const catRows = await query<{ category: string; inflow: number; outflow: number }>(
    `SELECT COALESCE(category,'otros') AS category, ${SUM_IN} AS inflow, ${SUM_OUT} AS outflow
     FROM financial_events
     WHERE event_type IN ('inflow','outflow') AND amount_centavos IS NOT NULL
           AND event_date >= $1${acctEv} ${NO_TRASPASO}
     GROUP BY category`,
    binds
  );
  const cardMonthRows = await query<{ ym: string; outflow: number }>(
    `SELECT to_char(txn_date,'YYYY-MM') AS ym, SUM(amount_centavos) AS outflow
     FROM card_transactions
     WHERE kind = 'charge' AND txn_date >= $1${acctCard} ${NO_TRASPASO}
     GROUP BY ym`,
    binds
  );
  const cardCatRows = await query<{ category: string; outflow: number }>(
    `SELECT COALESCE(category,'otros') AS category, SUM(amount_centavos) AS outflow
     FROM card_transactions
     WHERE kind = 'charge' AND txn_date >= $1${acctCard} ${NO_TRASPASO}
     GROUP BY category`,
    binds
  );

  const bump = (m: Map<string, { inflow: number; outflow: number }>, k: string) => {
    if (!m.has(k)) m.set(k, { inflow: 0, outflow: 0 });
    return m.get(k)!;
  };

  const mMap = new Map<string, { inflow: number; outflow: number }>();
  for (const r of monthRows) {
    const e = bump(mMap, r.ym);
    e.inflow += c2p(r.inflow);
    e.outflow += c2p(r.outflow);
  }
  for (const r of cardMonthRows) bump(mMap, r.ym).outflow += c2p(r.outflow);
  const months: AnalyticsMonth[] = [...mMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([month, v]) => ({ month, inflow: v.inflow, outflow: v.outflow, neto: v.inflow - v.outflow }));

  const cMap = new Map<string, { inflow: number; outflow: number }>();
  for (const r of catRows) {
    const e = bump(cMap, r.category);
    e.inflow += c2p(r.inflow);
    e.outflow += c2p(r.outflow);
  }
  for (const r of cardCatRows) bump(cMap, r.category).outflow += c2p(r.outflow);
  const categories: AnalyticsCategory[] = [...cMap.entries()]
    .map(([category, v]) => {
      const meta = catMap.get(category);
      return {
        category,
        label: meta?.label ?? category,
        grupo: meta?.grupo ?? "otros",
        inflow: v.inflow,
        outflow: v.outflow,
      };
    })
    .sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow));

  return {
    months,
    categories,
    total_in: months.reduce((s, m) => s + m.inflow, 0),
    total_out: months.reduce((s, m) => s + m.outflow, 0),
  };
}

/* ============================================================
   Por cobrar (receivables) + Movimientos/ledger de cuenta
   ============================================================ */

export async function getReceivables(): Promise<Receivable[]> {
  const rows = await query<{
    id: string;
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
    due_date: string | null;
    notes: string | null;
    installments_total: number | null;
    installments_paid: number;
    origen_id: string | null;
    origen_fecha: string | null;
    origen_nombre: string | null;
    origen_monto: number | null;
    origen_cubierto: string | null;
    origen_deudores: string | null;
  }>(
    `SELECT r.id, r.debtor_name, r.concept, r.amount_centavos, r.receivable_type, r.status,
            r.due_date, r.notes, r.installments_total, r.installments_paid,
            -- El gasto del que salió la deuda, y cuánto de ese gasto está
            -- respaldado por deudas (contando las de otras personas: un mismo
            -- gasto puede repartirse entre varias).
            g.id AS origen_id,
            to_char(g.event_date, 'YYYY-MM-DD') AS origen_fecha,
            g.name AS origen_nombre,
            g.amount_centavos AS origen_monto,
            COALESCE(reparto.cubierto, 0) AS origen_cubierto,
            COALESCE(reparto.deudores, 0) AS origen_deudores
     FROM receivables r
     LEFT JOIN financial_events g ON g.id = r.egreso_id
     LEFT JOIN LATERAL (
       -- Lo que se debía ORIGINALMENTE, no lo que falta: el monto de una deuda
       -- baja con cada abono, así que sumar \`amount_centavos\` a secas diría
       -- que el gasto está menos cubierto solo porque ya te pagaron.
       SELECT SUM(o.amount_centavos + COALESCE(ab.total, 0)) AS cubierto,
              count(*) AS deudores
         FROM receivables o
         LEFT JOIN LATERAL (
           SELECT SUM(a.amount_centavos) AS total
             FROM financial_events a
            WHERE a.receivable_id = o.id AND a.event_type = 'inflow'
         ) ab ON true
        WHERE o.egreso_id = g.id AND o.archived_at IS NULL
     ) reparto ON g.id IS NOT NULL
     WHERE r.archived_at IS NULL AND r.status <> 'collected'
     -- Manda el orden que puso el usuario arrastrando; lo que nunca acomodó
     -- (orden NULL) sigue por monto, de mayor a menor.
     ORDER BY r.orden ASC NULLS LAST, r.amount_centavos DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    debtor_name: r.debtor_name,
    concept: r.concept,
    amount: c2p(r.amount_centavos),
    receivable_type: r.receivable_type as Receivable["receivable_type"],
    status: r.status as Receivable["status"],
    due_date: r.due_date,
    notes: r.notes,
    installments_total: r.installments_total,
    installments_paid: r.installments_paid ?? 0,
    origen:
      r.origen_id != null
        ? {
            id: r.origen_id,
            fecha: r.origen_fecha!,
            nombre: r.origen_nombre!,
            monto: c2p(r.origen_monto ?? 0),
            // `SUM` y `count` de Postgres llegan como texto: son BIGINT y no
            // caben garantizados en un number de JS, así que el driver no los
            // convierte solo.
            cubierto: c2p(Number(r.origen_cubierto ?? 0)),
            deudores: Number(r.origen_deudores ?? 0),
          }
        : null,
  }));
}

/** Fuentes de ingreso archivadas (para poder verlas y restaurarlas). */
export async function getArchivedIncomeStreams(): Promise<
  Array<{ id: string; name: string; income_type: string; source: string | null; amount_monthly: number | null; archived_at: string }>
> {
  const rows = await query<{
    id: string;
    name: string;
    income_type: string;
    source: string | null;
    amount_monthly_centavos: number | null;
    archived_at: string;
  }>(
    `SELECT id, name, income_type, source, amount_monthly_centavos,
            to_char(archived_at, 'YYYY-MM-DD') AS archived_at
     FROM income_streams
     WHERE archived_at IS NOT NULL
     ORDER BY archived_at DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    income_type: r.income_type,
    source: r.source,
    amount_monthly: c2pn(r.amount_monthly_centavos),
    archived_at: r.archived_at,
  }));
}

/** Por-cobrar ya liquidados (para verlos, archivarlos o borrarlos). */
export async function getReceivablesLiquidados(): Promise<Receivable[]> {
  const rows = await query<{
    id: string;
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
    due_date: string | null;
    notes: string | null;
    installments_total: number | null;
    installments_paid: number;
  }>(
    `SELECT id, debtor_name, concept, amount_centavos, receivable_type, status, due_date, notes,
            installments_total, installments_paid
     FROM receivables
     WHERE archived_at IS NULL AND status = 'collected'
     ORDER BY collected_at DESC NULLS LAST`
  );
  return rows.map((r) => ({
    id: r.id,
    debtor_name: r.debtor_name,
    concept: r.concept,
    amount: c2p(r.amount_centavos),
    receivable_type: r.receivable_type as Receivable["receivable_type"],
    status: r.status as Receivable["status"],
    due_date: r.due_date,
    notes: r.notes,
    installments_total: r.installments_total,
    installments_paid: r.installments_paid ?? 0,
    // Estas dos listas —liquidados y archivados— son de consulta, no de
    // seguimiento: ahí ya no hay nada que rastrear.
    origen: null,
  }));
}

/** Por-cobrar archivados (para consultarlos o restaurarlos). */
export async function getReceivablesArchivados(): Promise<
  Array<Receivable & { archived_at: string }>
> {
  const rows = await query<{
    id: string;
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
    due_date: string | null;
    notes: string | null;
    installments_total: number | null;
    installments_paid: number;
    archived_at: string;
  }>(
    `SELECT id, debtor_name, concept, amount_centavos, receivable_type, status, due_date, notes,
            installments_total, installments_paid,
            to_char(archived_at, 'YYYY-MM-DD') AS archived_at
     FROM receivables
     WHERE archived_at IS NOT NULL
     ORDER BY archived_at DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    debtor_name: r.debtor_name,
    concept: r.concept,
    amount: c2p(r.amount_centavos),
    receivable_type: r.receivable_type as Receivable["receivable_type"],
    status: r.status as Receivable["status"],
    due_date: r.due_date,
    notes: r.notes,
    installments_total: r.installments_total,
    installments_paid: r.installments_paid ?? 0,
    origen: null,
    archived_at: r.archived_at,
  }));
}

/** Cobros registrados, agrupados por por-cobrar. */
export async function getCobrosPorReceivable(): Promise<Map<string, CobroRegistrado[]>> {
  const rows = await query<{
    receivable_id: string;
    id: string;
    event_date: string;
    amount_centavos: number;
    account_name: string | null;
    account_id: string | null;
  }>(
    `SELECT e.receivable_id, e.id, e.event_date, e.amount_centavos,
            a.name AS account_name, e.account_id
     FROM financial_events e
     LEFT JOIN financial_accounts a ON a.id = e.account_id
     WHERE e.receivable_id IS NOT NULL AND e.event_type = 'inflow'
     ORDER BY e.event_date ASC, e.created_at ASC`
  );
  const map = new Map<string, CobroRegistrado[]>();
  for (const r of rows) {
    const lista = map.get(r.receivable_id) ?? [];
    lista.push({
      id: r.id,
      date: r.event_date,
      amount: c2p(r.amount_centavos),
      account_name: r.account_name,
      account_id: r.account_id,
    });
    map.set(r.receivable_id, lista);
  }
  return map;
}

/** Frentes: los dos base más los que haya creado el usuario. */
export async function getFrentes(): Promise<Array<{ key: string; label: string; propio?: boolean }>> {
  try {
    const rows = await query<{ key: string; label: string }>(
      `SELECT key, label FROM frentes ORDER BY label ASC`
    );
    return [...FRENTES_BASE, ...rows.map((r) => ({ ...r, propio: true }))];
  } catch {
    return [...FRENTES_BASE];
  }
}

/** Catálogo de deudores para autocompletar, del más usado/reciente al menos. */
export async function getDeudores(): Promise<string[]> {
  try {
    const rows = await query<{ nombre: string }>(
      `SELECT nombre FROM deudores ORDER BY ultimo_uso DESC, usos DESC, nombre ASC`
    );
    return rows.map((r) => r.nombre);
  } catch {
    return [];
  }
}

/**
 * En qué orden puso el usuario a sus deudores, por sección. La clave es
 * `seccion|nombre`; lo que nunca acomodó no aparece.
 */
export async function getOrdenDeudores(): Promise<Map<string, number>> {
  try {
    const rows = await query<{ seccion: string; nombre: string; orden: number }>(
      `SELECT seccion, nombre, orden FROM deudor_orden`
    );
    return new Map(rows.map((r) => [`${r.seccion}|${r.nombre.trim()}`, r.orden]));
  } catch {
    return new Map();
  }
}

export async function getCardTransactions(accountId: string): Promise<CardTransaction[]> {
  const rows = await query<{
    id: string;
    account_id: string;
    txn_date: string;
    kind: string;
    amount_centavos: number;
    category: string | null;
    subcategory: string | null;
    proyecto_id: string | null;
    proyecto_nombre: string | null;
    merchant: string | null;
    notes: string | null;
  }>(
    `SELECT ct.id, ct.account_id, ct.txn_date, ct.kind, ct.amount_centavos, ct.category,
            ct.subcategory, ct.proyecto_id, pr.nombre AS proyecto_nombre, ct.merchant, ct.notes
     FROM card_transactions ct
     LEFT JOIN proyectos pr ON pr.id = ct.proyecto_id
     WHERE ct.account_id = $1
     ORDER BY ct.txn_date DESC`,
    [accountId]
  );
  return rows.map((r) => ({
    id: r.id,
    account_id: r.account_id,
    txn_date: r.txn_date,
    kind: r.kind as CardTransaction["kind"],
    amount: c2p(r.amount_centavos),
    category: r.category,
    subcategory: r.subcategory,
    proyecto_id: r.proyecto_id,
    proyecto_nombre: r.proyecto_nombre,
    merchant: r.merchant,
    notes: r.notes,
  }));
}

export async function getForecasts(): Promise<Forecast[]> {
  const rows = await query<{
    id: string;
    event_date: string;
    event_type: string;
    name: string;
    category: string | null;
    forecast_centavos: number | null;
    actual_id: string | null;
    actual_centavos: number | null;
    actual_date: string | null;
  }>(
    `SELECT f.id, f.event_date, f.event_type, f.name, f.category,
            f.amount_centavos AS forecast_centavos,
            r.id AS actual_id, r.amount_centavos AS actual_centavos, r.event_date AS actual_date
     FROM financial_events f
     LEFT JOIN financial_events r ON r.forecast_id = f.id
     WHERE f.is_forecast = true
     ORDER BY f.event_date DESC`
  );
  return rows.map((r) => {
    const forecast_amount = c2p(r.forecast_centavos);
    const actual_amount = c2pn(r.actual_centavos);
    return {
      id: r.id,
      event_date: r.event_date,
      event_type: r.event_type as Forecast["event_type"],
      name: r.name,
      category: r.category,
      forecast_amount,
      actual_id: r.actual_id,
      actual_amount,
      actual_date: r.actual_date,
      diff: actual_amount == null ? null : actual_amount - forecast_amount,
    };
  });
}

// Movimientos reales sin vincular, para enlazar a un pronóstico (camino b).
export async function getUnlinkedMovements(type: "inflow" | "outflow"): Promise<Movimiento[]> {
  const from = new Date(nowMx().getTime() - 120 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(nowMx().getTime() + 60 * 86_400_000).toISOString().slice(0, 10);
  const rows = await query<MovimientoRow>(
    `SELECT e.id, e.event_date, e.event_type, e.name, e.amount_centavos,
            e.category, e.subcategory, e.is_recurring, e.status, e.account_id, e.metadata,
            e.proyecto_id, pr.nombre AS proyecto_nombre,
            a.name AS account_name
     FROM financial_events e
     LEFT JOIN financial_accounts a ON a.id = e.account_id
     LEFT JOIN proyectos pr ON pr.id = e.proyecto_id
     WHERE e.event_type = $1 AND e.status = 'confirmed'
           AND e.is_forecast = false AND e.forecast_id IS NULL AND e.is_recurring = false
           AND e.event_date >= $2 AND e.event_date <= $3
     ORDER BY e.event_date DESC`,
    [type, from, to]
  );
  return rows.map((r) => ({
    id: r.id,
    event_date: r.event_date,
    event_type: r.event_type as Movimiento["event_type"],
    name: r.name,
    amount: c2pn(r.amount_centavos),
    category: r.category,
    subcategory: r.subcategory,
    proyecto_id: r.proyecto_id,
    proyecto_nombre: r.proyecto_nombre,
    is_recurring: r.is_recurring,
    status: r.status as Movimiento["status"],
    account_id: r.account_id,
    account_name: r.account_name,
    added_by_app: r.metadata?.source === "claudio",
    pair_id: r.metadata?.pair ?? null,
    pair_account_id: r.pair_account_id ?? null,
    // Esta lista es de candidatos a enlazar con un pronóstico: el espejo no
    // pinta ahí, así que no se consulta de más.
    receivable_id: null,
    // Candidatos para enlazar con un pronóstico: ahí no interesa quién debe.
    deudas: [],
    receivable_debtor: null,
    receivable_status: null,
    receivable_amount: null,
  }));
}

/** Cuentas archivadas (no aparecen en los cálculos ni en el listado normal). */
export async function getArchivedAccounts(): Promise<
  Array<{ id: string; name: string; kind: string; institution: string | null; currency: string; balance: number; archived_at: string }>
> {
  const rows = await query<{
    id: string;
    name: string;
    kind: string;
    institution: string | null;
    currency: string;
    balance_centavos: number;
    archived_at: string;
  }>(
    // to_char: archived_at es timestamptz y el driver lo devolvería como Date.
    `SELECT id, name, kind, institution, currency, balance_centavos,
            to_char(archived_at, 'YYYY-MM-DD') AS archived_at
     FROM financial_accounts
     WHERE archived_at IS NOT NULL
     ORDER BY archived_at DESC`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    institution: r.institution,
    currency: r.currency,
    balance: c2p(r.balance_centavos),
    archived_at: r.archived_at,
  }));
}

export async function getAccount(id: string): Promise<FinancialAccount | null> {
  const all = await getFinancialAccounts();
  return all.find((a) => a.id === id) ?? null;
}

// KPIs financieros: vista jurídica (saldos nominales) vs económica (ajustada por
// deuda espejo y por-cobrar), LDC, próximos 7 días e ingresos.
export async function getFinancialKpis(): Promise<FinancialKpis> {
  const [accounts, receivables, incomes] = await Promise.all([
    getFinancialAccounts(),
    getReceivables(),
    getIncomeStreams(),
  ]);

  let activos = 0;
  let pasivos = 0;
  let deuda_espejo = 0;
  let ldc_total = 0;
  let ldc_usada = 0;
  for (const a of accounts) {
    const amount = a.balance_base;
    if (sumaPatrimonio(a.kind)) {
      activos += amount;
    } else {
      pasivos += amount;
      if (a.mirror_holder) deuda_espejo += amount;
      if (a.kind === "credit_card" && a.credit_limit) {
        ldc_total += Number(a.credit_limit) * a.rate_base;
        ldc_usada += amount;
      }
    }
  }

  const por_cobrar_liquido = receivables
    .filter((r) => r.receivable_type === "liquid" && r.status !== "written_off")
    .reduce((s, r) => s + Number(r.amount), 0);

  const mirrorHolders = new Set(
    accounts.filter((a) => a.mirror_holder).map((a) => a.mirror_holder!.trim().toLowerCase())
  );
  const por_cobrar_espejo = receivables
    .filter((r) => r.receivable_type !== "liquid" && r.status !== "written_off")
    .filter(
      (r) =>
        !(mirrorHolders.has(r.debtor_name.trim().toLowerCase()) && /deuda espejo/i.test(r.concept))
    )
    .reduce((s, r) => s + Number(r.amount), 0);

  const activos_economicos = activos + por_cobrar_liquido + por_cobrar_espejo;
  const pasivos_economicos = pasivos - deuda_espejo;

  let ingreso_mensual_total = 0;
  let ingreso_economico_mensual = 0;
  for (const i of incomes) {
    const m = Number(i.amount_monthly ?? 0);
    ingreso_mensual_total += m;
    if (i.income_type !== "reimbursement") ingreso_economico_mensual += m;
  }

  const todayMs = Date.now();
  const horizonMs = todayMs + 7 * 86_400_000;
  let proximos_7d_count = 0;
  let proximos_7d_total = 0;
  for (const a of accounts) {
    if (!a.next_due_date) continue;
    const dueMs = new Date(a.next_due_date).getTime();
    if (dueMs >= todayMs && dueMs <= horizonMs) {
      proximos_7d_count++;
      proximos_7d_total += a.next_due_amount != null ? Number(a.next_due_amount) : Number(a.balance);
    }
  }

  return {
    activos,
    pasivos,
    neto: activos - pasivos,
    por_cobrar_liquido,
    por_cobrar_espejo,
    deuda_espejo,
    activos_economicos,
    pasivos_economicos,
    neto_economico: activos_economicos - pasivos_economicos,
    ldc_total,
    ldc_usada,
    ldc_pct_uso: ldc_total > 0 ? (ldc_usada / ldc_total) * 100 : 0,
    cuentas_count: accounts.filter((a) => esLiquida(a.kind)).length,
    proximos_7d_count,
    proximos_7d_total,
    ingreso_mensual_total,
    ingreso_economico_mensual,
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
    const bal = a.balance_base;
    if (sumaPatrimonio(a.kind)) {
      activos += bal;
    } else {
      pasivos += bal; // deuda (saldo positivo = lo que se debe)
      if (a.kind === "credit_card") {
        ldc_total += (a.credit_limit ?? 0) * a.rate_base;
        ldc_usada += bal;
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

/* ---- Créditos: pagos registrados y cortes cotejados con el banco ---- */

export async function getCreditoDetalle(accountId: string): Promise<CreditoDetalle> {
  const [pagosRows, cortesRows] = await Promise.all([
    query<{
      id: string;
      paid_on: string;
      amount_centavos: number;
      interest_centavos: number;
      principal_centavos: number;
      extras_centavos: number;
      saldo_antes_centavos: number | null;
      desglose: Array<{ label: string; centavos: number }> | null;
      source_account_id: string | null;
      source_name: string | null;
      nota: string | null;
    }>(
      `SELECT p.id, p.paid_on, p.amount_centavos, p.interest_centavos,
              p.principal_centavos, p.extras_centavos, p.saldo_antes_centavos,
              p.desglose, p.source_account_id,
              s.name AS source_name, p.nota
         FROM credit_payments p
         LEFT JOIN financial_accounts s ON s.id = p.source_account_id
        WHERE p.account_id = $1
        ORDER BY p.paid_on DESC, p.created_at DESC`,
      [accountId]
    ),
    query<{
      id: string;
      as_of: string;
      balance_centavos: number;
      payments_made: number | null;
      estimado_centavos: number | null;
      nota: string | null;
    }>(
      `SELECT id, as_of, balance_centavos, payments_made, estimado_centavos, nota
         FROM credit_snapshots
        WHERE account_id = $1
        ORDER BY created_at DESC`,
      [accountId]
    ),
  ]);

  const pagos = pagosRows.map((r) => ({
    id: r.id,
    paid_on: r.paid_on,
    amount: c2p(r.amount_centavos),
    interes: c2p(r.interest_centavos),
    capital: c2p(r.principal_centavos),
    extras: c2p(r.extras_centavos),
    saldo_antes: c2pn(r.saldo_antes_centavos),
    conceptos: (r.desglose ?? []).map((c) => ({
      label: String(c.label),
      monto: c2p(c.centavos),
    })),
    source_account_id: r.source_account_id,
    source_name: r.source_name,
    nota: r.nota,
  }));
  const cortes = cortesRows.map((r) => ({
    id: r.id,
    as_of: r.as_of,
    balance: c2p(r.balance_centavos),
    payments_made: r.payments_made,
    estimado: c2pn(r.estimado_centavos),
    nota: r.nota,
  }));

  return {
    pagos,
    cortes,
    // El pago más reciente define los conceptos que se ofrecen la próxima vez.
    conceptosPrevios: pagos.find((p) => p.conceptos.length > 0)?.conceptos ?? [],
    interesesPagados: pagos.reduce((s, p) => s + p.interes, 0),
    capitalPagado: pagos.reduce((s, p) => s + p.capital, 0),
    extrasPagados: pagos.reduce((s, p) => s + p.extras, 0),
    ultimoCorte: cortes[0] ?? null,
  };
}

/* ---------------------------------------------------------------------------
   Resumen para pagar una tarjeta o un crédito
--------------------------------------------------------------------------- */

export type ResumenPago = {
  id: string;
  name: string;
  kind: string;
  account_mask: string | null;
  /** Lo que se debe hoy. */
  saldo: number;
  currency: string;
  /* Solo tarjetas */
  corte: string | null;
  proximo_corte: string | null;
  limite_pago: string | null;
  /** Saldo con el que cerró el último corte: eso es lo que se factura. */
  saldo_al_corte: number | null;
  /** Mensualidades MSI de esta tarjeta que caen en este periodo. */
  msi_del_periodo: number | null;
  /** Cuánto pagar para no generar intereses. */
  pago_sin_intereses: number | null;
  /* Solo créditos y préstamos */
  mensualidad: number | null;
  proximo_pago: string | null;
};

/** Día `dia` del mes de `base` (o el último, si el mes no llega). */
function diaDelMes(base: Date, dia: number, desplazaMeses = 0): string {
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth() + desplazaMeses;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}

/**
 * Fechas del ciclo de una tarjeta: el último corte (lo que ya se facturó), el
 * siguiente, y la fecha límite de pago, que es el primer día de pago DESPUÉS
 * del último corte — por eso cuando `due_day` es menor que `cut_day` cae en el
 * mes siguiente.
 */
export function ciclosDeTarjeta(hoy: string, cutDay: number | null, dueDay: number | null) {
  if (!cutDay) return { corte: null, proximoCorte: null, limite: null };
  const base = new Date(`${hoy}T00:00:00Z`);
  const esteMes = diaDelMes(base, cutDay);
  const corte = esteMes <= hoy ? esteMes : diaDelMes(base, cutDay, -1);
  const proximoCorte = esteMes > hoy ? esteMes : diaDelMes(base, cutDay, 1);

  let limite: string | null = null;
  if (dueDay) {
    const c = new Date(`${corte}T00:00:00Z`);
    const mismoMes = diaDelMes(c, dueDay);
    limite = mismoMes > corte ? mismoMes : diaDelMes(c, dueDay, 1);
  }
  return { corte, proximoCorte, limite };
}

/**
 * Todo lo que hace falta para pagar una deuda con criterio: cuánto se debe,
 * cuándo corta, hasta cuándo hay para pagar y cuánto evita intereses.
 *
 * El pago sin intereses sale del **saldo con el que cerró el último corte**
 * menos las mensualidades de MSI que todavía no vencen: esas ya tienen su
 * propio calendario y no hay que adelantarlas. Es un cálculo sobre lo que está
 * registrado en Kipu; si no has capturado todos los cargos, no va a cuadrar con
 * el estado de cuenta.
 */
export async function getResumenPagos(): Promise<ResumenPago[]> {
  const [accounts, planes] = await Promise.all([
    getFinancialAccounts(),
    getInstallmentPlans(),
  ]);
  const deudas = accounts.filter((a) => esDeuda(a.kind));
  if (deudas.length === 0) return [];

  const hoy = todayMx();
  // Saldo al corte de cada tarjeta: apertura + cargos − pagos hasta esa fecha.
  const cortes = new Map<string, string>();
  for (const a of deudas) {
    const { corte } = ciclosDeTarjeta(hoy, a.cut_day, a.due_day);
    if (corte) cortes.set(a.id, corte);
  }
  const ids = [...cortes.keys()];
  const saldos = new Map<string, number>();
  if (ids.length > 0) {
    const binds = [ids, ids.map((i) => cortes.get(i))];
    const filas = await query<{ aid: string; delta: number }>(
      `SELECT ct.account_id AS aid,
              SUM(CASE WHEN ct.kind = 'charge' THEN ct.amount_centavos
                       ELSE -ct.amount_centavos END) AS delta
         FROM card_transactions ct
         JOIN financial_accounts a ON a.id = ct.account_id
         JOIN unnest($1::uuid[], $2::date[]) AS f(aid, corte) ON f.aid = ct.account_id
        WHERE ${posteriorAlAncla("ct.txn_date", "ct.created_at")}
          AND ct.txn_date <= f.corte
        GROUP BY ct.account_id`,
      binds
    );
    for (const f of filas) saldos.set(f.aid, Number(f.delta));
    // Lo cargado a la tarjeta desde Egresos también cerró dentro del corte:
    // sin esto, el "pago para no generar intereses" salía corto justo por lo
    // que se captura por ese lado (ver el saldo derivado en
    // `getFinancialAccounts`).
    const filasEv = await query<{ aid: string; delta: number }>(
      `SELECT e.account_id AS aid,
              SUM(CASE WHEN e.event_type = 'outflow' THEN e.amount_centavos
                       ELSE -e.amount_centavos END) AS delta
         FROM financial_events e
         JOIN financial_accounts a ON a.id = e.account_id
         JOIN unnest($1::uuid[], $2::date[]) AS f(aid, corte) ON f.aid = e.account_id
        WHERE a.kind = 'credit_card' AND e.status = 'confirmed' AND e.is_forecast = false
          AND e.event_type IN ('inflow','outflow') AND e.amount_centavos IS NOT NULL
          AND NOT (e.event_type = 'inflow' AND e.receivable_id IS NOT NULL)
          AND ${posteriorAlAncla("e.event_date", "e.created_at")}
          AND e.event_date <= f.corte
        GROUP BY e.account_id`,
      binds
    );
    for (const f of filasEv) saldos.set(f.aid, (saldos.get(f.aid) ?? 0) + Number(f.delta));
  }

  return deudas.map((a) => {
    const { corte, proximoCorte, limite } = ciclosDeTarjeta(hoy, a.cut_day, a.due_day);
    const mios = planes.filter((p) => p.account_id === a.id);
    // Lo que vence este periodo es una mensualidad por plan vivo; el resto no
    // se adelanta.
    const msiPeriodo = mios.reduce(
      (s, p) => s + (p.installments_total > p.installments_paid ? p.monthly_amount : 0),
      0
    );
    const msiFuturo = mios.reduce((s, p) => {
      const restantes = p.installments_total - p.installments_paid;
      return s + Math.max(0, restantes - 1) * p.monthly_amount;
    }, 0);

    let saldoAlCorte: number | null = null;
    let pagoSinIntereses: number | null = null;
    if (corte) {
      const apertura = a.opening_balance ?? 0;
      saldoAlCorte = apertura + (saldos.get(a.id) ?? 0) / 100;
      pagoSinIntereses = Math.max(0, saldoAlCorte - msiFuturo);
    }

    return {
      id: a.id,
      name: a.name,
      kind: a.kind,
      account_mask: a.account_mask,
      saldo: a.balance,
      currency: a.currency,
      corte,
      proximo_corte: proximoCorte,
      limite_pago: limite,
      saldo_al_corte: saldoAlCorte,
      msi_del_periodo: corte ? msiPeriodo : null,
      pago_sin_intereses: pagoSinIntereses,
      mensualidad: a.next_due_amount,
      proximo_pago: a.next_due_date,
    };
  });
}

/* ============================================================
   Enlazar un egreso con un por-cobrar que ya existen
   ============================================================ */

/**
 * Egresos a los que todavía les cabe una deuda.
 *
 * Son los candidatos para enlazar desde Por cobrar: el gasto ya se registró en
 * su momento y solo falta decir que alguien te lo debe.
 *
 * El criterio no es "sin ninguna deuda" sino **"con hueco"**: un gasto se puede
 * repartir entre varias personas, así que después de enlazar al primer deudor
 * sigue siendo candidato por lo que queda. Se van de la lista solo cuando están
 * repartidos del todo.
 *
 * `hueco` viaja a la pantalla para que el selector diga cuánto queda de cada
 * uno en vez de dejar que el usuario elija a ciegas y se lleve un rechazo.
 *
 * Los traspasos quedan fuera: es dinero entre cuentas propias, no se le debe a
 * nadie.
 */
export async function getEgresosSinCobro(): Promise<
  Array<{
    id: string;
    fecha: string;
    nombre: string;
    monto: number;
    cuenta: string | null;
    hueco: number;
    deudores: number;
  }>
> {
  const rows = await query<{
    id: string;
    fecha: string;
    nombre: string;
    amount_centavos: number;
    cuenta: string | null;
    repartido: string;
    deudores: string;
  }>(
    // El total ORIGINAL de cada deuda (lo que falta + lo cobrado), no lo que
    // falta: si no, el hueco crecería solo conforme te van pagando y volverían
    // a aparecer gastos que ya estaban repartidos completos.
    `SELECT e.id, to_char(e.event_date, 'YYYY-MM-DD') AS fecha, e.name AS nombre,
            e.amount_centavos, a.name AS cuenta,
            COALESCE(rep.repartido, 0) AS repartido,
            COALESCE(rep.deudores, 0) AS deudores
       FROM financial_events e
       LEFT JOIN financial_accounts a ON a.id = e.account_id
       LEFT JOIN LATERAL (
         SELECT SUM(o.amount_centavos + COALESCE(ab.total, 0)) AS repartido,
                count(*) AS deudores
           FROM receivables o
           LEFT JOIN LATERAL (
             SELECT SUM(x.amount_centavos) AS total
               FROM financial_events x
              WHERE x.receivable_id = o.id AND x.event_type = 'inflow'
           ) ab ON true
          WHERE o.egreso_id = e.id AND o.archived_at IS NULL
       ) rep ON true
      WHERE e.event_type = 'outflow'
        AND e.is_forecast = false
        AND coalesce(e.category, '') <> 'traspaso'
        AND e.amount_centavos > COALESCE(rep.repartido, 0)
      ORDER BY e.event_date DESC
      LIMIT 100`
  );
  return rows.map((r) => ({
    id: r.id,
    fecha: r.fecha,
    nombre: r.nombre,
    monto: c2p(r.amount_centavos),
    cuenta: r.cuenta,
    hueco: c2p(r.amount_centavos - Number(r.repartido)),
    deudores: Number(r.deudores),
  }));
}

/**
 * Por-cobrar abiertos, para colgarles un ingreso que ya estaba registrado.
 *
 * A diferencia de `getCobrosSinEgreso`, aquí sí entran los que ya tienen gasto
 * detrás: lo que se busca no es emparejar gasto con deuda sino decir de qué
 * deuda era un dinero que ya entró.
 */
export async function getCobrosAbiertos(): Promise<
  Array<{ id: string; deudor: string; concepto: string; monto: number }>
> {
  const rows = await query<{
    id: string;
    debtor_name: string;
    concept: string;
    amount_centavos: number;
  }>(
    `SELECT r.id, r.debtor_name, r.concept, r.amount_centavos
       FROM receivables r
      WHERE r.archived_at IS NULL
        AND r.status NOT IN ('collected', 'written_off')
      ORDER BY r.debtor_name ASC
      LIMIT 100`
  );
  return rows.map((r) => ({
    id: r.id,
    deudor: r.debtor_name,
    concepto: r.concept,
    monto: c2p(r.amount_centavos),
  }));
}

/** Por-cobrar abiertos que todavía no tienen egreso detrás. */
export async function getCobrosSinEgreso(): Promise<
  Array<{ id: string; deudor: string; concepto: string; monto: number }>
> {
  const rows = await query<{
    id: string;
    debtor_name: string;
    concept: string;
    amount_centavos: number;
  }>(
    `SELECT r.id, r.debtor_name, r.concept, r.amount_centavos
       FROM receivables r
      WHERE r.archived_at IS NULL
        AND r.status <> 'collected'
        AND r.egreso_id IS NULL
      ORDER BY r.created_at DESC
      LIMIT 100`
  );
  return rows.map((r) => ({
    id: r.id,
    deudor: r.debtor_name,
    concepto: r.concept,
    monto: c2p(r.amount_centavos),
  }));
}
