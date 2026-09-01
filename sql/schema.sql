-- Kipu — esquema PostgreSQL. Se aplica con:  npm run db:setup
-- Idempotente (CREATE ... IF NOT EXISTS). Todo monto en centavos enteros (BIGINT).
--
-- Nota de convención: las tablas de FINANZAS conservan los nombres en inglés de
-- hermes-pt (financial_accounts, financial_events, etc.) para poder reutilizar su
-- lógica de dominio sin renombrar. La UI de Kipu es español. Las tablas propias
-- de Kipu (pendientes, y luego agenda/calendario) van en español.

-- ---------------------------------------------------------------------------
-- Helper: mantener updated_at al día automáticamente (en hermes lo hacía la app).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ===========================================================================
-- KIPU · Pendientes
-- ===========================================================================
CREATE TABLE IF NOT EXISTS pendientes (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titulo      TEXT        NOT NULL,
  hecho       BOOLEAN     NOT NULL DEFAULT FALSE,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pendientes_hecho_idx ON pendientes (hecho, creado_en DESC);

-- Agenda · eventos y recordatorios
CREATE TABLE IF NOT EXISTS agenda_eventos (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titulo       TEXT        NOT NULL,
  tipo         TEXT        NOT NULL DEFAULT 'evento' CHECK (tipo IN ('evento','recordatorio')),
  color        TEXT        NOT NULL DEFAULT 'indigo',
  fecha        DATE        NOT NULL,
  hora         TIME,
  hora_fin     TIME,
  todo_el_dia  BOOLEAN     NOT NULL DEFAULT FALSE,
  lugar        TEXT,
  -- minutos de antelación del aviso; NULL = sin alerta, 0 = a la hora
  alerta_minutos INTEGER,
  repetir_tipo TEXT        NOT NULL DEFAULT 'no' CHECK (repetir_tipo IN ('no','diario','semanal','mensual','anual')),
  repetir_cada INTEGER     NOT NULL DEFAULT 1 CHECK (repetir_cada BETWEEN 1 AND 99),
  repetir_dias INTEGER[],   -- días de la semana (0=domingo) si repetir_tipo='semanal'
  proyecto_id  UUID,        -- FK a proyectos (se agrega en migrate-agenda.mjs)
  notas        TEXT,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agenda_eventos_tipo_idx ON agenda_eventos (tipo, fecha);
CREATE INDEX IF NOT EXISTS agenda_eventos_fecha_idx ON agenda_eventos (fecha, hora);

-- ===========================================================================
-- FINANZAS (portado de hermes-pt · SQLite/D1 -> PostgreSQL)
-- Entidades del usuario: personal, koma, propaily, norlna, gfc
-- ===========================================================================

-- 1) Cuentas financieras (débito, tarjeta de crédito, préstamo, inversión)
CREATE TABLE IF NOT EXISTS financial_accounts (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity                      TEXT NOT NULL DEFAULT 'personal',  -- frente: personal/empresa/los que agregue el usuario
  kind                        TEXT NOT NULL CHECK (kind IN ('debit','cash','credit_card','credito','prestamo','investment','bien')),
  name                        TEXT NOT NULL,
  institution                 TEXT,
  account_mask                TEXT,
  short_label                 TEXT,

  balance_centavos            BIGINT NOT NULL DEFAULT 0,
  balance_as_of               TIMESTAMPTZ,
  currency                    TEXT NOT NULL DEFAULT 'MXN',
  fx_rate                     NUMERIC NOT NULL DEFAULT 1,      -- a MXN; solo en agregaciones
  opening_balance_centavos    BIGINT,                          -- ancla de saldo derivado (débito)
  opening_date                DATE,
  -- Momento exacto en que se fijó el ancla. La fecha sola no alcanza para el
  -- día en que se captura: del día del ancla cuenta lo que se registró
  -- DESPUÉS de fijarla (capturas el saldo a las 9 am y compras a mediodía).
  -- NULL = ancla sin hora: todo ese día queda dentro de la cifra capturada.
  opening_set_at              TIMESTAMPTZ,

  credit_limit_centavos       BIGINT,
  interest_rate_cat           NUMERIC,
  interest_rate_tia           NUMERIC,                         -- tasa de interés anual % (con la que se calcula)

  -- Créditos: tipo de crédito (sustituye al frente en la UI).
  credit_type                 TEXT CHECK (credit_type IS NULL OR credit_type IN
                                ('personal','nomina','automotriz','hipotecario','empresarial','otro')),

  cut_day                     INTEGER CHECK (cut_day BETWEEN 1 AND 31),
  due_day                     INTEGER CHECK (due_day BETWEEN 1 AND 31),
  next_due_date               DATE,
  next_due_amount_centavos    BIGINT,

  total_principal_centavos    BIGINT,
  installments_total          INTEGER,
  installments_paid           INTEGER,
  installment_amount_centavos BIGINT,

  -- Bienes: el crédito que financia el bien (casa ↔ hipotecario).
  bien_credito_id             UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,

  mirror_holder               TEXT,

  notes                       TEXT,
  metadata                    JSONB NOT NULL DEFAULT '{}',
  archived_at                 TIMESTAMPTZ,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (entity, kind, name)
);
CREATE INDEX IF NOT EXISTS idx_accounts_kind   ON financial_accounts (kind, archived_at);
CREATE INDEX IF NOT EXISTS idx_accounts_entity ON financial_accounts (entity, archived_at);
CREATE INDEX IF NOT EXISTS idx_accounts_next_due ON financial_accounts (next_due_date)
  WHERE next_due_date IS NOT NULL AND archived_at IS NULL;
DROP TRIGGER IF EXISTS trg_accounts_updated ON financial_accounts;
CREATE TRIGGER trg_accounts_updated BEFORE UPDATE ON financial_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2) Cuentas por cobrar (dinero que te deben)
CREATE TABLE IF NOT EXISTS receivables (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  debtor_name     TEXT NOT NULL,
  concept         TEXT NOT NULL,
  amount_centavos BIGINT NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'MXN',
  receivable_type TEXT NOT NULL CHECK (receivable_type IN ('liquid','mirror_debt','compensation')),
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','partial','collected','written_off')),
  due_date        DATE,
  collected_at    TIMESTAMPTZ,
  -- Cobro a meses: NULL o 1 = una sola exhibición.
  installments_total INTEGER,
  installments_paid  INTEGER NOT NULL DEFAULT 0,
  notes           TEXT,
  -- El gasto del que salió esta deuda. Va aquí y no en el evento para que un
  -- mismo gasto pueda repartirse entre varias personas (se agrega en
  -- migrate-egreso-multideudor.mjs).
  -- egreso_id    UUID REFERENCES financial_events(id) ON DELETE SET NULL
  metadata        JSONB NOT NULL DEFAULT '{}',
  archived_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_receivables_status ON receivables (status, archived_at);
CREATE INDEX IF NOT EXISTS idx_receivables_debtor ON receivables (debtor_name);
DROP TRIGGER IF EXISTS trg_receivables_updated ON receivables;
CREATE TRIGGER trg_receivables_updated BEFORE UPDATE ON receivables
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3) Planes a meses (MSI — meses sin intereses)
CREATE TABLE IF NOT EXISTS installment_plans (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id              UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,
  account_name_snapshot   TEXT,
  plan_name               TEXT NOT NULL,
  merchant                TEXT,
  total_balance_centavos  BIGINT NOT NULL,
  installments_total      INTEGER NOT NULL,
  installments_paid       INTEGER NOT NULL DEFAULT 0,
  monthly_amount_centavos BIGINT NOT NULL,
  coverage                TEXT NOT NULL DEFAULT 'self' CHECK (coverage IN ('self','company','tita','other')),
  zero_interest           BOOLEAN NOT NULL DEFAULT TRUE,
  notes                   TEXT,
  metadata                JSONB NOT NULL DEFAULT '{}',
  archived_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_msi_account  ON installment_plans (account_id, archived_at);
CREATE INDEX IF NOT EXISTS idx_msi_coverage ON installment_plans (coverage, archived_at);
DROP TRIGGER IF EXISTS trg_msi_updated ON installment_plans;
CREATE TRIGGER trg_msi_updated BEFORE UPDATE ON installment_plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4) Fuentes de ingreso
CREATE TABLE IF NOT EXISTS income_streams (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                    TEXT NOT NULL,
  amount_monthly_centavos BIGINT,
  amount_annual_centavos  BIGINT,
  currency                TEXT NOT NULL DEFAULT 'MXN',
  income_type             TEXT NOT NULL CHECK (income_type IN ('fixed','variable','reimbursement','compensatory','eventual')),
  source                  TEXT,
  fiscal_status           TEXT,
  active                  BOOLEAN NOT NULL DEFAULT TRUE,
  notes                   TEXT,
  metadata                JSONB NOT NULL DEFAULT '{}',
  archived_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_income_active ON income_streams (active, archived_at);
CREATE INDEX IF NOT EXISTS idx_income_type   ON income_streams (income_type, archived_at);
DROP TRIGGER IF EXISTS trg_income_updated ON income_streams;
CREATE TRIGGER trg_income_updated BEFORE UPDATE ON income_streams
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5) Eventos financieros (el ledger central de flujo: entradas/salidas/corte/nota)
CREATE TABLE IF NOT EXISTS financial_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date      DATE NOT NULL,
  event_type      TEXT NOT NULL CHECK (event_type IN ('inflow','outflow','cut','note')),
  name            TEXT NOT NULL,
  amount_centavos BIGINT,
  account_id      UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,
  income_id       UUID REFERENCES income_streams(id) ON DELETE SET NULL,
  receivable_id   UUID REFERENCES receivables(id) ON DELETE SET NULL,
  is_recurring    BOOLEAN NOT NULL DEFAULT FALSE,
  recurrence      TEXT,
  status          TEXT NOT NULL DEFAULT 'expected' CHECK (status IN ('expected','confirmed','missed','cancelled')),
  category        TEXT,
  subcategory     TEXT,                      -- id de subcategories; NULL = sin desglosar
  contraparte     TEXT,
  forma_pago      TEXT,
  is_forecast     BOOLEAN NOT NULL DEFAULT FALSE,
  forecast_id     UUID REFERENCES financial_events(id) ON DELETE SET NULL,  -- real -> su pronóstico
  notes           TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_date     ON financial_events (event_date);
