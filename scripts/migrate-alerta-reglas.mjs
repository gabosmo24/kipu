// Migración: reglas de alerta configurables. Hasta ahora las alertas salían de
// condiciones fijas en código; esto deja que el usuario diga de qué y con
// cuánta anticipación quiere que se le avise, y por qué canal.
// Idempotente.
//   node scripts/migrate-alerta-reglas.mjs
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
  CREATE TABLE IF NOT EXISTS alerta_reglas (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  UUID NOT NULL DEFAULT ${UID_DEFAULT},
    clase       TEXT NOT NULL,
    -- A qué aplica. NULL = a todo lo de esa clase (ej. todas las tarjetas).
    objetivo_id TEXT,
    -- Anticipación en días para las reglas de fecha.
    dias_antes  INTEGER NOT NULL DEFAULT 3 CHECK (dias_antes BETWEEN 0 AND 60),
    -- Umbral de uso de línea en % para 'tarjeta_uso'.
    umbral_pct  INTEGER CHECK (umbral_pct IS NULL OR umbral_pct BETWEEN 1 AND 100),
    -- Además del aviso dentro de Kipu, mandar notificación del sistema.
    push        BOOLEAN NOT NULL DEFAULT false,
    activa      BOOLEAN NOT NULL DEFAULT true,
    creada_en   TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);

// El catálogo de clases se recrea cada vez, para poder agregar una nueva sin
// escribir otra migración.
await c.query(`ALTER TABLE alerta_reglas DROP CONSTRAINT IF EXISTS alerta_reglas_clase_check`);
await c.query(
  `ALTER TABLE alerta_reglas ADD CONSTRAINT alerta_reglas_clase_check
     CHECK (clase IN ('pago_proximo', 'cobro_proximo',
                      'tarjeta_uso', 'tarjeta_pago', 'tarjeta_corte',
                      'credito_pago'))`
);

// Una regla por clase y objetivo: configurar es editar, no acumular.
await c.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS alerta_reglas_unica
     ON alerta_reglas (usuario_id, clase, COALESCE(objetivo_id, ''))`
);

// El canal se decide al generar la alerta y se guarda con ella, para que el
// navegador no tenga que volver a consultar la regla.
await c.query(`ALTER TABLE alertas ADD COLUMN IF NOT EXISTS push BOOLEAN NOT NULL DEFAULT true`);

await c.query(`ALTER TABLE alerta_reglas ENABLE ROW LEVEL SECURITY`);
await c.query(`ALTER TABLE alerta_reglas FORCE ROW LEVEL SECURITY`);
await c.query(`DROP POLICY IF EXISTS aislamiento ON alerta_reglas`);
await c.query(
  `CREATE POLICY aislamiento ON alerta_reglas
     USING (usuario_id = ${UID_DEFAULT})
     WITH CHECK (usuario_id = ${UID_DEFAULT})`
);

console.log("Reglas de alerta listas ✅");
await c.end();
