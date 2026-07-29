// Migración: categorías propias del usuario (filas extra en Presupuesto que se
// reflejan en Flujo, Movimientos y el comparativo). Idempotente.
//   node scripts/migrate-categorias.mjs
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
  CREATE TABLE IF NOT EXISTS categorias_usuario (
    usuario_id  UUID NOT NULL DEFAULT ${UID_DEFAULT},
    key         TEXT NOT NULL,
    label       TEXT NOT NULL,
    grupo       TEXT NOT NULL,
    tone        TEXT NOT NULL DEFAULT 'out' CHECK (tone IN ('in','out')),
    sort        INTEGER NOT NULL DEFAULT 0,
    oculta      BOOLEAN NOT NULL DEFAULT false,
    archived_at TIMESTAMPTZ,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, key)
  )
`);
// Fila con oculta=true = categoría base que el usuario quitó de sus listas.
await c.query(`ALTER TABLE categorias_usuario ADD COLUMN IF NOT EXISTS oculta BOOLEAN NOT NULL DEFAULT false`);
await c.query(`ALTER TABLE categorias_usuario ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE categorias_usuario FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON categorias_usuario`);
await c.query(
  `CREATE POLICY aislamiento ON categorias_usuario
     USING (usuario_id = ${UID_DEFAULT})
     WITH CHECK (usuario_id = ${UID_DEFAULT})`
);

console.log("categorias_usuario lista ✅");
await c.end();
