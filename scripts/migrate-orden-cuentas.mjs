// Migración: el usuario puede acomodar sus tarjetas arrastrándolas.
// Idempotente.
//   node scripts/migrate-orden-cuentas.mjs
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

// NULL = "nunca lo he acomodado", y entonces manda el orden de siempre (saldo
// de mayor a menor). Así las cuentas que ya existen no necesitan que se les
// invente una posición.
await c.query(`ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS orden INTEGER`);

// El orden se lee en cada listado de cuentas, junto con kind.
await c.query(
  `CREATE INDEX IF NOT EXISTS idx_accounts_orden ON financial_accounts (kind, orden)`
);

console.log("✓ financial_accounts.orden lista");
await c.end();
