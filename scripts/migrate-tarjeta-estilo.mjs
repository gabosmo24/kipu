// Migración: las cuentas de débito y las tarjetas se pintan como plástico, con
// un degradado de dos tonos que el usuario puede elegir.
// Idempotente.
//   node scripts/migrate-tarjeta-estilo.mjs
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

// Dos tonos en hex. NULL = el degradado por defecto del tipo de cuenta, así que
// no hace falta rellenar nada para las cuentas que ya existen.
await c.query(`ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS color_a TEXT`);
await c.query(`ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS color_b TEXT`);

// Acabado metálico: la línea de luz y el destello al pasar el cursor. Va en
// TRUE para todas porque así se venían viendo; quien lo quiera liso lo apaga.
await c.query(
  `ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS metalico BOOLEAN NOT NULL DEFAULT TRUE`
);

console.log("Estilo de tarjeta listo ✅");
await c.end();
