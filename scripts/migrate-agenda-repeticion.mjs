// Migración: las repeticiones de la agenda ahora se expanden, así que
// necesitan hasta cuándo repetirse y qué días saltarse.
// Idempotente.
//   node scripts/migrate-agenda-repeticion.mjs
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

const COLUMNAS = [
  // última fecha en la que se repite; NULL = sin fin
  `repetir_hasta DATE`,
  // ocurrencias que el usuario quitó una por una (no tocan al resto de la serie)
  `repetir_excepciones DATE[]`,
];

for (const def of COLUMNAS) {
  await c.query(`ALTER TABLE agenda_eventos ADD COLUMN IF NOT EXISTS ${def}`);
}

console.log("agenda_eventos: repeticiones con fin y excepciones ✅");
await c.end();
