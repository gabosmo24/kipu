// Tipos de dominio de Finanzas (portado de hermes-pt). Los montos SIEMPRE llegan
// en PESOS a los componentes; queries.ts convierte de centavos al final.

export type FinancialAccount = {
  id: string;
  /** Frente: "persona", "empresa" o el que haya creado el usuario. */
  entity: string;
  kind: "debit" | "cash" | "credit_card" | "credito" | "prestamo" | "investment" | "bien";
  name: string;
  institution: string | null;
  account_mask: string | null;
  short_label: string | null;
  balance: number;
  balance_as_of: string | null;
  currency: string;
  fx_rate: number;
  balance_base: number; // saldo convertido a la moneda base del usuario
  rate_base: number; // unidades de moneda base por 1 de la divisa nativa
  opening_balance: number | null;
  opening_date: string | null;
  derived: boolean;
  credit_limit: number | null;
  interest_rate_cat: number | null;
  interest_rate_tia: number | null;
  cut_day: number | null;
  due_day: number | null;
  next_due_date: string | null;
  next_due_amount: number | null;
  total_principal: number | null;
  installments_total: number | null;
  installments_paid: number | null;
  installment_amount: number | null;
  /** Créditos: personal | nomina | automotriz | hipotecario | empresarial | otro. */
  credit_type: string | null;
  /** Bienes: el crédito que financia este bien. */
  bien_credito_id: string | null;
  /** Degradado de la tarjeta; null = el que toca por tipo de cuenta. */
  color_a: string | null;
  color_b: string | null;
  /** Acabado metálico: la línea de luz y el destello al pasar el cursor. */
  metalico: boolean;
  notes: string | null;
  mirror_holder: string | null;
};

export type Receivable = {
  id: string;
  debtor_name: string;
  concept: string;
  amount: number;
  receivable_type: "liquid" | "mirror_debt" | "compensation";
  status: "open" | "partial" | "collected" | "written_off";
  due_date: string | null;
  notes: string | null;
  /** null o 1 = una sola exhibición; >1 = cobro a meses. */
  installments_total: number | null;
  installments_paid: number;
  /**
   * El gasto del que salió esta deuda: lo pagaste tú y te lo deben. Un
   * por-cobrar capturado a mano —le presté dinero a alguien— va en `null`.
   *
   * `cubierto` y `deudores` son del gasto entero, no de esta deuda: un mismo
   * gasto puede repartirse entre varias personas y lo que importa saber es
   * cuánto de él está respaldado por deudas y entre cuántos.
   */
  origen: {
    id: string;
    fecha: string;
    nombre: string;
    monto: number;
    /** Suma de lo que se debía originalmente en TODAS las deudas del gasto. */
    cubierto: number;
    /** Cuántas deudas cuelgan de ese gasto, contando esta. */
    deudores: number;
  } | null;
};

/** Un cobro registrado contra un por-cobrar. */
export type CobroRegistrado = {
  id: string;
  date: string;
  amount: number;
  account_name: string | null;
  /** Para poder corregirlo desde la ficha del por-cobrar. */
  account_id: string | null;
};

export type InstallmentPlan = {
  id: string;
  account_id: string | null;
  account_name_snapshot: string | null;
  plan_name: string;
  merchant: string | null;
  total_balance: number;
  installments_total: number;
  installments_paid: number;
  monthly_amount: number;
  coverage: "self" | "company" | "tita" | "other";
  zero_interest: boolean;
  notes: string | null;
};

export type IncomeStream = {
  id: string;
  name: string;
  amount_monthly: number | null;
  amount_annual: number | null;
  income_type: "fixed" | "variable" | "reimbursement" | "compensatory" | "eventual";
  source: string | null;
  fiscal_status: string | null;
  active: boolean;
  notes: string | null;
};

export type FinancialEvent = {
  id: string;
  event_date: string;
  event_type: "inflow" | "outflow" | "cut" | "note";
  name: string;
  amount: number | null;
  is_recurring: boolean;
  recurrence: string | null;
  status: "expected" | "confirmed" | "missed" | "cancelled";
  category: string | null;
  contraparte: string | null;
  forma_pago: string | null;
  notes: string | null;
};

export type SpendClass = "fijo" | "variable" | "discrecional" | "deuda" | "ahorro";

export type Budget = {
  month: string;
  category: string;
  subcategory: string;
  scenario: string;
  monthly: number;
  spend_class: SpendClass;
  max_pct_income: number | null;
  active: boolean;
  notes: string | null;
};

