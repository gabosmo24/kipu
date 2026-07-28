-- Kipu — esquema base. Se corre con:
--   psql "$DATABASE_URL" -f sql/schema.sql
-- (o npm run db:schema si defines el script)
--
-- v1 solo cubre "pendientes" — el corte vertical que prueba la conexión.
-- Finanzas, agenda y calendario se agregarán cuando construyamos cada módulo.

CREATE TABLE IF NOT EXISTS pendientes (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titulo      TEXT        NOT NULL,
  hecho       BOOLEAN     NOT NULL DEFAULT FALSE,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pendientes_hecho_idx ON pendientes (hecho, creado_en DESC);
