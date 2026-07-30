// Migración: cuentas de tipo `bien` (casa, auto, terreno…). Suman al patrimonio
// y no tienen movimientos: su valor se captura y se actualiza a mano.
// Un bien puede ligarse al crédito que lo financia, para ver el capital propio
// (valor − deuda).
// Idempotente.
//   node scripts/migrate-bienes.mjs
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

await c.query(`ALTER TABLE financial_accounts DROP CONSTRAINT IF EXISTS financial_accounts_kind_check`);
await c.query(
  `ALTER TABLE financial_accounts
     ADD CONSTRAINT financial_accounts_kind_check
     CHECK (kind IN ('debit','cash','credit_card','credito','prestamo','investment','bien'))`
);
// Crédito que financia el bien (hipotecario ↔ casa, automotriz ↔ auto).
await c.query(
  `ALTER TABLE financial_accounts
     ADD COLUMN IF NOT EXISTS bien_credito_id UUID REFERENCES financial_accounts(id) ON DELETE SET NULL`
);

console.log("Bienes listos ✅");
await c.end();
