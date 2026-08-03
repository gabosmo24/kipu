// Catálogos + helpers del dominio de finanzas (portado de hermes-pt `flujo.ts`).
// Montos en PESOS aquí; la conversión centavos->pesos vive en queries.ts.

export const GRUPOS = {
  ingresos: "Ingresos",
  fijos: "Egresos fijos",
  variables: "Egresos variables",
  espejo: "Te lo deben",
  otros: "Otros",
} as const;

export type Grupo = keyof typeof GRUPOS;

export type Categoria = {
  key: string;
  label: string;
  grupo: Grupo;
  tone: "in" | "out";
  /** true = la agregó el usuario (se puede borrar). */
  propia?: boolean;
};

/** Catálogo base. El usuario puede sumar filas propias por grupo desde
 *  Presupuesto; el catálogo completo se arma en `lib/finanzas/categorias.ts`. */
export const CATEGORIAS: Categoria[] = [
  { key: "sueldo", label: "Sueldo", grupo: "ingresos", tone: "in" },
  { key: "honorarios", label: "Honorarios", grupo: "ingresos", tone: "in" },
  { key: "vivienda", label: "Vivienda", grupo: "fijos", tone: "out" },
  { key: "creditos", label: "Créditos + Tarjetas", grupo: "fijos", tone: "out" },
  { key: "suscripciones", label: "Suscripciones", grupo: "fijos", tone: "out" },
  { key: "servicios", label: "Servicios básicos", grupo: "fijos", tone: "out" },
  { key: "comida", label: "Comida", grupo: "variables", tone: "out" },
  { key: "transporte", label: "Transporte", grupo: "variables", tone: "out" },
  { key: "salud", label: "Salud", grupo: "variables", tone: "out" },
  { key: "ocio", label: "Ocio", grupo: "variables", tone: "out" },
  { key: "hogar", label: "Hogar", grupo: "variables", tone: "out" },
  // Espejo: lo pagas tú pero es de alguien más; genera un por-cobrar.
  { key: "espejo", label: "Te lo deben", grupo: "espejo", tone: "out" },
  { key: "otros", label: "Otros", grupo: "otros", tone: "out" },
  // Traspaso interno: se EXCLUYE de analítica/flujo (dinero entre cuentas propias).
  { key: "traspaso", label: "Traspaso interno", grupo: "otros", tone: "out" },
];

/** Categorías que la app asigna sola (cobros, reembolsos de empresa, traspasos).
 *  No se ofrecen en los selectores, pero conservan su etiqueta. */
export const CATEGORIAS_SISTEMA: Categoria[] = [
  { key: "reembolsos", label: "Reembolsos", grupo: "ingresos", tone: "in" },
  { key: "ventas", label: "Otros ingresos", grupo: "ingresos", tone: "in" },
  // Claves viejas, por si quedó algún movimiento sin migrar.
  { key: "salario", label: "Sueldo", grupo: "ingresos", tone: "in" },
  { key: "freelance", label: "Honorarios", grupo: "ingresos", tone: "in" },
];

export const CATEGORIA_MAP = new Map(
  [...CATEGORIAS, ...CATEGORIAS_SISTEMA].map((c) => [c.key, c])
);

/** Slug estable para una categoría propia: "Mascotas 🐶" -> "mascotas". */
export function slugCategoria(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Heurística para asignar categoría a un evento por su `name`. No requiere
 *  exactitud absoluta — el usuario puede corregir después. */
export function guessCategory(name: string, eventType: string): string {
  const t = name.toLowerCase();
  if (/(banamex|amex|invex|rappi|bbva|nu\b|santander|yo te presto)/.test(t)) {
    if (/corte/.test(t)) return "otros";
    return "creditos";
  }
  if (/(sueldo|nomina|nómina|salario|quincena)/.test(t)) return "sueldo";
  if (/(freelance|proyecto|consultor|honorario)/.test(t)) return "honorarios";
  if (/(reembolso|comision)/.test(t)) return "reembolsos";
  if (/(venta|mercadopago|mp)/.test(t)) return "ventas";
  if (/(renta|hipoteca|casa|departamento)/.test(t)) return "vivienda";
  if (/(spotify|netflix|apple|icloud|adobe|github|chatgpt|claude|notion)/.test(t))
    return "suscripciones";
  if (/(cfe|telmex|totalplay|izzi|agua|gas|internet|luz|telcel)/.test(t))
    return "servicios";
  if (/(uber|didi|gasolina|gas.olina)/.test(t)) return "transporte";
  if (/(super|rappi.food|walmart|costco|comida|restaurante)/.test(t)) return "comida";
  if (/(medico|farmacia|hospital|dr\.)/.test(t)) return "salud";
  if (/(hogar|mueble|limpieza)/.test(t)) return "hogar";
  if (eventType === "inflow") return "ventas";
  return "otros";
}

/** 'YYYY-MM-DD' de HOY en America/Mexico_City (robusto sin importar la TZ del server). */
export function todayMx(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
  }).format(new Date());
}

