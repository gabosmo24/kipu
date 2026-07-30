// Amortización de créditos (sistema francés: pago fijo, interés sobre saldo).
// Funciones puras, sin BD, para poder probarlas y usarlas en cliente y servidor.
//
// Regla del módulo: esto **estima**. El saldo real de Kipu se ancla al último
// corte cotejado con el banco; estas funciones proyectan hacia adelante y sirven
// para desglosar cada pago. Si el banco no coincide, manda el banco.

/** Tasa mensual a partir de la anual en por ciento (10.25 → 0.00854167). */
export function tasaMensual(tasaAnual: number | null | undefined): number {
  const t = Number(tasaAnual);
  if (!Number.isFinite(t) || t <= 0) return 0;
  return t / 100 / 12;
}

/** Interés que genera el saldo en un periodo (mismo redondeo que el desglose). */
export function interesDelPeriodo(saldo: number, tasaAnual: number | null): number {
  return saldo * tasaMensual(tasaAnual);
}

export type Desglose = {
  interes: number;
  capital: number;
  extras: number;
  /** El pago no alcanza a cubrir el interés: la deuda crece. */
  insuficiente: boolean;
  /** El pago excede lo que falta: el sobrante no se aplica. */
  sobrante: number;
};

/**
 * Reparte un pago en centavos. Se trabaja en enteros para que
 * interés + capital + extras sea exactamente el monto pagado.
 */
export function desglosarPago({
  saldoCentavos,
  montoCentavos,
  tasaAnual,
  extrasCentavos = 0,
}: {
  saldoCentavos: number;
  montoCentavos: number;
  tasaAnual: number | null;
  extrasCentavos?: number;
}): Desglose {
  const extras = Math.max(0, Math.min(extrasCentavos, montoCentavos));
  const interes = Math.round(saldoCentavos * tasaMensual(tasaAnual));
  const disponible = montoCentavos - extras;
  // Capital puede salir negativo: si el pago no cubre el interés, la deuda sube.
  let capital = disponible - interes;
  let sobrante = 0;
  if (capital > saldoCentavos) {
    sobrante = capital - saldoCentavos;
    capital = saldoCentavos;
  }
  return { interes, capital, extras, insuficiente: disponible < interes, sobrante };
}

/** Mensualidad del sistema francés. null si los datos no alcanzan. */
export function mensualidadFrancesa(
  principal: number,
  tasaAnual: number | null,
  meses: number
): number | null {
  if (!(principal > 0) || !(meses > 0)) return null;
  const i = tasaMensual(tasaAnual);
  if (i === 0) return principal / meses;
  return (principal * i) / (1 - Math.pow(1 + i, -meses));
}

/**
 * Pagos que faltan para liquidar el saldo con ese pago mensual.
 * null = el pago no cubre el interés, así nunca se liquida.
 */
export function pagosParaLiquidar(
  saldo: number,
  tasaAnual: number | null,
  pagoACapital: number
): number | null {
  if (!(saldo > 0) || !(pagoACapital > 0)) return null;
  const i = tasaMensual(tasaAnual);
  if (i === 0) return Math.ceil(saldo / pagoACapital);
  if (pagoACapital <= saldo * i) return null;
  const n = -Math.log(1 - (saldo * i) / pagoACapital) / Math.log(1 + i);
  // El epsilon evita que un 187.0000000001 de coma flotante se vuelva 188.
  return Math.ceil(n - 1e-7);
}

/** Saldo después de k pagos, partiendo de `saldo`. */
export function saldoTrasPagos(
  saldo: number,
  tasaAnual: number | null,
  pagoACapital: number,
  k: number
): number {
  const i = tasaMensual(tasaAnual);
  if (i === 0) return Math.max(0, saldo - pagoACapital * k);
  const f = Math.pow(1 + i, k);
  return Math.max(0, saldo * f - pagoACapital * ((f - 1) / i));
}

/**
 * Tasa anual (%) que hace que `meses` pagos de `pago` liquiden `saldo`.
 * Sirve para comparar contra la tasa del contrato cuando algo no cuadra.
 */
export function tasaImplicita(saldo: number, pago: number, meses: number): number | null {
  if (!(saldo > 0) || !(pago > 0) || !(meses > 0)) return null;
  if (pago * meses <= saldo) return 0; // ni siquiera cubre el capital
  let lo = 0.0000001;
  let hi = 0.05; // 60% anual
  for (let n = 0; n < 200; n++) {
    const m = (lo + hi) / 2;
    const necesario = (saldo * m) / (1 - Math.pow(1 + m, -meses));
    if (necesario > pago) hi = m;
    else lo = m;
  }
  return ((lo + hi) / 2) * 12 * 100;
}

/** 'YYYY-MM-DD' + n meses, recortando al último día del mes destino. */
export function masMeses(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const destino = new Date(Date.UTC(y, m - 1 + n, 1));
  const ultimo = new Date(
    Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)
  ).getUTCDate();
  destino.setUTCDate(Math.min(d, ultimo));
  return destino.toISOString().slice(0, 10);
}

/**
 * Pagos que faltan cuando la mensualidad crece un % cada 12 pagos (hipotecarios
 * de pago creciente). Se itera porque no hay fórmula cerrada.
 * null = con ese pago no se liquida nunca.
 */
