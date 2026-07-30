// Migración: frentes propios (Persona / Empresa / los que agregue el usuario),
// cuentas de efectivo y forma de pago en los recurrentes. Idempotente.
//   node scripts/migrate-frentes.mjs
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

// 1) Efectivo como tipo de cuenta
await c.query(`ALTER TABLE financial_accounts DROP CONSTRAINT IF EXISTS financial_accounts_kind_check`);
await c.query(
  `ALTER TABLE financial_accounts
     ADD CONSTRAINT financial_accounts_kind_check
     CHECK (kind IN ('debit','cash','credit_card','credito','prestamo','investment'))`
);
console.log("• cuentas: tipo 'cash' permitido");

// 2) Frentes libres: el catálogo fijo pasa a ser una tabla del usuario
await c.query(`ALTER TABLE financial_accounts DROP CONSTRAINT IF EXISTS financial_accounts_entity_check`);
await c.query(`
  CREATE TABLE IF NOT EXISTS frentes (
    usuario_id UUID NOT NULL DEFAULT ${UID_DEFAULT},
    key        TEXT NOT NULL,
    label      TEXT NOT NULL,
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, key)
  )
`);
await c.query(`ALTER TABLE frentes ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE frentes FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON frentes`);
await c.query(
  `CREATE POLICY aislamiento ON frentes
     USING (usuario_id = ${UID_DEFAULT})
     WITH CHECK (usuario_id = ${UID_DEFAULT})`
);

// 3) Forma de pago / cuenta destino en recurrentes
await c.query(
  `ALTER TABLE recurring_items
     ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES financial_accounts(id) ON DELETE SET NULL`
);
console.log("• recurrentes: columna account_id lista");

// 4) Los frentes base son 'personal' y 'empresa'; el resto se guarda como
//    frente propio para no perder la etiqueta.
const VIEJOS = { koma: "Koma", propaily: "Propaily", norlna: "Nórlna", gfc: "GFC" };
const usuarios = await c.query(`SELECT id, usuario FROM usuarios`);
for (const u of usuarios.rows) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  const r = await c.query(`UPDATE financial_accounts SET entity='personal' WHERE entity='persona'`);
  if (r.rowCount) console.log(`• ${u.usuario}: ${r.rowCount} cuenta(s) persona -> personal`);
  for (const [key, label] of Object.entries(VIEJOS)) {
    const usadas = await c.query(`SELECT 1 FROM financial_accounts WHERE entity=$1 LIMIT 1`, [key]);
    if (usadas.rowCount) {
      await c.query(
        `INSERT INTO frentes (key, label) VALUES ($1,$2) ON CONFLICT (usuario_id, key) DO NOTHING`,
        [key, label]
      );
      console.log(`• ${u.usuario}: frente "${label}" conservado`);
    }
  }
}

console.log("Frentes + efectivo listos ✅");
await c.end();
