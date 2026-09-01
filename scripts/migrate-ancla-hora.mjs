// Migración: el ancla de saldo guarda también EL MOMENTO en que se fijó.
//
// El ancla se comparaba solo por fecha, y la fecha no alcanza para el día en
// que se captura: capturas el saldo a las 9 am, compras a mediodía y esas
// compras —con fecha de hoy, igual que el ancla— quedaban fuera del saldo.
// Con la hora se desempata: del día del ancla cuenta lo que se registró
// DESPUÉS de fijarla.
//
// Idempotente.
//   node scripts/migrate-ancla-hora.mjs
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

// NULL = ancla sin hora (o sin ancla). Se trata como "todo el día del ancla
// queda dentro", que es como se comportaba antes de esta columna.
await c.query(
  `ALTER TABLE financial_accounts ADD COLUMN IF NOT EXISTS opening_set_at TIMESTAMPTZ`
);

// A las cuentas que ya tienen ancla se les pone la hora que mejor se puede
// reconstruir: `updated_at`, que es cuando se guardó ese saldo (capturarlo
// dispara el trigger). No es exacto si la cuenta se editó después, pero es
// mejor que dejarlas sin hora: sin ella, lo capturado hoy sobre un ancla de
// hoy seguiría sin contar.
//
// Usuario por usuario: RLS está forzado también para el rol de la app, así que
// sin fijar `app.usuario_id` el UPDATE no ve una sola fila y la migración
// diría "0" sin migrar nada.
const usuarios = await c.query(`SELECT id, usuario FROM usuarios ORDER BY usuario`);
let anclas = 0;
for (const u of usuarios.rows) {
  await c.query(`SELECT set_config('app.usuario_id', $1, false)`, [u.id]);
  const r = await c.query(
    `UPDATE financial_accounts
        SET opening_set_at = updated_at
      WHERE opening_date IS NOT NULL AND opening_set_at IS NULL`
  );
  anclas += r.rowCount;
}

console.log(`✓ financial_accounts.opening_set_at lista (${anclas} con ancla)`);
await c.end();
