// Migración: pendientes simples -> modelo proyectos + tareas (subtareas,
// prioridad, fecha límite, proyecto). Idempotente. Conserva los pendientes
// actuales copiándolos a `tareas`. Corre después de db:auth.
//   node scripts/migrate-proyectos.mjs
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

// 1) Tablas (con usuario_id desde el inicio, para no depender de db:auth)
await c.query(`
  CREATE TABLE IF NOT EXISTS proyectos (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id  UUID NOT NULL DEFAULT ${UID_DEFAULT},
    nombre      TEXT NOT NULL,
    color       TEXT NOT NULL DEFAULT '#0d9488',
    estado      TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo','pausado','completado','archivado')),
    descripcion TEXT,
    fecha_objetivo DATE,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
await c.query(`
  CREATE TABLE IF NOT EXISTS tareas (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id     UUID NOT NULL DEFAULT ${UID_DEFAULT},
    proyecto_id    UUID REFERENCES proyectos(id) ON DELETE SET NULL,
    tarea_padre_id BIGINT REFERENCES tareas(id) ON DELETE CASCADE,
    titulo         TEXT NOT NULL,
    notas          TEXT,
    estado         TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','hecha')),
    prioridad      TEXT NOT NULL DEFAULT 'media' CHECK (prioridad IN ('baja','media','alta')),
    fecha_limite   DATE,
    completada_en  TIMESTAMPTZ,
    creado_en      TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
// Pendientes que son un pago: monto/categoría y el movimiento que generaron al
// completarse (para poder revertirlo si se reabre la tarea).
await c.query(`ALTER TABLE tareas ADD COLUMN IF NOT EXISTS monto_centavos BIGINT`);
await c.query(`ALTER TABLE tareas ADD COLUMN IF NOT EXISTS categoria TEXT`);
await c.query(`ALTER TABLE tareas ADD COLUMN IF NOT EXISTS pago_evento_id UUID`);
await c.query(`ALTER TABLE tareas ADD COLUMN IF NOT EXISTS pago_card_txn_id UUID`);

await c.query(`CREATE INDEX IF NOT EXISTS tareas_estado_idx ON tareas (estado, fecha_limite)`);
await c.query(`CREATE INDEX IF NOT EXISTS tareas_padre_idx ON tareas (tarea_padre_id)`);
await c.query(`CREATE INDEX IF NOT EXISTS tareas_proyecto_idx ON tareas (proyecto_id)`);

// 2) Migrar pendientes -> tareas (una sola vez). tareas todavía sin RLS aquí.
//    Se usa NO FORCE en pendientes para que el dueño (kipu_app) lea TODAS las
//    filas de todos los usuarios y conserve su usuario_id.
const pendExiste = (
  await c.query(`SELECT to_regclass('public.pendientes') IS NOT NULL AS x`)
).rows[0].x;
const tareasN = (await c.query(`SELECT count(*)::int n FROM tareas`)).rows[0].n;
if (pendExiste && tareasN === 0) {
  await c.query(`ALTER TABLE pendientes NO FORCE ROW LEVEL SECURITY`);
  const r = await c.query(`
    INSERT INTO tareas (usuario_id, titulo, estado, completada_en, creado_en)
    SELECT usuario_id, titulo,
           CASE WHEN hecho THEN 'hecha' ELSE 'abierta' END,
           CASE WHEN hecho THEN creado_en ELSE NULL END,
           creado_en
    FROM pendientes
  `);
  await c.query(`ALTER TABLE pendientes FORCE ROW LEVEL SECURITY`);
  console.log(`Migrados ${r.rowCount} pendientes -> tareas.`);
} else {
  console.log("Sin migración (ya hay tareas o no existe pendientes).");
}

// 3) RLS en proyectos y tareas
for (const t of ["proyectos", "tareas"]) {
  await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
  await c.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
  await c.query(`DROP POLICY IF EXISTS aislamiento ON ${t}`);
  await c.query(
    `CREATE POLICY aislamiento ON ${t}
       USING (usuario_id = ${UID_DEFAULT})
       WITH CHECK (usuario_id = ${UID_DEFAULT})`
  );
}

console.log("Proyectos + tareas listo ✅");
await c.end();