/** Date anclado a medianoche UTC del día-calendario MX (nextWeeks usa getUTC*). */
export function nowMx(): Date {
  return new Date(`${todayMx()}T00:00:00Z`);
}

/** Semanas lunes–domingo hacia adelante desde `from`. */
export function nextWeeks(from: Date, count: number = 13) {
  const d = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())
  );
  const day = d.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);

  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const weeks: Array<{ start: string; end: string; label: string; iso: string }> = [];
  for (let i = 0; i < count; i++) {
    const start = new Date(d);
    const end = new Date(d);
    end.setUTCDate(end.getUTCDate() + 6);
    const startIso = start.toISOString().slice(0, 10);
    const endIso = end.toISOString().slice(0, 10);
    const mLbl = meses[start.getUTCMonth()];
    const mEnd = meses[end.getUTCMonth()];
    const label =
      mLbl === mEnd
        ? `${start.getUTCDate()}–${end.getUTCDate()} ${mLbl}`
        : `${start.getUTCDate()} ${mLbl}–${end.getUTCDate()} ${mEnd}`;
    weeks.push({ start: startIso, end: endIso, label, iso: startIso });
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return weeks;
}

export function msiOccurrences(
  cutDay: number,
  fromIso: string,
  toIso: string,
  maxCount: number
): string[] {
  if (maxCount <= 0 || cutDay < 1) return [];
  const from = new Date(`${fromIso}T00:00:00Z`);
  const to = new Date(`${toIso}T00:00:00Z`);
  const out: string[] = [];
  let y = from.getUTCFullYear();
  let m = from.getUTCMonth();
  while (out.length < maxCount) {
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const occ = new Date(Date.UTC(y, m, Math.min(cutDay, daysInMonth)));
    if (occ > to) break;
    if (occ >= from) out.push(occ.toISOString().slice(0, 10));
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return out;
}

export function weeksUntil(from: Date, endIso: string): number {
  const weeks = nextWeeks(from, 60);
  const idx = weeks.findIndex((w) => endIso <= w.end);
  return idx === -1 ? weeks.length : idx + 1;
}

export function weeksToYearEnd(from: Date): number {
  return weeksUntil(from, `${from.getUTCFullYear()}-12-31`);
}

function daysInMonthUtc(y: number, m: number): number {
  return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

function isoAt(y: number, m: number, day: number): string {
  return new Date(Date.UTC(y, m, Math.min(day, daysInMonthUtc(y, m))))
    .toISOString()
    .slice(0, 10);
}

/** Último corte <= `iso`. */
export function cutOnOrBefore(cutDay: number, iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  if (d.getUTCDate() < Math.min(cutDay, daysInMonthUtc(y, m))) {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
  }
  return isoAt(y, m, cutDay);
}

/** Primer corte > `iso`. */
export function cutAfter(cutDay: number, iso: string): string {
  const last = cutOnOrBefore(cutDay, iso);
  const d = new Date(`${last}T00:00:00Z`);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth() + 1;
  if (m > 11) {
    m = 0;
    y += 1;
  }
  return isoAt(y, m, cutDay);
}

/** Fecha límite de pago del estado que corta en `cutIso`. */
export function dueForCut(cutIso: string, cutDay: number, dueDay: number): string {
  const d = new Date(`${cutIso}T00:00:00Z`);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  if (dueDay <= cutDay) {
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return isoAt(y, m, dueDay);
}

export function recurringOccurrences(day: number, fromIso: string, toIso: string): string[] {
  return msiOccurrences(day, fromIso, toIso, 60);
}

/** Suma (o resta) días a una fecha ISO 'YYYY-MM-DD'. */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Último día del mes de esa fecha, en ISO. */
export function finDeMes(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(ultimo).padStart(2, "0")}`;
}

/** Nombre del mes en español ("julio"). */
export function nombreMes(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-MX", {
    month: "long",
    timeZone: "UTC",
  });
}

/** Día y mes cortos ("31 de julio"). */
export function diaYMes(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** Días completos entre dos fechas ISO (negativo si `b` es anterior). */
export function diffDiasIso(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

export function mxn(pesos: number): string {
  return money(pesos, "MXN");
}

/** Formatea un monto en cualquier divisa (para carteras multi-divisa). */
export function money(amount: number, currency: string = "MXN"): string {
  try {
    // narrowSymbol: $ para USD/MXN, € para EUR, ¥ para JPY… en vez de "USD 1,500".
    return amount.toLocaleString("es-MX", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    try {
      return amount.toLocaleString("es-MX", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      /* divisa desconocida → cae al formato simple de abajo */
    }
    return `${amount.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
  }
}

export function mxn2(pesos: number): string {
  return pesos.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Etiquetas legibles de tipo de cuenta (UI Kipu).
export const KIND_LABEL: Record<string, string> = {
  debit: "Débito",
  cash: "Efectivo",
  credit_card: "Tarjeta de crédito",
  credito: "Crédito",
  prestamo: "Préstamo",
  investment: "Inversión",
  bien: "Bien",
  // Alias por si quedó alguna fila con el tipo viejo.
  loan: "Crédito",
};

/** Para encabezados de grupo. "Débito" y "Efectivo" no se pluralizan. */
export const KIND_LABEL_PLURAL: Record<string, string> = {
  debit: "Débito",
  cash: "Efectivo",
  credit_card: "Tarjetas de crédito",
  credito: "Créditos",
  prestamo: "Préstamos",
  investment: "Inversiones",
  bien: "Bienes",
  loan: "Créditos",
};

/**
 * Tipos de crédito. En la UI este catálogo **sustituye al frente** cuando la
 * cuenta es un crédito; el frente se deriva (empresarial → Empresa).
 */
export const CREDIT_TYPES: Array<{ key: string; label: string }> = [
  { key: "personal", label: "Personal" },
  { key: "nomina", label: "Nómina" },
  { key: "automotriz", label: "Automotriz" },
  { key: "hipotecario", label: "Hipotecario" },
  { key: "empresarial", label: "Empresarial" },
  { key: "otro", label: "Otro" },
];

export const CREDIT_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  CREDIT_TYPES.map((t) => [t.key, t.label])
);

/** Frente que le toca a un crédito según su tipo. */
export function frenteDeCredito(creditType: string | null | undefined): string {
  return creditType === "empresarial" ? "empresa" : "personal";
}

/** Crédito de institución, con tabla de amortización. */
export function esCredito(kind: string): boolean {
  return kind === "credito" || kind === "loan";
}

/** Préstamo informal: alguien te prestó y abonas libre, sin tabla. */
export function esPrestamo(kind: string): boolean {
  return kind === "prestamo";
}

/**
 * Lo que toca pagar el próximo periodo de una deuda. En un crédito la
 * mensualidad manda: su saldo total no es el pago del mes.
 */
export function pagoDelPeriodo(a: {
  kind: string;
  next_due_amount: number | null;
  installment_amount: number | null;
  balance: number;
}): number {
  const due = Number(a.next_due_amount ?? 0);
  if (due > 0) return due;
  if (esCredito(a.kind) || esPrestamo(a.kind)) {
    const mens = Number(a.installment_amount ?? 0);
    if (mens > 0) return mens;
    if (esCredito(a.kind)) return 0; // sin mensualidad no se puede suponer el pago
  }
  return Number(a.balance ?? 0);
}

/** Cuentas que representan algo que debes. */
export function esDeuda(kind: string): boolean {
  return kind === "credit_card" || esCredito(kind) || esPrestamo(kind);
}

/** Cuentas de las que sale y entra dinero disponible (débito y efectivo). */
export function esLiquida(kind: string): boolean {
  return kind === "debit" || kind === "cash";
}

/** Cuentas de las que puedes mover dinero (líquidas + inversión). */
export function esActivo(kind: string): boolean {
  return esLiquida(kind) || kind === "investment";
}

/**
 * Bien: casa, auto, terreno. Vale dinero y suma al patrimonio, pero no es
 * dinero disponible: no tiene movimientos ni entra en traspasos ni pagos.
 */
export function esBien(kind: string): boolean {
  return kind === "bien";
}

/** Todo lo que suma a tu patrimonio: cuentas, inversiones y bienes. */
export function sumaPatrimonio(kind: string): boolean {
  return esActivo(kind) || esBien(kind);
}

/**
 * Dónde puede caer el dinero de un cobro: débito, efectivo y tarjeta de
 * crédito. La tarjeta entra porque a alguien sí puede pagarte directo ahí y la
 * deuda baja de verdad.
 *
 * Quedan fuera, y cada una por su motivo:
 * - **Bien** — una casa no recibe dinero. Su valor se captura a mano.
 * - **Inversión** — es dinero tuyo, pero un cobro no aterriza ahí: entra a una
 *   cuenta y de ahí lo inviertes, que son dos movimientos y no uno.
 * - **Crédito y préstamo** — su saldo NO se mueve con movimientos sueltos, sino
 *   con pagos registrados (`aplicarPagoCredito`), que es lo que lleva el
 *   desglose de capital e intereses. Un cobro cobrado ahí se saltaría todo eso
 *   y dejaría el saldo desalineado con el banco.
 */
export function recibeCobro(kind: string): boolean {
  return esLiquida(kind) || kind === "credit_card";
}

// Frentes base. El usuario puede agregar los suyos ("Personalizar"), que se
// guardan en la tabla `frentes`; estos dos siempre están.
export const FRENTES_BASE: Array<{ key: string; label: string }> = [
  { key: "personal", label: "Personal" },
  { key: "empresa", label: "Empresa" },
];

export const ENTITY_LABEL: Record<string, string> = {
  personal: "Personal",
  empresa: "Empresa",
  // Alias por si quedó alguna fila con la clave intermedia.
  persona: "Personal",
};

export const INCOME_TYPE_LABEL: Record<string, string> = {
  fixed: "Fijo",
  variable: "Variable",
  reimbursement: "Reembolso",
  compensatory: "Compensatorio",
  eventual: "Eventual",
};

// Monedas soportadas para carteras (fiat via Frankfurter). Las que no estén
// aquí igual funcionan con tipo de cambio manual.
export const MONEDAS: Array<{ code: string; label: string }> = [
  { code: "MXN", label: "Peso mexicano (MXN)" },
  { code: "USD", label: "Dólar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "Libra (GBP)" },
  { code: "CAD", label: "Dólar canadiense (CAD)" },
  { code: "CHF", label: "Franco suizo (CHF)" },
  { code: "JPY", label: "Yen (JPY)" },
  { code: "BRL", label: "Real (BRL)" },
  { code: "ARS", label: "Peso argentino (ARS)" },
  { code: "COP", label: "Peso colombiano (COP)" },
  { code: "CLP", label: "Peso chileno (CLP)" },
];

export const RECEIVABLE_TYPE_LABEL: Record<string, string> = {
  mirror_debt: "Te lo deben",
  liquid: "Préstamo",
  compensation: "Proyecto / otro",
};

export const GOAL_TYPE_LABEL: Record<string, string> = {
  ahorro: "Ahorrar",
  fondo_emergencia: "Fondo de emergencia",
  compra: "Compra / meta",
  pagar_deuda: "Pagar deuda",
  reducir_gasto: "Reducir gasto",
};
