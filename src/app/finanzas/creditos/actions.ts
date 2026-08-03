"use server";

import { revalidatePath } from "next/cache";
import { query, withTx } from "@/lib/db";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import {
  todayMx,
  mxn,
  esLiquida,
  esCredito,
  esPrestamo,
  CREDIT_TYPES,
  frenteDeCredito,
} from "@/lib/finanzas/dominio";
import { aplicarPagoCredito, revertirPagoCredito } from "@/lib/finanzas/creditos";
import { esquemaDatosCredito } from "@/lib/finanzas/esquemas";

export type CreditoState = {
  ok: boolean;
  errors: string[];
  /** Mensaje por campo, para pintarlo junto al control que lo causó. */
  campos?: Record<string, string>;
  /**
   * Lo que se acababa de teclear, devuelto tal cual.
   *
   * React 19 **resetea el formulario** cuando la acción termina, también si
   * terminó en error: sin esto te señala el campo malo y de paso te borra todo
   * lo que habías escrito. Se devuelve para volver a sembrarlo.
   */
  valores?: Record<string, string>;
  /** Sube en cada intento fallido; la pantalla lo usa de `key` para que los
   *  `defaultValue` vuelvan a aplicarse con los valores devueltos. */
  intento?: number;
  aviso?: string;
};

const centavos = (v: FormDataEntryValue | null): number =>
  Math.round((Number(String(v ?? "").replace(/[^0-9.-]/g, "")) || 0) * 100);

const entero = (v: FormDataEntryValue | null): number | null => {
  const n = Number(String(v ?? "").trim());
  return String(v ?? "").trim() !== "" && Number.isFinite(n) ? Math.trunc(n) : null;
};

const numero = (v: FormDataEntryValue | null): number | null => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : null;
};

const fecha = (v: FormDataEntryValue | null): string | null => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

function revalidar(accountId: string) {
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/creditos");
  revalidatePath("/finanzas/pagos");
  revalidatePath("/finanzas/egresos");
  revalidatePath(`/finanzas/cuenta/${accountId}`);
}

/**
 * Registra un pago del crédito. El monto se reparte en interés, capital y
 * otros conceptos (seguros/comisión); solo el capital baja la deuda.
 */
/**
 * Editar un pago = deshacerlo y volverlo a aplicar, en la MISMA transacción.
 *
 * No hay un camino de "actualizar" aparte a propósito: registrar un pago mueve
 * el saldo del crédito, crea el egreso en la cuenta de origen y avanza la
 * mensualidad. Un segundo camino que replicara todo eso se despegaría del
 * original al primer cambio. Así, editar reusa exactamente la lógica que ya
 * está probada, y si algo falla la transacción deshace todo: el pago original
 * se queda como estaba.
 */
export async function editarPagoCreditoAction(
  _prev: CreditoState,
  fd: FormData
): Promise<CreditoState> {
  const pagoId = String(fd.get("pago_id") ?? "").trim();
  if (!pagoId) return { ok: false, errors: ["Pago no identificado"] };
  return pagarCreditoAction(_prev, fd, pagoId);
}

