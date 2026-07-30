// Datos demo para visualizar todos los módulos de Finanzas.
//   node scripts/seed-demo.mjs
// Borra SOLO datos de finanzas (no toca pendientes) y siembra un set realista.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();

// Fija el contexto del usuario demo para RLS (las tablas tienen usuario_id + RLS).
const demo = await c.query(`SELECT id FROM usuarios WHERE usuario = 'gabo2495'`);
if (demo.rows.length === 0) {
  console.error("Falta el usuario demo. Corre primero: node scripts/setup-auth.mjs");
  process.exit(1);
}
await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [demo.rows[0].id]);

// Limpieza (respeta pendientes)
for (const t of [
  "card_transactions",
  "financial_events",
  "installment_plans",
  "recurring_items",
  "income_streams",
  "receivables",
  "goals",
  "budgets",
  "financial_accounts",
  "agenda_eventos",
  "subcategories",
  "tareas",
  "proyectos",
]) {
  await c.query(`DELETE FROM ${t}`).catch(() => {});
}

const p = (pesos) => Math.round(pesos * 100); // pesos -> centavos

// --- Cuentas ---
async function acc(fields) {
  const cols = Object.keys(fields);
  const vals = cols.map((_, i) => `$${i + 1}`);
  const r = await c.query(
    `INSERT INTO financial_accounts (${cols.join(",")}) VALUES (${vals.join(",")}) RETURNING id`,
    Object.values(fields)
  );
  return r.rows[0].id;
}

const bbva = await acc({
  entity: "personal", kind: "debit", name: "BBVA Nómina", institution: "BBVA",
  balance_centavos: p(25000), opening_balance_centavos: p(25000), opening_date: "2026-07-01",
});
const sant = await acc({
  entity: "personal", kind: "debit", name: "Santander", institution: "Santander",
  balance_centavos: p(8000), opening_balance_centavos: p(8000), opening_date: "2026-07-01",
});
await acc({
  entity: "personal", kind: "debit", name: "Chase USD", institution: "Chase",
  currency: "USD", fx_rate: 17, balance_centavos: p(1500),
  opening_balance_centavos: p(1500), opening_date: "2026-07-01",
});
await acc({
  entity: "personal", kind: "investment", name: "GBM Inversión", institution: "GBM",
  balance_centavos: p(50000), opening_balance_centavos: p(50000), opening_date: "2026-07-01",
});
const amex = await acc({
  entity: "personal", kind: "credit_card", name: "Amex Gold", institution: "Amex",
  balance_centavos: p(12000), credit_limit_centavos: p(60000), cut_day: 6, due_day: 26,
  next_due_date: "2026-08-26", next_due_amount_centavos: p(4000),
});
const azul = await acc({
  entity: "personal", kind: "credit_card", name: "BBVA Azul", institution: "BBVA",
  balance_centavos: p(8000), credit_limit_centavos: p(40000), cut_day: 15, due_day: 5,
  next_due_date: "2026-08-05", next_due_amount_centavos: p(3000),
});
await acc({
  entity: "personal", kind: "credito", credit_type: "automotriz", name: "Crédito Auto", institution: "BBVA",
  balance_centavos: p(120000), due_day: 10, next_due_date: "2026-08-10",
  next_due_amount_centavos: p(6500), installment_amount_centavos: p(6500),
  installments_total: 48, installments_paid: 12,
});

// --- Ingresos (catálogo) ---
for (const i of [
  { name: "Nómina GFC", income_type: "fixed", amount_monthly_centavos: p(35000), source: "GFC" },
  { name: "Koma (freelance)", income_type: "variable", amount_monthly_centavos: p(15000), source: "Koma" },
  { name: "Reembolsos gastos", income_type: "reimbursement", amount_monthly_centavos: null, source: "GFC" },
]) {
  await c.query(
    `INSERT INTO income_streams (name,income_type,amount_monthly_centavos,source) VALUES ($1,$2,$3,$4)`,
    [i.name, i.income_type, i.amount_monthly_centavos, i.source]
  );
}

