// Migración: los movimientos pueden pertenecer a un proyecto.
//
// Hasta ahora un proyecto solo agrupaba pendientes y agenda; el dinero vivía
// aparte, así que no había forma de preguntar "cuánto llevo gastado en esto".
// Idempotente.
//   node scripts/migrate-proyecto-financiero.mjs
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

// Al borrar un proyecto el movimiento se queda: es dinero que sí salió, solo
// pierde la etiqueta.
await c.query(
  `ALTER TABLE financial_events
     ADD COLUMN IF NOT EXISTS proyecto_id UUID REFERENCES proyectos(id) ON DELETE SET NULL`
);
// Los cargos a tarjeta no pasan por financial_events, así que necesitan lo suyo.
await c.query(
  `ALTER TABLE card_transactions
     ADD COLUMN IF NOT EXISTS proyecto_id UUID REFERENCES proyectos(id) ON DELETE SET NULL`
);

// El índice parcial: la enorme mayoría de los movimientos no tiene proyecto y
// no tiene caso indexarlos.
await c.query(
  `CREATE INDEX IF NOT EXISTS idx_events_proyecto
     ON financial_events (proyecto_id, event_date) WHERE proyecto_id IS NOT NULL`
);
await c.query(
  `CREATE INDEX IF NOT EXISTS idx_card_txn_proyecto
     ON card_transactions (proyecto_id, txn_date) WHERE proyecto_id IS NOT NULL`
);

// Rescate de lo que ya estaba ligado sin saberlo: los pagos que nacieron de un
// pendiente guardan su tarea en metadata, y esa tarea sí tiene proyecto.
const r = await c.query(`
  UPDATE financial_events e
     SET proyecto_id = t.proyecto_id
    FROM tareas t
   WHERE e.proyecto_id IS NULL
     AND t.proyecto_id IS NOT NULL
     AND e.metadata->>'source' = 'pendiente'
     AND (e.metadata->>'tarea_id')::bigint = t.id
`);
console.log(`Movimientos que heredaron el proyecto de su pendiente: ${r.rowCount}`);

const r2 = await c.query(`
  UPDATE card_transactions x
     SET proyecto_id = t.proyecto_id
    FROM tareas t
   WHERE x.proyecto_id IS NULL
     AND t.proyecto_id IS NOT NULL
     AND x.metadata->>'source' = 'pendiente'
     AND (x.metadata->>'tarea_id')::bigint = t.id
`);
console.log(`Cargos a tarjeta que heredaron el proyecto: ${r2.rowCount}`);

console.log("Movimientos por proyecto listos ✅");
await c.end();
