// Migración: el tipo "loan" se parte en `credito` (institución, con tabla de
// amortización) y `prestamo` (informal: alguien te prestó, abonos libres).
//
// El saldo de un crédito ya no se calcula solo con la fórmula: se ancla al
// último corte cotejado con el banco (`credit_snapshots`) y de ahí se amortiza
// con los pagos registrados (`credit_payments`), cada uno desglosado en
// interés, capital y otros conceptos (seguros/comisión).
//
// Idempotente.
//   node scripts/migrate-creditos.mjs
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

const UID_DEFAULT = `NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

// 1) loan -> credito (el check se abre antes de tocar las filas).
//    NO FORCE mientras dura la migración: el dueño (kipu_app) necesita ver las
//    filas de todos los usuarios, si no la UPDATE no toca nada y el CHECK falla.
await c.query(`ALTER TABLE financial_accounts DROP CONSTRAINT IF EXISTS financial_accounts_kind_check`);
await c.query(`ALTER TABLE financial_accounts NO FORCE ROW LEVEL SECURITY`);
const movidas = await c.query(`UPDATE financial_accounts SET kind='credito' WHERE kind='loan'`);
await c.query(
  `ALTER TABLE financial_accounts
     ADD CONSTRAINT financial_accounts_kind_check
     CHECK (kind IN ('debit','cash','credit_card','credito','prestamo','investment'))`
);
if (movidas.rowCount) console.log(`Cuentas loan -> credito: ${movidas.rowCount}`);

// 2) Datos del crédito.
//    Se reutilizan las columnas que ya existían con este significado:
//      total_principal_centavos    monto original
//      interest_rate_tia           tasa de interés anual (%)
//      installments_total          plazo en meses
//      installments_paid           pagos hechos
//      installment_amount_centavos mensualidad
//      due_day / next_due_date     día y fecha del próximo pago
await c.query(`
  ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS credit_type TEXT
`);
await c.query(`ALTER TABLE financial_accounts DROP CONSTRAINT IF EXISTS financial_accounts_credit_type_check`);
await c.query(
  `ALTER TABLE financial_accounts
     ADD CONSTRAINT financial_accounts_credit_type_check
     CHECK (credit_type IS NULL OR credit_type IN
       ('personal','nomina','automotriz','hipotecario','empresarial','otro'))`
);
// Parte de la mensualidad que no baja la deuda (seguros, comisión de manejo).
await c.query(
  `ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS payment_extras_centavos BIGINT`
);
// Créditos de tasa variable con mensualidad creciente (hipotecarios en MX):
// la tasa se actualiza cuando el banco la mueve y el pago sube cada año, así
// que la proyección tiene que contemplar ese crecimiento.
await c.query(
  `ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS rate_variable BOOLEAN NOT NULL DEFAULT FALSE`
);
await c.query(
  `ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS payment_growth_pct NUMERIC`
);

// Tipo de crédito por el nombre, solo para las cuentas que ya existían.
const inferido = await c.query(`
  UPDATE financial_accounts
     SET credit_type = CASE
           WHEN name ILIKE '%hipotec%' THEN 'hipotecario'
           WHEN name ILIKE '%auto%' THEN 'automotriz'
           WHEN name ILIKE '%nómina%' OR name ILIKE '%nomina%' THEN 'nomina'
           WHEN name ILIKE '%empres%' THEN 'empresarial'
           ELSE 'personal'
         END
   WHERE kind = 'credito' AND credit_type IS NULL
`);
if (inferido.rowCount) console.log(`Tipo de crédito inferido en ${inferido.rowCount} cuenta(s).`);
await c.query(`ALTER TABLE financial_accounts FORCE ROW LEVEL SECURITY`);

// 3) Cortes cotejados con el banco. El saldo del crédito se ancla aquí.
await c.query(`
  CREATE TABLE IF NOT EXISTS credit_snapshots (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id       UUID NOT NULL DEFAULT ${UID_DEFAULT},
    account_id       UUID NOT NULL REFERENCES financial_accounts(id) ON DELETE CASCADE,
    as_of            DATE NOT NULL,
    balance_centavos BIGINT NOT NULL,
    payments_made    INTEGER,
    estimado_centavos BIGINT,           -- lo que Kipu calculaba en ese momento
    nota             TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS credit_snapshots_cuenta_idx ON credit_snapshots (account_id, as_of DESC)`
);

// 4) Pagos del crédito, con su desglose.
await c.query(`
  CREATE TABLE IF NOT EXISTS credit_payments (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id         UUID NOT NULL DEFAULT ${UID_DEFAULT},
    account_id         UUID NOT NULL REFERENCES financial_accounts(id) ON DELETE CASCADE,
    paid_on            DATE NOT NULL,
    amount_centavos    BIGINT NOT NULL,
    interest_centavos  BIGINT NOT NULL DEFAULT 0,
    principal_centavos BIGINT NOT NULL DEFAULT 0,
    extras_centavos    BIGINT NOT NULL DEFAULT 0,
    saldo_antes_centavos BIGINT,
    source_account_id  UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,
    event_id           UUID REFERENCES financial_events(id) ON DELETE SET NULL,
    nota               TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS credit_payments_cuenta_idx ON credit_payments (account_id, paid_on DESC)`
);
// Tasa con la que se calculó el interés de ESE pago (la tasa puede cambiar).
await c.query(
  `ALTER TABLE credit_payments ADD COLUMN IF NOT EXISTS rate_annual_used NUMERIC`
);
// Desglose tal como lo trae el estado de cuenta: los conceptos extra con su
// nombre ([{ label, centavos }]). Capital e intereses viven en sus columnas.
// Estos conceptos son la plantilla del siguiente pago.
await c.query(
  `ALTER TABLE credit_payments ADD COLUMN IF NOT EXISTS desglose JSONB`
);

// 5) RLS: cada quien ve solo lo suyo.
for (const t of ["credit_snapshots", "credit_payments"]) {
  await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
  await c.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
  await c.query(`DROP POLICY IF EXISTS aislamiento ON ${t}`);
  await c.query(
    `CREATE POLICY aislamiento ON ${t}
       USING (usuario_id = ${UID_DEFAULT})
       WITH CHECK (usuario_id = ${UID_DEFAULT})`
  );
}

console.log("Créditos y préstamos listos ✅");
await c.end();