export function pagosParaLiquidarCreciente(
  saldo: number,
  tasaAnual: number | null,
  pagoACapital: number,
  crecimientoAnual: number,
  maxMeses = 1200
): number | null {
  if (!(saldo > 0) || !(pagoACapital > 0)) return null;
  if (!(crecimientoAnual > 0)) return pagosParaLiquidar(saldo, tasaAnual, pagoACapital);
  const i = tasaMensual(tasaAnual);
  let s = saldo;
  let pago = pagoACapital;
  for (let k = 0; k < maxMeses; k++) {
    if (k > 0 && k % 12 === 0) pago *= 1 + crecimientoAnual / 100;
    const capital = pago - s * i;
    if (capital <= 0) return null;
    s -= capital;
    if (s <= 0.005) return k + 1;
  }
  return null;
}

/**
 * Crecimiento anual de la mensualidad (%) que liquidaría el saldo justo en
 * `meses` pagos. Sirve para cotejar contra el contrato cuando el plazo y el
 * pago de hoy no cuadran.
 */
export function crecimientoQueCuadra(
  saldo: number,
  tasaAnual: number | null,
  pagoACapital: number,
  meses: number
): number | null {
  if (!(saldo > 0) || !(pagoACapital > 0) || !(meses > 0)) return null;
  const sinCrecer = pagosParaLiquidar(saldo, tasaAnual, pagoACapital);
  if (sinCrecer != null && sinCrecer <= meses) return 0; // ya alcanza sin crecer
  let lo = 0;
  let hi = 50; // 50% anual
  for (let n = 0; n < 80; n++) {
    const m = (lo + hi) / 2;
    const r = pagosParaLiquidarCreciente(saldo, tasaAnual, pagoACapital, m);
    if (r == null || r > meses) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export type FilaAmortizacion = {
  n: number;
  fecha: string | null;
  pago: number;
  interes: number;
  capital: number;
  extras: number;
  saldo: number;
};

/**
 * Tabla proyectada. `n` arranca en `desdePago` para que la numeración cuadre
 * con los pagos que ya llevas.
 */
export function tablaAmortizacion({
  saldo,
  tasaAnual,
  pago,
  extras = 0,
  desdeFecha,
  desdePago = 1,
  maxFilas = 12,
  crecimientoAnual = 0,
}: {
  saldo: number;
  tasaAnual: number | null;
  pago: number;
  extras?: number;
  desdeFecha?: string | null;
  desdePago?: number;
  maxFilas?: number;
  /** % que sube la mensualidad cada 12 pagos. */
  crecimientoAnual?: number;
}): FilaAmortizacion[] {
  const filas: FilaAmortizacion[] = [];
  let servicio = pago - extras;
  if (!(saldo > 0) || !(servicio > 0)) return filas;
  const i = tasaMensual(tasaAnual);
  let s = saldo;
  for (let k = 0; k < maxFilas && s > 0.005; k++) {
    if (k > 0 && k % 12 === 0 && crecimientoAnual > 0) servicio *= 1 + crecimientoAnual / 100;
    const interes = s * i;
    let capital = servicio - interes;
    if (capital <= 0) break; // no amortiza: no tiene sentido seguir proyectando
    if (capital > s) capital = s;
    const nuevo = s - capital;
    filas.push({
      n: desdePago + k,
      fecha: desdeFecha ? masMeses(desdeFecha, k) : null,
      pago: capital + interes + extras,
      interes,
      capital,
      extras,
      saldo: nuevo,
    });
    s = nuevo;
  }
  return filas;
}

export type Proyeccion = {
  /** Pagos que faltan; null si el pago no amortiza. */
  pagosRestantes: number | null;
  /** Fecha estimada del último pago. */
  fechaLiquidacion: string | null;
  interesesPorPagar: number | null;
  totalPorPagar: number | null;
};

export function proyectar({
  saldo,
  tasaAnual,
  pago,
  extras = 0,
  proximoPago,
  crecimientoAnual = 0,
}: {
  saldo: number;
  tasaAnual: number | null;
  pago: number;
  extras?: number;
  proximoPago?: string | null;
  crecimientoAnual?: number;
}): Proyeccion {
  const servicio = pago - extras;
  const n = pagosParaLiquidarCreciente(saldo, tasaAnual, servicio, crecimientoAnual);
  if (n == null) {
    return {
      pagosRestantes: null,
      fechaLiquidacion: null,
      interesesPorPagar: null,
      totalPorPagar: null,
    };
  }
  // Se recorre la tabla completa: el último pago casi nunca es igual a los otros.
  const filas = tablaAmortizacion({
    saldo,
    tasaAnual,
    pago,
    extras,
    desdeFecha: proximoPago ?? null,
    maxFilas: n,
    crecimientoAnual,
  });
  const intereses = filas.reduce((s, f) => s + f.interes, 0);
  const total = filas.reduce((s, f) => s + f.pago, 0);
  return {
    pagosRestantes: n,
    fechaLiquidacion: proximoPago ? masMeses(proximoPago, n - 1) : null,
    interesesPorPagar: intereses,
    totalPorPagar: total,
  };
}
