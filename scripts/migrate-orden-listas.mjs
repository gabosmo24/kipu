// Migración: acomodar arrastrando también los pendientes, los por cobrar y a
// los deudores.
// Idempotente.
//   node scripts/migrate-orden-listas.mjs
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

// NULL = "nunca lo he acomodado", y entonces manda el orden de siempre. Así lo
// que ya existe no necesita que se le invente una posición.
await c.query(`ALTER TABLE tareas ADD COLUMN IF NOT EXISTS orden INTEGER`);
await c.query(`ALTER TABLE receivables ADD COLUMN IF NOT EXISTS orden INTEGER`);
await c.query(`ALTER TABLE deudores ADD COLUMN IF NOT EXISTS orden INTEGER`);

console.log("✓ orden en tareas, receivables y deudores");
await c.end();
