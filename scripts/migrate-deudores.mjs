// Migración: catálogo de deudores (para autocompletar "¿Quién te debe?").
// Se llena solo, con cada por-cobrar que registras. Idempotente.
//   node scripts/migrate-deudores.mjs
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

await c.query(`
  CREATE TABLE IF NOT EXISTS deudores (
    usuario_id UUID NOT NULL DEFAULT ${UID_DEFAULT},
    nombre     TEXT NOT NULL,
    usos       INTEGER NOT NULL DEFAULT 1,
    ultimo_uso TIMESTAMPTZ NOT NULL DEFAULT now(),
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, nombre)
  )
`);
await c.query(`ALTER TABLE deudores ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE deudores FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON deudores`);
await c.query(
  `CREATE POLICY aislamiento ON deudores
     USING (usuario_id = ${UID_DEFAULT})
     WITH CHECK (usuario_id = ${UID_DEFAULT})`
);

// Semilla con los deudores que ya existen en por-cobrar, usuario por usuario.
const usuarios = await c.query(`SELECT id, usuario FROM usuarios`);
for (const u of usuarios.rows) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  const r = await c.query(`
    INSERT INTO deudores (nombre, usos)
    SELECT btrim(debtor_name), count(*)::int FROM receivables
    WHERE btrim(debtor_name) <> '' GROUP BY btrim(debtor_name)
    ON CONFLICT (usuario_id, nombre) DO NOTHING
  `);
  if (r.rowCount) console.log(`• ${u.usuario}: ${r.rowCount} deudor(es) importado(s)`);
}

console.log("deudores lista ✅");
await c.end();
