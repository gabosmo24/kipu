// Migración: la agenda pasa de "cita simple" a eventos y recordatorios con
// color, rango de horas o todo el día, alerta y repetición.
// Idempotente.
//   node scripts/migrate-agenda.mjs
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

const COLUMNAS = [
  // evento | recordatorio
  `tipo TEXT NOT NULL DEFAULT 'evento' CHECK (tipo IN ('evento','recordatorio'))`,
  `color TEXT NOT NULL DEFAULT 'indigo'`,
  `hora_fin TIME`,
  `todo_el_dia BOOLEAN NOT NULL DEFAULT FALSE`,
  // minutos de antelación del aviso; NULL = sin alerta, 0 = a la hora
  `alerta_minutos INTEGER`,
  `repetir_tipo TEXT NOT NULL DEFAULT 'no' CHECK (repetir_tipo IN ('no','diario','semanal','mensual','anual'))`,
  `repetir_cada INTEGER NOT NULL DEFAULT 1 CHECK (repetir_cada BETWEEN 1 AND 99)`,
  // días de la semana (0=domingo) cuando repetir_tipo='semanal'
  `repetir_dias INTEGER[]`,
  // el evento o recordatorio puede pertenecer a un proyecto
  `proyecto_id UUID REFERENCES proyectos(id) ON DELETE SET NULL`,
];

for (const def of COLUMNAS) {
  await c.query(`ALTER TABLE agenda_eventos ADD COLUMN IF NOT EXISTS ${def}`);
}
await c.query(`CREATE INDEX IF NOT EXISTS agenda_eventos_tipo_idx ON agenda_eventos (tipo, fecha)`);
await c.query(
  `CREATE INDEX IF NOT EXISTS agenda_eventos_proyecto_idx ON agenda_eventos (proyecto_id, fecha)`
);
// El huso horario se probó y se quitó: la app trabaja con la zona del sistema.
await c.query(`ALTER TABLE agenda_eventos DROP COLUMN IF EXISTS huso_horario`);

console.log("agenda_eventos: eventos y recordatorios listos ✅");
await c.end();