// --- Recurrentes ---
for (const r of [
  { name: "Nómina GFC", category: "salario", flow: "inflow", amount: 17500, cadence: "biweekly", d1: 15, d2: 30 },
  { name: "Internet Totalplay", category: "servicios", flow: "outflow", amount: 600, cadence: "monthly", d1: 5, d2: null },
  { name: "Spotify + Netflix", category: "suscripciones", flow: "outflow", amount: 400, cadence: "monthly", d1: 10, d2: null },
  { name: "Gimnasio", category: "ocio", flow: "outflow", amount: 800, cadence: "monthly", d1: 1, d2: null },
]) {
  await c.query(
    `INSERT INTO recurring_items (name,category,flow,amount_centavos,cadence,day_of_month,day_of_month_2) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [r.name, r.category, r.flow, p(r.amount), r.cadence, r.d1, r.d2]
  );
}

// --- MSI ---
for (const m of [
  { account_id: amex, plan_name: "iPhone 15 Pro", merchant: "Apple", total: 24000, total_n: 12, paid: 3, monthly: 2000 },
  { account_id: azul, plan_name: "Muebles sala", merchant: "Liverpool", total: 18000, total_n: 18, paid: 5, monthly: 1000 },
]) {
  await c.query(
    `INSERT INTO installment_plans (account_id,plan_name,merchant,total_balance_centavos,installments_total,installments_paid,monthly_amount_centavos) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [m.account_id, m.plan_name, m.merchant, p(m.total), m.total_n, m.paid, p(m.monthly)]
  );
}

// --- Cargos de tarjeta (ciclo en curso) ---
for (const t of [
  { account_id: amex, txn_date: "2026-07-20", amount: 1500, category: "comida", merchant: "Restaurante" },
  { account_id: amex, txn_date: "2026-07-24", amount: 900, category: "transporte", merchant: "Uber" },
  { account_id: azul, txn_date: "2026-07-18", amount: 2500, category: "comida", merchant: "Súper" },
]) {
  await c.query(
    `INSERT INTO card_transactions (account_id,txn_date,kind,amount_centavos,category,merchant) VALUES ($1,$2,'charge',$3,$4,$5)`,
    [t.account_id, t.txn_date, p(t.amount), t.category, t.merchant]
  );
}

// --- Movimientos confirmados (julio) ---
const ev = (date, type, name, amount, cat, aid) =>
  c.query(
    `INSERT INTO financial_events (event_date,event_type,name,amount_centavos,account_id,status,category,metadata) VALUES ($1,$2,$3,$4,$5,'confirmed',$6,'{"source":"claudio"}'::jsonb)`,
    [date, type, name, p(amount), aid, cat]
  );
await ev("2026-07-10", "inflow", "Pago Koma proyecto", 12000, "freelance", bbva);
await ev("2026-07-15", "inflow", "Nómina 1ª quincena", 17500, "salario", bbva);
await ev("2026-07-16", "outflow", "Súper Costco", 1800, "comida", bbva);
await ev("2026-07-18", "outflow", "Gasolina", 900, "transporte", bbva);
await ev("2026-07-22", "outflow", "Farmacia San Pablo", 450, "salud", sant);
await ev("2026-07-25", "outflow", "Cena aniversario", 1300, "ocio", bbva);

// --- Plantillas recurrentes (para el flujo) ---
await c.query(
  `INSERT INTO financial_events (event_date,event_type,name,amount_centavos,is_recurring,status,category) VALUES ('2026-07-01','outflow','Renta departamento',$1,true,'expected','vivienda')`,
  [p(9000)]
);

