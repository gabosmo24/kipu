// Migración: categorías "tita"/"daniela" fuera, categoría "espejo" adentro; y
// por-cobrar a meses (installments_total / installments_paid). Idempotente.
//   node scripts/migrate-espejo.mjs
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

// 1) Cobro a meses en por-cobrar
await c.query(`
  ALTER TABLE receivables
    ADD COLUMN IF NOT EXISTS installments_total INTEGER,
    ADD COLUMN IF NOT EXISTS installments_paid  INTEGER NOT NULL DEFAULT 0
`);
console.log("• receivables: columnas de meses listas");

// 2) Categorías viejas -> nuevas. 'tita' era el espejo; 'daniela' era gasto de
//    hogar. Se aplica en todas las tablas que guardan `category`. Las tablas
//    tienen RLS forzado, así que hay que recorrer usuario por usuario.
const MAP = { tita: "espejo", daniela: "hogar" };
const TABLAS = ["financial_events", "card_transactions", "budgets", "income_streams", "subcategories"];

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

await c.end();
console.log("Listo.");
