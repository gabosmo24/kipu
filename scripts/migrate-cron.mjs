// Migración: base para trabajos programados y envío por canales.
//
// Hasta ahora las alertas solo se generaban cuando alguien abría la app. Esto
// deja el andamiaje para que un cron las genere solo y las mande por donde el
// usuario quiera (navegador, correo, SMS…), llevando registro de qué se mandó
// por dónde para no repetir ni perder nada.
// Idempotente.
//   node scripts/migrate-cron.mjs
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

/* 1) A dónde mandarle a cada usuario. El `destino` es lo que necesite el canal:
      un correo, un teléfono o la suscripción de push en JSON. */
await c.query(`
  CREATE TABLE IF NOT EXISTS usuario_canales (
    usuario_id   UUID NOT NULL DEFAULT ${UID_DEFAULT},
    canal        TEXT NOT NULL,
    destino      TEXT,
    activo       BOOLEAN NOT NULL DEFAULT true,
    verificado_en TIMESTAMPTZ,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, canal)
  )
`);

/* 2) Bitácora de envíos: una fila por (alerta, canal). El índice único es lo
      que evita mandar dos veces lo mismo aunque el cron corra de más. */
await c.query(`
  CREATE TABLE IF NOT EXISTS alerta_envios (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id UUID NOT NULL DEFAULT ${UID_DEFAULT},
    alerta_id  BIGINT NOT NULL REFERENCES alertas(id) ON DELETE CASCADE,
    canal      TEXT NOT NULL,
    -- pendiente: por mandar · enviado: salió · omitido: no aplicaba (canal
    -- apagado o sin configurar) · fallido: se intentó y truena
    estado     TEXT NOT NULL DEFAULT 'pendiente'
               CHECK (estado IN ('pendiente','enviado','omitido','fallido')),
    intentos   INTEGER NOT NULL DEFAULT 0,
    motivo     TEXT,
    enviado_en TIMESTAMPTZ,
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);
await c.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS alerta_envios_unico ON alerta_envios (alerta_id, canal)`
);
// Para que el reintento encuentre rápido lo que quedó a medias.
await c.query(
  `CREATE INDEX IF NOT EXISTS alerta_envios_por_mandar
     ON alerta_envios (usuario_id, canal) WHERE estado IN ('pendiente','fallido')`
);

/* 3) Bitácora de corridas: sin esto no hay forma de saber si el cron está vivo,
      que es la falla más común de un trabajo programado. */
await c.query(`
  CREATE TABLE IF NOT EXISTS cron_corridas (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tarea     TEXT NOT NULL,
    inicio    TIMESTAMPTZ NOT NULL DEFAULT now(),
    fin       TIMESTAMPTZ,
    ok        BOOLEAN,
    resumen   JSONB,
    error     TEXT
  )
`);
await c.query(
  `CREATE INDEX IF NOT EXISTS cron_corridas_idx ON cron_corridas (tarea, inicio DESC)`
);

// usuario_canales y alerta_envios son del usuario: RLS como todo lo demás.
for (const t of ["usuario_canales", "alerta_envios"]) {
  await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
  await c.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
  await c.query(`DROP POLICY IF EXISTS aislamiento ON ${t}`);
  await c.query(
    `CREATE POLICY aislamiento ON ${t}
       USING (usuario_id = ${UID_DEFAULT})
       WITH CHECK (usuario_id = ${UID_DEFAULT})`
  );
}
// cron_corridas no es de nadie: es del sistema, y el cron la escribe sin
// contexto de usuario.

console.log("Base de cron y canales de envío lista ✅");
await c.end();
