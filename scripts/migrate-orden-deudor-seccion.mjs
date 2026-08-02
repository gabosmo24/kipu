// Migración: el orden de los deudores es por sección, no uno solo.
//
// Por cobrar los muestra separados por tipo (espejo, préstamo, proyecto) y
// ahora también todos juntos. La misma persona puede salir en varias, y con un
// solo `orden` acomodarla en una la movía en las demás.
//
// Idempotente.
//   node scripts/migrate-orden-deudor-seccion.mjs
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

const UID = `NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

// `seccion` es el tipo de por-cobrar, o 'todos' cuando se ven juntos. El
// deudor se identifica por su nombre, igual que en `deudores`.
await c.query(`
  CREATE TABLE IF NOT EXISTS deudor_orden (
    usuario_id UUID NOT NULL DEFAULT ${UID},
    seccion    TEXT NOT NULL,
    nombre     TEXT NOT NULL,
    orden      INTEGER NOT NULL,
    PRIMARY KEY (usuario_id, seccion, nombre)
  )
`);
await c.query(`ALTER TABLE deudor_orden ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE deudor_orden FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON deudor_orden`);
await c.query(
  `CREATE POLICY aislamiento ON deudor_orden
     USING (usuario_id = ${UID})
     WITH CHECK (usuario_id = ${UID})`
);

// El orden único de antes ya no significa nada: lo reemplaza la tabla de
// arriba. Se quita para no dejar una columna que nadie lee.
await c.query(`ALTER TABLE deudores DROP COLUMN IF EXISTS orden`);

console.log("✓ deudor_orden lista");
await c.end();
