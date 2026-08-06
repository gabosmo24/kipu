// Migración: un egreso puede repartirse entre varios deudores.
//
// El enlace entre un gasto y la deuda que generó vivía en
// `financial_events.receivable_id`, o sea **en el egreso**. Con una sola
// columna ahí, un gasto solo podía apuntar a una deuda: pagar la cena de
// cuatro y que cada quien te deba su parte no cabía en el modelo.
//
// La columna se mueve al otro lado (`receivables.egreso_id`) y con eso N
// deudas pueden colgar del mismo gasto. De paso deshace una ambigüedad que ya
// existía: `financial_events.receivable_id` significaba **dos cosas distintas**
// según el `event_type` —en un egreso, "esta deuda salió de aquí"; en un
// ingreso, "este abono baja esa deuda"—. Ahora la de arriba tiene su propia
// columna y la vieja se queda solo con los abonos, que sí son N→1 de verdad.
//
// La columna vieja NO se borra: los egresos que ya estaban enlazados conservan
// su valor por si hay que volver atrás, y las lecturas de abonos siguen
// usándola. Solo deja de leerse para el sentido egreso→deuda.
//
// Idempotente.
//   node scripts/migrate-egreso-multideudor.mjs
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

// `ON DELETE SET NULL` y no `CASCADE`: borrar el gasto no debe llevarse la
// deuda. Que alguien te siga debiendo no depende de que el registro del gasto
// exista —quizá lo borraste porque lo capturaste mal—.
await c.query(`
  ALTER TABLE receivables
    ADD COLUMN IF NOT EXISTS egreso_id UUID
      REFERENCES financial_events(id) ON DELETE SET NULL
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS idx_receivables_egreso ON receivables (egreso_id)`
);

// Usuario por usuario: RLS está forzado también para el rol de la app, así que
// sin fijar `app.usuario_id` el UPDATE no ve una sola fila y la migración
// diría "0 migrados" sin migrar nada. Pasó al escribirla.
const usuarios = await c.query(`SELECT id, usuario FROM usuarios ORDER BY usuario`);
let migrados = 0;
const descuadres = [];

for (const u of usuarios.rows) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);

  // Lo que ya estaba enlazado por el lado viejo se copia al nuevo. Se salta lo
  // que ya tenga valor para poder correrla dos veces sin pisar nada.
  const r = await c.query(`
    UPDATE receivables r
       SET egreso_id = e.id
      FROM financial_events e
     WHERE e.receivable_id = r.id
       AND e.event_type = 'outflow'
       AND r.egreso_id IS NULL
    RETURNING r.id
  `);
  migrados += r.rowCount;

  // El total original de una deuda es lo que falta más lo ya cobrado: el monto
  // baja con cada abono, así que sumar `amount_centavos` a secas diría que las
  // deudas caben en el gasto solo porque ya te pagaron parte.
  const d = await c.query(`
    SELECT e.name, e.amount_centavos AS gasto,
           SUM(r.amount_centavos + COALESCE(cobrado.total, 0)) AS deudas,
           count(*) AS cuantas
      FROM receivables r
      JOIN financial_events e ON e.id = r.egreso_id
      LEFT JOIN LATERAL (
        SELECT SUM(a.amount_centavos) AS total
          FROM financial_events a
         WHERE a.receivable_id = r.id AND a.event_type = 'inflow'
      ) cobrado ON true
     WHERE r.archived_at IS NULL
     GROUP BY e.id, e.name, e.amount_centavos
    HAVING SUM(r.amount_centavos + COALESCE(cobrado.total, 0)) > e.amount_centavos
  `);
  for (const fila of d.rows) descuadres.push({ ...fila, usuario: u.usuario });
}

console.log(`Deudas enlazadas al gasto por la columna nueva: ${migrados}`);
if (descuadres.length > 0) {
  // No se corrige nada solo: son datos reales y el número bueno lo sabe el
  // usuario. Se avisa para que los revise en la pantalla.
  console.log(`\nOjo: ${descuadres.length} gasto(s) con deudas que suman de más.`);
  for (const d of descuadres) {
    console.log(
      `  · [${d.usuario}] ${d.name}: ${d.cuantas} deuda(s) por ` +
        `${(d.deudas / 100).toFixed(2)} sobre un gasto de ${(d.gasto / 100).toFixed(2)}`
    );
  }
}

await c.end();