export async function pagarCreditoAction(
  _prev: CreditoState,
  fd: FormData,
  /** Al editar: el pago que se deshace justo antes de aplicar el nuevo. */
  reemplazaPagoId?: string
): Promise<CreditoState> {
  const accountId = String(fd.get("account_id") ?? "").trim();
  const sourceId = String(fd.get("source_id") ?? "").trim();
  const monto = centavos(fd.get("amount"));
  const date = fecha(fd.get("date")) ?? todayMx();
  const nota = String(fd.get("nota") ?? "").trim() || null;
  const proximaMensualidad = centavos(fd.get("proxima_mensualidad")) || null;
  // Cuenta como mensualidad salvo que se desmarque (pago extra).
  const cuentaMensualidad = String(fd.get("mensualidad") ?? "on") === "on";

  // Desglose capturado del estado de cuenta. Si el usuario capturó algo, eso
  // manda: el saldo baja exactamente el capital que dice el banco.
  const capital = centavos(fd.get("capital"));
  const interes = centavos(fd.get("interes"));
  const labels = fd.getAll("concepto_label").map((v) => String(v).trim());
  const montos = fd.getAll("concepto_monto").map((v) => centavos(v));
  const conceptos = labels
    .map((label, i) => ({ label: label || `Concepto ${i + 1}`, centavos: montos[i] ?? 0 }))
    .filter((c) => c.centavos > 0);
  const sumaConceptos = conceptos.reduce((s, c) => s + c.centavos, 0);
  const desglosado = capital + interes + sumaConceptos;

  if (!accountId) return { ok: false, errors: ["Crédito no identificado"] };
  if (monto <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };
  if (desglosado > monto)
    return {
      ok: false,
      errors: [
        `El desglose (${mxn(desglosado / 100)}) no puede pasar del monto del pago (${mxn(monto / 100)})`,
      ],
    };

  const cuentas = await getFinancialAccounts();
  const credito = cuentas.find((a) => a.id === accountId);
  if (!credito || (!esCredito(credito.kind) && !esPrestamo(credito.kind)))
    return { ok: false, errors: ["La cuenta no es un crédito ni un préstamo"] };
  // Un préstamo no tiene tasa ni plazo: el abono baja completo.
  const prestamo = esPrestamo(credito.kind);

  const origen = sourceId ? cuentas.find((a) => a.id === sourceId) : null;
  if (sourceId && (!origen || !esLiquida(origen.kind)))
    return { ok: false, errors: ["El pago sale de una cuenta de débito o efectivo"] };
  let aviso: string | undefined;
  try {
    await withTx(async (q) => {
      // Deshacer primero: devuelve el capital al saldo y el dinero a la cuenta.
      if (reemplazaPagoId) await revertirPagoCredito(q, reemplazaPagoId);

      // Los saldos se leen AQUÍ, ya deshecho lo anterior.
      const [dc] = await q<{ balance_centavos: string }>(
        `SELECT balance_centavos FROM financial_accounts WHERE id = $1`,
        [accountId]
      );
      const saldo = Math.round(Number(dc?.balance_centavos ?? 0));
      if (saldo <= 0) throw new Error("Esta deuda ya está liquidada");

      if (origen) {
        const [do_] = await q<{ balance_centavos: string }>(
          `SELECT balance_centavos FROM financial_accounts WHERE id = $1`,
          [origen.id]
        );
        const disponible = Math.round(Number(do_?.balance_centavos ?? 0));
        if (monto > disponible)
          throw new Error(
            `Saldo insuficiente en ${origen.name}: disponible ${mxn(disponible / 100)}`
          );
      }

      let eventId: string | null = null;
      if (origen) {
        const ev = await q<{ id: string }>(
          `INSERT INTO financial_events
             (event_date, event_type, name, amount_centavos, account_id,
              is_recurring, status, category, metadata)
           VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','creditos',$5::jsonb)
           RETURNING id`,
          [
            date, `Pago ${credito.name}`,
            monto,
            origen.id,
            JSON.stringify({ source: "credito", credito: accountId }),
          ]
        );
        eventId = ev[0].id;
      }

      // Lo que no se desglosó no se pierde: queda como concepto aparte, así
      // capital + intereses + conceptos siempre suma el pago.
      const conceptosFinales = [...conceptos];
      const sinDesglosar = monto - desglosado;
      if (desglosado > 0 && sinDesglosar > 0) {
        conceptosFinales.push({ label: "Sin desglosar", centavos: sinDesglosar });
      }

      const desglose = await aplicarPagoCredito(q, {
        accountId,
        saldoCentavos: saldo,
        montoCentavos: monto,
        date,
        sourceAccountId: origen?.id ?? null,
        eventId,
        avanzarMensualidad: !prestamo && cuentaMensualidad,
        proximoPago: credito.next_due_date,
        nota,
        capturado:
          desglosado > 0 && !prestamo
            ? { capital, interes, conceptos: conceptosFinales }
            : null,
        proximaMensualidadCentavos: prestamo ? null : proximaMensualidad,
      });

      if (desglosado > 0 && capital === 0) {
        aviso =
          "Registraste el pago sin capital: la deuda no bajó (pasa cuando el pago solo cubre intereses y seguros).";
      } else if (desglose.sobrante > 0) {
        aviso = `El crédito quedó liquidado; sobraron ${mxn(desglose.sobrante / 100)} que no se aplicaron.`;
      }
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidar(accountId);
  return { ok: true, errors: [], aviso };
}

/**
 * Cotejo con el banco: fija el saldo real de una fecha y guarda lo que Kipu
 * estimaba, para poder ver la deriva.
 */
export async function cotejarCreditoAction(
  _prev: CreditoState,
  fd: FormData
): Promise<CreditoState> {
  const accountId = String(fd.get("account_id") ?? "").trim();
  const asOf = fecha(fd.get("as_of")) ?? todayMx();
  const saldoBanco = centavos(fd.get("balance"));
  const pagosHechos = entero(fd.get("payments_made"));
  const nota = String(fd.get("nota") ?? "").trim() || null;

  if (!accountId) return { ok: false, errors: ["Crédito no identificado"] };
  if (saldoBanco < 0) return { ok: false, errors: ["El saldo no puede ser negativo"] };

  const cuentas = await getFinancialAccounts();
  const credito = cuentas.find((a) => a.id === accountId);
  if (!credito || (!esCredito(credito.kind) && !esPrestamo(credito.kind)))
    return { ok: false, errors: ["La cuenta no es un crédito ni un préstamo"] };

  const estimado = Math.round(Number(credito.balance) * 100);
  const diferencia = saldoBanco - estimado;

  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO credit_snapshots
           (account_id, as_of, balance_centavos, payments_made, estimado_centavos, nota)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [accountId, asOf, saldoBanco, pagosHechos, estimado, nota]
      );
      await q(
        `UPDATE financial_accounts
            SET balance_centavos = $1,
                balance_as_of = $2,
                installments_paid = COALESCE($3, installments_paid)
          WHERE id = $4`,
        [saldoBanco, asOf, pagosHechos, accountId]
      );
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidar(accountId);
  return {
    ok: true,
    errors: [],
    aviso:
      diferencia === 0
        ? "Kipu ya coincidía con tu banco."
        : `Ajustado ${diferencia > 0 ? "+" : "−"}${mxn(Math.abs(diferencia) / 100)} respecto a lo que Kipu calculaba.`,
  };
}

/** Datos del crédito: tipo, tasa, plazo, mensualidad y fechas de pago. */
export async function guardarDatosCreditoAction(
  _prev: CreditoState,
  fd: FormData
): Promise<CreditoState> {
  const accountId = String(fd.get("account_id") ?? "").trim();
  if (!accountId) return { ok: false, errors: ["Crédito no identificado"] };

  const tipoRaw = String(fd.get("credit_type") ?? "").trim();
  const tipo = CREDIT_TYPES.some((t) => t.key === tipoRaw) ? tipoRaw : null;
  const tasa = numero(fd.get("interest_rate"));
  const cat = numero(fd.get("interest_rate_cat"));
  const plazo = entero(fd.get("installments_total"));
  const pagosHechos = entero(fd.get("installments_paid"));
  const proximaMensualidad = centavos(fd.get("next_due_amount")) || null;
  // El saldo se puede corregir desde aquí; se guarda como cotejo para no
  // perder el rastro de por qué cambió.
  const saldoNuevo = fd.has("balance") ? centavos(fd.get("balance")) : null;
  const diaPago = entero(fd.get("due_day"));
  const proximoPago = fecha(fd.get("next_due_date"));
  const montoOriginal = centavos(fd.get("total_principal")) || null;

  // Las mismas reglas de antes, pero cada mensaje sabe de qué campo salió: la
  // pantalla lo pinta junto al control en vez de dejar la lista al pie.
  const revision = esquemaDatosCredito.safeParse({
    account_id: accountId,
    interest_rate: tasa,
    interest_rate_cat: cat,
    installments_total: plazo,
    installments_paid: pagosHechos,
    due_day: diaPago,
    balance: saldoNuevo,
  });
  if (!revision.success) {
    const campos: Record<string, string> = {};
    for (const p of revision.error.issues) {
      const campo = p.path[0];
      if (typeof campo === "string" && !campos[campo]) campos[campo] = p.message;
    }
    const valores: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (typeof v === "string") valores[k] = v;
    return {
      ok: false,
      errors: revision.error.issues.map((p) => p.message),
      campos,
      valores,
      intento: (_prev.intento ?? 0) + 1,
    };
  }

  const cuentas = await getFinancialAccounts();
  const credito = cuentas.find((a) => a.id === accountId);
  const saldoActual = credito ? Math.round(Number(credito.balance) * 100) : null;
  const cambiaSaldo =
    saldoNuevo != null && saldoActual != null && saldoNuevo !== saldoActual;

  try {
    if (cambiaSaldo) {
      await withTx(async (q) => {
        await q(
          `INSERT INTO credit_snapshots
             (account_id, as_of, balance_centavos, estimado_centavos, nota)
           VALUES ($1,$2,$3,$4,'Ajuste desde Datos del crédito')`,
          [accountId, todayMx(), saldoNuevo, saldoActual]
        );
        await q(
          `UPDATE financial_accounts
              SET balance_centavos = $1, balance_as_of = $2
            WHERE id = $3`,
          [saldoNuevo, todayMx(), accountId]
        );
      });
    }
    await query(
      `UPDATE financial_accounts
          SET credit_type = COALESCE($1, credit_type),
              entity = CASE WHEN $1 IS NULL THEN entity ELSE $2 END,
              interest_rate_tia = $3,
              interest_rate_cat = $4,
              installments_total = $5,
              installments_paid = $6,
              next_due_amount_centavos = $7,
              due_day = $8,
              next_due_date = $9,
              total_principal_centavos = $10
        WHERE id = $11 AND kind = 'credito'`,
      [
        tipo,
        frenteDeCredito(tipo),
        tasa,
        cat,
        plazo,
        pagosHechos,
        proximaMensualidad,
        diaPago,
        proximoPago,
        montoOriginal,
        accountId,
      ]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidar(accountId);
  return { ok: true, errors: [] };
}

/** Borra un pago y devuelve su capital al saldo. */
export async function borrarPagoCreditoAction(accountId: string, pagoId: string) {
  await withTx(async (q) => {
    await revertirPagoCredito(q, pagoId);
  });
  revalidar(accountId);
}