CREATE INDEX IF NOT EXISTS idx_events_type     ON financial_events (event_type, event_date);
CREATE INDEX IF NOT EXISTS idx_events_forecast ON financial_events (forecast_id);
DROP TRIGGER IF EXISTS trg_events_updated ON financial_events;
CREATE TRIGGER trg_events_updated BEFORE UPDATE ON financial_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6) Presupuesto mensual con historia (copia perezosa: un mes sin filas hereda el
--    último presupuestado). subcategory='' = nivel categoría. scenario='base'
--    es el único que alimenta flujo y alertas.
CREATE TABLE IF NOT EXISTS budgets (
  month            TEXT NOT NULL,               -- 'YYYY-MM'
  category         TEXT NOT NULL,
  subcategory      TEXT NOT NULL DEFAULT '',
  scenario         TEXT NOT NULL DEFAULT 'base',
  monthly_centavos BIGINT NOT NULL DEFAULT 0,
  spend_class      TEXT NOT NULL DEFAULT 'discrecional'
                   CHECK (spend_class IN ('fijo','variable','discrecional','deuda','ahorro')),
  max_pct_income   NUMERIC,
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  notes            TEXT,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (month, category, subcategory, scenario)
);
CREATE INDEX IF NOT EXISTS idx_budgets_month ON budgets (month, scenario, active);
DROP TRIGGER IF EXISTS trg_budgets_updated ON budgets;
CREATE TRIGGER trg_budgets_updated BEFORE UPDATE ON budgets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6b) Catálogo de subcategorías (para presupuesto/etiquetado)
CREATE TABLE IF NOT EXISTS subcategories (
  id       TEXT PRIMARY KEY,             -- slug '<category>-<label>'
  category TEXT NOT NULL,
  label    TEXT NOT NULL,
  active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort     INTEGER NOT NULL DEFAULT 0
);