export type AnalyticsMonth = { month: string; inflow: number; outflow: number; neto: number };
export type AnalyticsCategory = {
  category: string;
  label: string;
  grupo: string;
  inflow: number;
  outflow: number;
};
export type Analytics = {
  months: AnalyticsMonth[];
  categories: AnalyticsCategory[];
  total_in: number;
  total_out: number;
};

export type GoalType = "ahorro" | "reducir_gasto" | "pagar_deuda" | "fondo_emergencia" | "compra";

export type Goal = {
  id: string;
  name: string;
  goal_type: GoalType;
  target: number;
  target_date: string | null;
  category: string | null;
  account_id: string | null;
  baseline: number | null;
  active: boolean;
  notes: string | null;
  created_at: string;
};

export type GoalProgress = Goal & {
  actual: number;
  baseline_eff: number;
  avance: number;
  restante: number;
  pct: number;
  ritmo: number;
  eta_months: number | null;
  requerido_mensual: number | null;
  alcanza: boolean | null;
};

export type GoalsProgress = {
  month: string;
  goals: GoalProgress[];
  cap_ahorro: number;
  amort_mensual: number;
};

export type Subcategory = {
  id: string;
  category: string;
  label: string;
  active: boolean;
  sort: number;
};

export type BudgetStatus = "saludable" | "observacion" | "riesgo" | "excedido";

export type BudgetComparisonRow = {
  category: string;
  categoryLabel: string;
  grupo: string;
  spend_class: SpendClass;
  presupuesto: number;
  pronostico: number;
  real: number;
  disponible: number;
  var_pesos: number;
  var_pct: number | null;
  pct_ejecucion: number | null;
  pct_ritmo: number | null;
  pct_vs_ingresos: number | null;
  estatus: BudgetStatus;
  presupuestado: boolean;
  subrows: Array<{ id: string; label: string; presupuesto: number; real: number }>;
};

export type IncomeRelation = {
  ing_proyectado: number;
  ing_economico: number;
  ing_real: number;
  comprometido: number;
  pct_comprometido: number | null;
  disponible: number;
  /** Nunca negativa: no se puede ahorrar de menos. Si sale en rojo, el faltante
   *  va en `deficit` y esto queda en 0. */
  cap_ahorro: number;
  /** Cuánto se gasta de más de lo que entra. 0 si el mes cierra en positivo. */
  deficit: number;
  margen: number | null;
  saldo_cierre: number | null;
};

export type BudgetAlert = {
  kind:
    | "sobre_ingresos"
    | "cerca_limite"
    | "pronostico_excede"
    | "excedido"
    | "recurrente_subio"
    | "no_presupuestado"
    | "liquidez"
    | "ahorro_minimo"
    | "tope_pct";
  severity: "warning" | "danger";
  category?: string;
  message: string;
};

export type BudgetComparison = {
  month: string;
  source_month: string;
  is_closed: boolean;
  rows: BudgetComparisonRow[];
  totals: {
    presupuesto: number;
    pronostico: number;
    real: number;
    por_clase: Array<{ spend_class: SpendClass; presupuesto: number; pronostico: number; real: number }>;
  };
  income: IncomeRelation;
  alerts: BudgetAlert[];
};

export type MatrixCell = {
  category: string;
  categoryLabel: string;
  grupo: string;
  tone: "in" | "out";
  amount: number;
  detail: Array<{ label: string; amount: number }>;
};

export type MatrixWeek = {
  index: number;
  start: string;
  end: string;
  label: string;
  entradas: number;
  salidas: number;
  neto: number;
  saldo_final: number;
  deuda_msi_restante: number;
  estado: "en_curso" | "proyectado";
  cells: MatrixCell[];
};

export type CashflowMatrix = {
  saldo_inicial: number;
  deuda_msi_inicial: number;
  weeks: MatrixWeek[];
  categorias_activas: Array<{ key: string; label: string; grupo: string; tone: "in" | "out" }>;
  categorias_catalogo: Array<{ key: string; label: string; grupo: string; tone: "in" | "out" }>;
  totales: { entradas: number; salidas: number; neto: number; saldo_final_last: number };
  runway_week_index: number | null;
};

export type FinancialKpis = {
  activos: number;
  pasivos: number;
  neto: number;
  por_cobrar_liquido: number;
  por_cobrar_espejo: number;
  deuda_espejo: number;
  activos_economicos: number;
  pasivos_economicos: number;
  neto_economico: number;
  ldc_total: number;
  ldc_usada: number;
  ldc_pct_uso: number;
  cuentas_count: number;
  proximos_7d_count: number;
  proximos_7d_total: number;
  ingreso_mensual_total: number;
  ingreso_economico_mensual: number;
};

