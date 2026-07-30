// Migración: historial de alertas. Hasta ahora los avisos se calculaban al
// vuelo y se perdían; esta tabla los guarda para poder verlos después y
// marcarlos como leídos.
// Idempotente.
//   node scripts/migrate-alertas.mjs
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

const UID_DEFAULT = `NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();

await c.query(`
  CREATE TABLE IF NOT EXISTS alertas (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id UUID NOT NULL DEFAULT ${UID_DEFAULT},
    -- Identidad de la alerta ("evento:34:2026-07-30"). Evita duplicarla cada
    -- vez que se vuelve a generar.
    clave      TEXT NOT NULL,
    tipo       TEXT NOT NULL CHECK (tipo IN ('evento','recordatorio','pago','pendiente','cobro')),
    titulo     TEXT NOT NULL,
    detalle    TEXT,
    url        TEXT,
    -- Momento al que se refiere (la hora del evento, el día del pago…).
    ocurre_en  TIMESTAMPTZ NOT NULL,
    creada_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
    leida_en   TIMESTAMPTZ
  )
`);

await c.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS alertas_clave_idx ON alertas (usuario_id, clave)`
);
// Para la lista (lo más reciente primero) y para contar las no leídas.
await c.query(
  `CREATE INDEX IF NOT EXISTS alertas_recientes_idx ON alertas (usuario_id, ocurre_en DESC)`
);
await c.query(
  `CREATE INDEX IF NOT EXISTS alertas_no_leidas_idx ON alertas (usuario_id) WHERE leida_en IS NULL`
);

await c.query(`ALTER TABLE alertas ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE alertas FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON alertas`);
await c.query(
  `CREATE POLICY aislamiento ON alertas
     USING (usuario_id = ${UID_DEFAULT})
     WITH CHECK (usuario_id = ${UID_DEFAULT})`
);

console.log("Historial de alertas listo ✅");
await c.end();