-- 7) Recurrentes (gastos/ingresos recurrentes, CRUD)
CREATE TABLE IF NOT EXISTS recurring_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  category        TEXT NOT NULL,
  flow            TEXT NOT NULL DEFAULT 'outflow' CHECK (flow IN ('inflow','outflow')),
  amount_centavos BIGINT NOT NULL,
  cadence         TEXT NOT NULL DEFAULT 'monthly' CHECK (cadence IN ('monthly','biweekly')),
  day_of_month    INTEGER CHECK (day_of_month BETWEEN 1 AND 31),
  day_of_month_2  INTEGER CHECK (day_of_month_2 BETWEEN 1 AND 31),
  account_id      UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,  -- forma de pago / cuenta destino
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  notes           TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recurring_active ON recurring_items (active);
DROP TRIGGER IF EXISTS trg_recurring_updated ON recurring_items;
CREATE TRIGGER trg_recurring_updated BEFORE UPDATE ON recurring_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8) Movimientos de tarjeta (ledger de deuda de tarjeta de crédito)
CREATE TABLE IF NOT EXISTS card_transactions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      UUID NOT NULL REFERENCES financial_accounts(id) ON DELETE CASCADE,
  txn_date        DATE NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('charge','payment')),
  amount_centavos BIGINT NOT NULL,
  category        TEXT,
  subcategory     TEXT,                    -- id de subcategories; NULL = sin desglosar
  merchant        TEXT,
  notes           TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_card_txn_account ON card_transactions (account_id, txn_date);
