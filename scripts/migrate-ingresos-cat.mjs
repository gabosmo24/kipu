// Migración: categorías de ingreso 'salario' -> 'sueldo' y 'freelance' ->
// 'honorarios'. Idempotente.
//   node scripts/migrate-ingresos-cat.mjs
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

const MAP = { salario: "sueldo", freelance: "honorarios" };
const TABLAS = ["financial_events", "card_transactions", "budgets", "recurring_items", "subcategories", "goals"];

const conCategory = [];
for (const tabla of TABLAS) {
  const existe = await c.query(`SELECT to_regclass($1) AS t`, [tabla]);
  if (!existe.rows[0].t) continue;
  const col = await c.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name=$1 AND column_name='category'`,
    [tabla]
  );
  if (col.rowCount > 0) conCategory.push(tabla);
}

const usuarios = await c.query(`SELECT id, usuario FROM usuarios`);
for (const u of usuarios.rows) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  for (const tabla of conCategory) {
    for (const [viejo, nuevo] of Object.entries(MAP)) {
      const r = await c.query(`UPDATE ${tabla} SET category=$1 WHERE category=$2`, [nuevo, viejo]);
      if (r.rowCount) console.log(`• ${u.usuario}/${tabla}: ${r.rowCount} fila(s) ${viejo} -> ${nuevo}`);
    }
  }
}

console.log("Categorías de ingreso listas ✅");
await c.end();
