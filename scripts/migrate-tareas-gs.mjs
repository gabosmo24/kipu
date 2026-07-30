// Migración: lo que faltaba de agenda-gs en los pendientes — etiquetas,
// dependencias entre tareas y bloques de tiempo.
// Idempotente.
//   node scripts/migrate-tareas-gs.mjs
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

// 1) Etiquetas: catálogo del usuario + su relación con las tareas.
await c.query(`
  CREATE TABLE IF NOT EXISTS etiquetas (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id UUID NOT NULL DEFAULT ${UID_DEFAULT},
    nombre     TEXT NOT NULL,
    color      TEXT NOT NULL DEFAULT '#64708a',
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
// Sin repetir nombre por usuario, sin importar mayúsculas.
await c.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS etiquetas_nombre_idx
     ON etiquetas (usuario_id, lower(nombre))`
);

await c.query(`
  CREATE TABLE IF NOT EXISTS tarea_etiquetas (
    tarea_id    BIGINT NOT NULL REFERENCES tareas(id) ON DELETE CASCADE,
    etiqueta_id BIGINT NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
    usuario_id  UUID NOT NULL DEFAULT ${UID_DEFAULT},
    PRIMARY KEY (tarea_id, etiqueta_id)
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS tarea_etiquetas_etiqueta_idx ON tarea_etiquetas (etiqueta_id)`
);

// 2) Dependencias: "esta tarea no puede empezar hasta que la otra esté hecha".
await c.query(`
  CREATE TABLE IF NOT EXISTS tarea_dependencias (
    tarea_id      BIGINT NOT NULL REFERENCES tareas(id) ON DELETE CASCADE,
    depende_de_id BIGINT NOT NULL REFERENCES tareas(id) ON DELETE CASCADE,
    usuario_id    UUID NOT NULL DEFAULT ${UID_DEFAULT},
    PRIMARY KEY (tarea_id, depende_de_id),
    CONSTRAINT no_depende_de_si_misma CHECK (tarea_id <> depende_de_id)
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS tarea_dependencias_depende_idx
     ON tarea_dependencias (depende_de_id)`
);

// 3) Bloques de tiempo: rato apartado en la agenda para trabajar una tarea.
//    Una tarea puede tener varios (hoy 2 h, mañana 1 h).
await c.query(`
  CREATE TABLE IF NOT EXISTS bloques_tiempo (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  UUID NOT NULL DEFAULT ${UID_DEFAULT},
    tarea_id    BIGINT NOT NULL REFERENCES tareas(id) ON DELETE CASCADE,
    fecha       DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin    TIME NOT NULL,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT bloque_termina_despues CHECK (hora_fin > hora_inicio)
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS bloques_tiempo_fecha_idx ON bloques_tiempo (fecha, hora_inicio)`
);
await c.query(
  `CREATE INDEX IF NOT EXISTS bloques_tiempo_tarea_idx ON bloques_tiempo (tarea_id)`
);

for (const t of ["etiquetas", "tarea_etiquetas", "tarea_dependencias", "bloques_tiempo"]) {
  await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
  await c.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
  await c.query(`DROP POLICY IF EXISTS aislamiento ON ${t}`);
  await c.query(
    `CREATE POLICY aislamiento ON ${t}
       USING (usuario_id = ${UID_DEFAULT})
       WITH CHECK (usuario_id = ${UID_DEFAULT})`
  );
}

console.log("Etiquetas, dependencias y bloques de tiempo listos ✅");
await c.end();