CREATE INDEX IF NOT EXISTS idx_card_txn_subcat  ON card_transactions (category, subcategory);
DROP TRIGGER IF EXISTS trg_card_txn_updated ON card_transactions;
CREATE TRIGGER trg_card_txn_updated BEFORE UPDATE ON card_transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8b) Créditos: cortes cotejados con el banco. El saldo del crédito se ancla
--     al último corte y de ahí se amortiza con los pagos registrados; la
--     fórmula sola nunca manda (el banco puede traer conceptos que no vemos).
CREATE TABLE IF NOT EXISTS credit_snapshots (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id        UUID NOT NULL REFERENCES financial_accounts(id) ON DELETE CASCADE,
  as_of             DATE NOT NULL,
  balance_centavos  BIGINT NOT NULL,         -- lo que dice el banco
  payments_made     INTEGER,
  estimado_centavos BIGINT,                  -- lo que Kipu calculaba en ese momento
  nota              TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS credit_snapshots_cuenta_idx ON credit_snapshots (account_id, as_of DESC);

-- 8c) Pagos de un crédito, desglosados en interés / capital / otros conceptos.
CREATE TABLE IF NOT EXISTS credit_payments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id           UUID NOT NULL REFERENCES financial_accounts(id) ON DELETE CASCADE,
  paid_on              DATE NOT NULL,
  amount_centavos      BIGINT NOT NULL,
  interest_centavos    BIGINT NOT NULL DEFAULT 0,
  principal_centavos   BIGINT NOT NULL DEFAULT 0,
  extras_centavos      BIGINT NOT NULL DEFAULT 0,
  saldo_antes_centavos BIGINT,
  rate_annual_used     NUMERIC,                  -- tasa con la que se calculó ese interés
  desglose             JSONB,                    -- conceptos extra: [{ label, centavos }]
  source_account_id    UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,
  event_id             UUID REFERENCES financial_events(id) ON DELETE SET NULL,
  nota                 TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS credit_payments_cuenta_idx ON credit_payments (account_id, paid_on DESC);

-- 9) Objetivos / metas (ahorro, reducir gasto, pagar deuda, fondo, compra).
--    baseline_centavos = snapshot de la métrica al crear; el avance se deriva.
CREATE TABLE IF NOT EXISTS goals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  goal_type         TEXT NOT NULL CHECK (goal_type IN ('ahorro','reducir_gasto','pagar_deuda','fondo_emergencia','compra')),
  target_centavos   BIGINT NOT NULL DEFAULT 0,
  target_date       DATE,
  category          TEXT,
  account_id        UUID REFERENCES financial_accounts(id) ON DELETE SET NULL,
  baseline_centavos BIGINT,
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_goals_active ON goals (active);
DROP TRIGGER IF EXISTS trg_goals_updated ON goals;
CREATE TRIGGER trg_goals_updated BEFORE UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
