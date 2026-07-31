// Setup de autenticación + multiusuario (RLS). Idempotente.
//   node scripts/setup-auth.mjs
// - Crea la tabla usuarios y el usuario demo (Gabriel S. / gabo2495 / 12345).
// - Agrega usuario_id + Row-Level Security a todas las tablas de datos.
// - Rellena las filas existentes con el usuario demo.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import crypto from "node:crypto";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  const raw = readFileSync(join(root, ".env.local"), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${h}`;
}

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();

// 1) Tabla de usuarios
await c.query(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre     TEXT NOT NULL,
    usuario    TEXT NOT NULL UNIQUE,
    pass_hash  TEXT NOT NULL,
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);

// 1b) Preferencias y plan en usuarios
await c.query(`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS moneda_base TEXT NOT NULL DEFAULT 'MXN'`);
await c.query(
  `ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS modulos JSONB NOT NULL DEFAULT '["finanzas","agenda","pendientes","calendario"]'::jsonb`
);
await c.query(`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free'`);

// Nombre de usuario sin distinguir mayúsculas: no pueden existir "Gabo" y
// "gabo" como dos cuentas. El login busca por `lower(usuario)`, así que este
// índice además es el que usa esa consulta.
await c.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS usuarios_usuario_lower_uidx ON usuarios (lower(usuario))`
);

// 2) Usuario demo (no pisa el hash si ya existe)
const demo = await c.query(
  `INSERT INTO usuarios (nombre, usuario, pass_hash) VALUES ($1,$2,$3)
   ON CONFLICT (usuario) DO NOTHING RETURNING id`,
  ["Gabriel S.", "gabo2495", hashPassword("12345")]
);
const demoId =
  demo.rows[0]?.id ??
  (await c.query(`SELECT id FROM usuarios WHERE usuario='gabo2495'`)).rows[0].id;
console.log("Usuario demo:", demoId);

// 3) usuario_id + RLS en cada tabla de datos
const TABLES = [
  "pendientes",
  "agenda_eventos",
  "financial_accounts",
  "receivables",
  "installment_plans",
  "income_streams",
  "financial_events",
  "budgets",
  "subcategories",
  "recurring_items",
  "card_transactions",
  "goals",
  "credit_snapshots",
  "credit_payments",
];

for (const t of TABLES) {
  await c.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS usuario_id UUID`);
  await c.query(`UPDATE ${t} SET usuario_id = $1 WHERE usuario_id IS NULL`, [demoId]);
  await c.query(`ALTER TABLE ${t} ALTER COLUMN usuario_id SET NOT NULL`);
  await c.query(
    `ALTER TABLE ${t} ALTER COLUMN usuario_id SET DEFAULT NULLIF(current_setting('app.usuario_id', true), '')::uuid`
  );
  // RLS: cada quien ve/escribe solo lo suyo.
  await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
  await c.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
  await c.query(`DROP POLICY IF EXISTS aislamiento ON ${t}`);
  await c.query(
    `CREATE POLICY aislamiento ON ${t}
       USING (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid)
       WITH CHECK (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid)`
  );
}

// 4) PKs que deben incluir usuario_id (para no colisionar entre usuarios)
await c.query(`ALTER TABLE budgets DROP CONSTRAINT IF EXISTS budgets_pkey`);
await c.query(
  `ALTER TABLE budgets ADD PRIMARY KEY (usuario_id, month, category, subcategory, scenario)`
);
await c.query(`ALTER TABLE subcategories DROP CONSTRAINT IF EXISTS subcategories_pkey`);
await c.query(`ALTER TABLE subcategories ADD PRIMARY KEY (usuario_id, id)`);

console.log("Auth + RLS aplicado ✅");
await c.end();