// --- Presupuesto (mes 2026-07) ---
for (const b of [
  { category: "comida", monthly: 4000, spend_class: "variable" },
  { category: "transporte", monthly: 1500, spend_class: "variable" },
  { category: "ocio", monthly: 2000, spend_class: "discrecional" },
  { category: "suscripciones", monthly: 1000, spend_class: "fijo" },
  { category: "vivienda", monthly: 9000, spend_class: "fijo" },
]) {
  await c.query(
    `INSERT INTO budgets (month,category,monthly_centavos,spend_class) VALUES ('2026-07',$1,$2,$3)`,
    [b.category, p(b.monthly), b.spend_class]
  );
}

// --- Objetivos ---
for (const g of [
  { name: "Fondo de emergencia", goal_type: "fondo_emergencia", target: 100000, baseline: 50000 },
  { name: "Liquidar tarjetas", goal_type: "pagar_deuda", target: 0, baseline: 20000 },
]) {
  await c.query(
    `INSERT INTO goals (name,goal_type,target_centavos,baseline_centavos) VALUES ($1,$2,$3,$4)`,
    [g.name, g.goal_type, p(g.target), p(g.baseline)]
  );
}

// --- Por cobrar ---
for (const rc of [
  { debtor: "Juan Pérez", concept: "Préstamo personal", amount: 5000, type: "liquid" },
  { debtor: "Koma", concept: "Factura pendiente", amount: 12000, type: "liquid" },
]) {
  await c.query(
    `INSERT INTO receivables (debtor_name,concept,amount_centavos,receivable_type,status) VALUES ($1,$2,$3,$4,'open')`,
    [rc.debtor, rc.concept, p(rc.amount), rc.type]
  );
}

// --- Subcategorías (ejemplo de desglose) ---
for (const s of [
  { id: "comida-super", category: "comida", label: "Súper" },
  { id: "comida-restaurantes", category: "comida", label: "Restaurantes" },
]) {
  await c.query(`INSERT INTO subcategories (id,category,label) VALUES ($1,$2,$3)`, [s.id, s.category, s.label]);
}
await c.query(`UPDATE card_transactions SET subcategory='comida-super' WHERE merchant='Súper'`);

// --- Agenda ---
for (const ev of [
  { titulo: "Junta Koma", fecha: "2026-07-28", hora: "16:30", lugar: "Oficina" },
  { titulo: "Dentista", fecha: "2026-07-30", hora: "10:00", lugar: "Polanco" },
  { titulo: "Cumple mamá", fecha: "2026-08-05", hora: null, lugar: null },
  { titulo: "Pago de predial", fecha: "2026-08-12", hora: null, lugar: null },
]) {
  await c.query(
    `INSERT INTO agenda_eventos (titulo,fecha,hora,lugar) VALUES ($1,$2,$3,$4)`,
    [ev.titulo, ev.fecha, ev.hora, ev.lugar]
  );
}

// --- Proyectos + tareas ---
{
  const pr = (
    await c.query(`INSERT INTO proyectos (nombre,color) VALUES ('Casa nueva','#2563ff') RETURNING id`)
  ).rows[0].id;
  const t = (
    await c.query(
      `INSERT INTO tareas (titulo,proyecto_id,prioridad,fecha_limite) VALUES ('Cotizar mudanza',$1,'alta','2026-08-01') RETURNING id`,
      [pr]
    )
  ).rows[0].id;
  await c.query(
    `INSERT INTO tareas (titulo,proyecto_id,tarea_padre_id) VALUES ('Pedir 3 presupuestos',$1,$2),('Reservar fecha',$1,$2)`,
    [pr, t]
  );
  await c.query(`INSERT INTO tareas (titulo,prioridad) VALUES ('Comprar despensa','media'),('Renovar licencia','baja')`);
}

const n = async (t) => (await c.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n;
console.log("Demo sembrado:");
for (const t of ["financial_accounts", "income_streams", "recurring_items", "installment_plans", "card_transactions", "financial_events", "budgets"]) {
  console.log(`  ${t}: ${await n(t)}`);
}
await c.end();