export type PaymentDue = {
  id: string;
  name: string;
  institution: string | null;
  kind: "credit_card" | "credito" | "prestamo";
  next_due_date: string;
  amount: number;
  days_until: number;
  tone: "danger" | "warning" | "muted";
};

export type Movimiento = {
  id: string;
  event_date: string;
  event_type: "inflow" | "outflow";
  name: string;
  amount: number | null;
  category: string | null;
  subcategory: string | null;
  is_recurring: boolean;
  status: "expected" | "confirmed" | "missed" | "cancelled";
  account_id: string | null;
  account_name: string | null;
  added_by_app: boolean;
  /** Proyecto al que pertenece este dinero; null = a ninguno. */
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  /** Traspaso: id que hermana las dos patas (salida y entrada). */
  pair_id: string | null;
  /** Traspaso: cuenta de la otra pata (destino si esta es la salida). */
  pair_account_id: string | null;
  /**
   * Solo en un INGRESO: la deuda que este abono baja.
   *
   * En un egreso ya no se usa —ahí las deudas van en `deudas`, porque pueden
   * ser varias—.
   */
  receivable_id: string | null;
  receivable_debtor: string | null;
  receivable_status: "open" | "partial" | "collected" | "written_off" | null;
  /** Lo que falta por cobrar; el egreso pudo ser mayor si ya abonaron. */
  receivable_amount: number | null;
  /**
   * Solo en un EGRESO: las deudas que salieron de él.
   *
   * Es un arreglo y no un campo porque **un mismo gasto puede repartirse entre
   * varias personas** —pagaste la cena de cuatro y cada quien te debe su
   * parte—. Con lo más común (una sola) la pantalla se comporta igual que
   * antes; con varias enseña el reparto y manda a Por cobrar para tocarlo.
   */
  deudas: Array<{
    id: string;
    deudor: string;
    /** Lo que le falta por pagar a esa persona. */
    monto: number;
    status: string;
  }>;
};

/* Agenda de pagos (/finanzas/pagos) — desembolsos comprometidos */
export type AgendaItem = {
  id: string;
  date: string;
  name: string;
  meta: string;
  tipo: "deuda" | "gasto";
  kind: "card" | "loan" | "msi" | "home" | "bolt";
  amount: number;
  account_id: string | null; // set => pagable con payAction
};

export type PaymentsAgenda = {
  today: string;
  days: number;
  items: AgendaItem[];
  saldo_hoy: number;
  sources: Array<{ id: string; name: string; balance: number }>;
};

export type Forecast = {
  id: string;
  event_date: string;
  event_type: "inflow" | "outflow";
  name: string;
  category: string | null;
  forecast_amount: number;
  actual_id: string | null;
  actual_amount: number | null;
  actual_date: string | null;
  diff: number | null;
};

export type CardTransaction = {
  id: string;
  account_id: string;
  txn_date: string;
  kind: "charge" | "payment";
  amount: number;
  category: string | null;
  subcategory: string | null;
  /** Proyecto al que pertenece este cargo; null = a ninguno. */
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  merchant: string | null;
  notes: string | null;
};

export type RecurringItem = {
  id: string;
  name: string;
  category: string;
  flow: "inflow" | "outflow";
  amount: number;
  cadence: "monthly" | "biweekly";
  day_of_month: number | null;
  day_of_month_2: number | null;
  /** Forma de pago (egreso) o cuenta destino (ingreso). */
  account_id: string | null;
  account_name: string | null;
  active: boolean;
  notes: string | null;
};

/* ---- Créditos (institución, con tabla de amortización) ---- */

export type PagoCredito = {
  id: string;
  paid_on: string;
  amount: number;
  interes: number;
  capital: number;
  extras: number;
  saldo_antes: number | null;
  /** Conceptos extra tal como los nombró el usuario (seguros, comisiones). */
  conceptos: Array<{ label: string; monto: number }>;
  source_account_id: string | null;
  source_name: string | null;
  nota: string | null;
};

/** Corte cotejado con el banco: el saldo real en una fecha. */
export type CorteCredito = {
  id: string;
  as_of: string;
  balance: number;
  payments_made: number | null;
  /** Lo que Kipu calculaba en ese momento (para ver la deriva). */
  estimado: number | null;
  nota: string | null;
};

export type CreditoDetalle = {
  pagos: PagoCredito[];
  /** Conceptos del último pago: plantilla para el siguiente. */
  conceptosPrevios: Array<{ label: string; monto: number }>;
  cortes: CorteCredito[];
  interesesPagados: number;
  capitalPagado: number;
  extrasPagados: number;
  ultimoCorte: CorteCredito | null;
};
