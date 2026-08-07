// Núcleo del cobro de un por-cobrar. Lo usan tanto la sección "Por cobrar"
// (botón Cobrar) como "Ingresos" (registrar un ingreso marcado como cobro),
// para que las reglas sean idénticas en ambos lados.

import { query, withTx, type TxQuery } from "@/lib/db";
import { getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn, todayMx, esCredito, esPrestamo } from "@/lib/finanzas/dominio";

export type CobroResult = { ok: boolean; errors: string[] };

/** Guarda (o refresca) al deudor en el catálogo que alimenta el autocompletado. */
export async function registrarDeudor(nombre: string, q?: TxQuery): Promise<void> {
  const n = nombre.trim();
  if (!n) return;
  const sql = `INSERT INTO deudores (nombre) VALUES ($1)
     ON CONFLICT (usuario_id, nombre)
     DO UPDATE SET usos = deudores.usos + 1, ultimo_uso = now()`;
  try {
    if (q) await q(sql, [n]);
    else await query(sql, [n]);
  } catch {
    // Sin la tabla (migración pendiente) el flujo principal no debe romperse.
  }
}

/** Rechazo de una validación que ocurre a media transacción: se lanza para que
 *  el `ROLLBACK` deshaga lo que ya se había tocado. Ver `actualizarCobro`. */
class RechazoCobro extends Error {}

/**
 * Cuánto de un gasto queda sin repartir entre deudas.
 *
 * Un mismo gasto puede repartirse entre varias personas —pagaste la cena de
 * cuatro y cada quien te debe su parte—, pero **la suma no puede pasar del
 * gasto**: eso diría que te deben más dinero del que saliste.
 *
 * La cuenta va contra el **total original** de cada deuda (lo que falta más lo
 * ya cobrado), no contra lo que falta. El monto de una deuda baja con cada
 * abono, así que sumar lo que falta haría que el hueco creciera solo conforme
 * te van pagando: hoy no cabe otro deudor, y mañana —sin haber cambiado nada
 * del gasto— sí. Es el error que hace que la regla parezca funcionar y no.
 *
 * `exceptoId` deja fuera una deuda concreta, para cuando se está editando esa
 * misma y hay que preguntar cuánto cabría sin contarla dos veces.
 */
export async function huecoDelEgreso(
  egresoId: string,
  opciones: { exceptoId?: string; q?: TxQuery } = {}
): Promise<{ gasto: number; repartido: number; hueco: number } | null> {
  const ejecutar = opciones.q ?? query;
  const filas = await ejecutar<{ gasto: number; repartido: string }>(
    `SELECT e.amount_centavos AS gasto,
            COALESCE((
              SELECT SUM(o.amount_centavos + COALESCE((
                       SELECT SUM(a.amount_centavos)
                         FROM financial_events a
                        WHERE a.receivable_id = o.id AND a.event_type = 'inflow'
                     ), 0))
                FROM receivables o
               WHERE o.egreso_id = e.id
                 AND o.archived_at IS NULL
                 AND ($2::uuid IS NULL OR o.id <> $2::uuid)
            ), 0) AS repartido
       FROM financial_events e
      WHERE e.id = $1 AND e.event_type = 'outflow'`,
    [egresoId, opciones.exceptoId ?? null]
  );
  const f = filas[0];
  if (!f) return null;
  const repartido = Number(f.repartido);
  return { gasto: f.gasto, repartido, hueco: f.gasto - repartido };
}

/**
 * Baja el por-cobrar por un abono. Las dos ramas **no son simétricas** y esa
 * asimetría es la que hay que respetar al deshacer (ver `revertirCobro`):
 *
 * - **Liquida**: solo marca `collected`. Deja `amount_centavos` en lo que
 *   faltaba —que es exactamente lo que se cobró— y no toca la fecha.
 * - **Parcial**: resta el abono y, si es a meses, adelanta un mes la fecha
 *   esperada para que el flujo proyecte la siguiente parcialidad.
 */
async function abonarAlPorCobrar(
  q: TxQuery,
  a: { receivableId: string; centavos: number; date: string; full: boolean }
): Promise<void> {
  if (a.full) {
    await q(
      `UPDATE receivables
          SET status='collected', collected_at=$1,
              installments_paid = COALESCE(installments_total, installments_paid)
        WHERE id=$2`,
      [a.date, a.receivableId]
    );
  } else {
    await q(
      `UPDATE receivables
          SET status='partial',
              amount_centavos = amount_centavos - $1,
              installments_paid = LEAST(installments_paid + 1, COALESCE(installments_total, installments_paid + 1)),
              due_date = CASE
                WHEN installments_total > 1 AND due_date IS NOT NULL
                  THEN due_date + INTERVAL '1 month'
                ELSE due_date
              END
        WHERE id=$2`,
      [a.centavos, a.receivableId]
    );
  }
}

/**
 * Si te pagan directo a una tarjeta o a un crédito, además de contarlo como
 * ingreso hay que bajar esa deuda.
 *
 * Débito y efectivo no llevan nada: sus saldos se derivan de los movimientos,
 * así que el propio evento ya los mueve. Estas dos cuentas guardan su saldo, y
 * por eso necesitan una huella aparte —que es justo la que hay que levantar al
 * deshacer el cobro—.
 */
async function huellaEnCuenta(
  q: TxQuery,
  a: {
    kind: string;
    accountId: string;
    centavos: number;
    date: string;
    nombre: string;
    receivableId: string;
  }
): Promise<void> {
  const meta = JSON.stringify({ source: "cobro-app", receivable_id: a.receivableId });
  if (a.kind === "credit_card") {
    await q(
      `INSERT INTO card_transactions
         (account_id, txn_date, kind, amount_centavos, category, merchant, metadata)
       VALUES ($1,$2,'payment',$3,'creditos',$4,$5::jsonb)`,
      [a.accountId, a.date, a.centavos, a.nombre, meta]
    );
  } else if (esCredito(a.kind) || esPrestamo(a.kind)) {
    await q(
      `UPDATE financial_accounts
         SET balance_centavos = GREATEST(0, balance_centavos - $1), balance_as_of = $2
       WHERE id = $3`,
      [a.centavos, a.date, a.accountId]
    );
  }
}

export async function aplicarCobro(input: {
  receivableId: string;
  accountId: string;
  centavos: number;
  date?: string;
  /** Nombre del movimiento; si no viene se arma "Cobro <deudor> · <concepto>". */
  concepto?: string;
}): Promise<CobroResult> {
  const { receivableId, accountId, centavos } = input;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date ?? "") ? input.date! : todayMx();

  if (!receivableId || !accountId)
    return { ok: false, errors: ["Por cobrar y cuenta destino requeridos"] };
  if (centavos <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };

  const accounts = await getFinancialAccounts();
  const account = accounts.find((a) => a.id === accountId);
  if (!account) return { ok: false, errors: ["Cuenta destino no encontrada"] };

  const recvRows = await query<{
    debtor_name: string;
    concept: string;
    amount_centavos: number;
    receivable_type: string;
    status: string;
    installments_total: number | null;
    installments_paid: number;
  }>(
    `SELECT debtor_name, concept, amount_centavos, receivable_type, status,
            installments_total, installments_paid
     FROM receivables WHERE id = $1 AND archived_at IS NULL`,
    [receivableId]
  );
  const recv = recvRows[0];
  if (!recv) return { ok: false, errors: ["Por cobrar no encontrado"] };
  if (recv.status === "collected" || recv.status === "written_off")
    return { ok: false, errors: ["Este por cobrar ya está cerrado"] };
  // Regla clave: nunca cobrar más de lo que resta.
  if (centavos > recv.amount_centavos)
    return {
      ok: false,
      errors: [`El cobro excede el restante (${mxn(recv.amount_centavos / 100)})`],
    };

  const full = centavos === recv.amount_centavos;
  const meta = JSON.stringify({ source: "cobro-app", receivable_id: receivableId });
  const category = recv.receivable_type === "mirror_debt" ? "reembolsos" : "ventas";
  const nombre = input.concepto?.trim() || `Cobro ${recv.debtor_name} · ${recv.concept}`;

  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id, receivable_id,
            is_recurring, status, category, metadata)
         VALUES ($1,'inflow',$2,$3,$4,$5,false,'confirmed',$6,$7::jsonb)`,
        [date, nombre, centavos, accountId, receivableId, category, meta]
      );

      await huellaEnCuenta(q, { kind: account.kind, accountId, centavos, date, nombre, receivableId });
      await abonarAlPorCobrar(q, { receivableId, centavos, date, full });
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  return { ok: true, errors: [] };
}

/**
 * Deshace un cobro: devuelve al por-cobrar lo que ese ingreso le había bajado.
 *
 * Sin esto, borrar el ingreso dejaba la deuda encogida para siempre: el abono
 * desaparecía de los movimientos pero el por-cobrar seguía diciendo que faltaba
 * menos, y como el total original **no se guarda** —se reconstruye sumando lo
 * cobrado— tampoco quedaba rastro de que alguna vez fue más. La deuda se
 * achicaba sola y nada en la pantalla lo delataba.
 *
 * Corre **dentro de la misma transacción** que borra el evento: si se hicieran
 * por separado, un fallo en medio dejaría justo el descuadre que esto viene a
 * evitar.
 *
 * No recibe el monto por parámetro ni recalcula nada a ojo: lee el evento que
 * se va a borrar y cuenta los que quedan. `installments_paid` se reconstruye
 * como **cuántos cobros quedan vivos**, que es lo único que sigue siendo cierto
 * después de borrar uno —restar 1 fallaría con el cobro que liquida de golpe
 * las parcialidades que faltaban—.
 */
export async function revertirCobro(eventId: string, q: TxQuery): Promise<void> {
  const evento = (
    await q<{
      receivable_id: string | null;
      amount_centavos: number;
      event_date: string;
      account_id: string | null;
      kind: string | null;
    }>(
      `SELECT e.receivable_id, e.amount_centavos, e.event_date, e.account_id, a.kind
         FROM financial_events e
         LEFT JOIN financial_accounts a ON a.id = e.account_id
        WHERE e.id = $1 AND e.event_type = 'inflow'`,
      [eventId]
    )
  )[0];
  if (!evento?.receivable_id) return;
  const { receivable_id: recvId, amount_centavos: centavos } = evento;

  const recv = (
    await q<{ status: string; installments_total: number | null }>(
      `SELECT status, installments_total FROM receivables WHERE id = $1`,
      [recvId]
    )
  )[0];
  if (!recv) return;

  const quedan = Number(
    (
      await q<{ n: string }>(
        `SELECT count(*) AS n FROM financial_events
          WHERE receivable_id = $1 AND event_type = 'inflow' AND id <> $2`,
        [recvId, eventId]
      )
    )[0].n
  );

  // El cobro que liquida la deuda se comporta distinto: solo marca
  // `collected` y **no baja `amount_centavos`** —lo deja en lo que faltaba,
  // que es justo lo que se cobró—, ni adelanta la fecha. Así que al deshacerlo
  // no hay que devolver nada ni echar el mes atrás: basta con reabrirlo. Sin
  // esta distinción la deuda salía al doble.
  const eraElQueLiquido = recv.status === "collected";

  await q(
    `UPDATE receivables
        SET amount_centavos = CASE
              WHEN $3::boolean THEN amount_centavos ELSE amount_centavos + $1 END,
            status = CASE WHEN $2::int = 0 THEN 'open' ELSE 'partial' END,
            collected_at = NULL,
            installments_paid = LEAST($2::int, COALESCE(installments_total, $2::int)),
            due_date = CASE
              WHEN $3::boolean = false AND installments_total > 1 AND due_date IS NOT NULL
                THEN due_date - INTERVAL '1 month'
              ELSE due_date
            END
      WHERE id = $4`,
    [centavos, quedan, eraElQueLiquido, recvId]
  );

  // Los saldos de débito y efectivo se derivan de los movimientos, así que
  // borrar el evento ya los deja bien. Estos dos no: el cobro les dejó una
  // huella aparte que hay que levantar a mano.
  if (evento.kind === "credit_card") {
    // No hay columna que ligue el cargo con su evento, así que se busca por lo
    // que lo identifica —misma tarjeta, mismo día, mismo monto, mismo
    // por-cobrar— y se borra uno solo: dos cobros idénticos el mismo día son
    // dos cargos, y llevarse los dos descuadraría la tarjeta.
    await q(
      `DELETE FROM card_transactions WHERE id = (
         SELECT id FROM card_transactions
          WHERE account_id = $1 AND txn_date = $2 AND amount_centavos = $3
            AND kind = 'payment' AND metadata->>'receivable_id' = $4
          LIMIT 1)`,
      [evento.account_id, evento.event_date, centavos, recvId]
    );
  } else if (evento.kind && (esCredito(evento.kind) || esPrestamo(evento.kind))) {
    // Ojo: si al cobrar el saldo topó en 0 (`GREATEST`), aquí vuelve de más.
    // Es preferible a dejarlo de menos, y se corrige con “Cotejar con el banco”.
    await q(
      `UPDATE financial_accounts
          SET balance_centavos = balance_centavos + $1
        WHERE id = $2`,
      [centavos, evento.account_id]
    );
  }
}

/**
 * Marca como abono un ingreso que YA estaba registrado.
 *
 * Pasa cuando te dan dinero **antes** de que exista la deuda: pagas el viaje de
 * tres y uno te había adelantado su parte la semana pasada. Ese ingreso ya está
 * capturado como cualquier otro, y sin esto se quedaba suelto mientras la deuda
 * seguía completa.
 *
 * No crea ningún movimiento —el dinero ya entró y ya movió su cuenta—, solo lo
 * cuelga de la deuda y la baja. La huella en tarjeta o crédito sí se aplica,
 * igual que en un cobro normal: un ingreso suelto a una tarjeta no bajó su
 * deuda, y al volverse cobro tiene que bajarla. Así `revertirCobro` lo deshace
 * igual sin importar por qué camino se creó.
 */
export async function enlazarIngresoComoCobro(
  eventId: string,
  receivableId: string
): Promise<CobroResult> {
  const ev = String(eventId ?? "").trim();
  const rec = String(receivableId ?? "").trim();
  if (!ev || !rec) return { ok: false, errors: ["Faltan datos para enlazar"] };

  try {
    return await withTx(async (q) => {
      const evento = (
        await q<{
          amount_centavos: number;
          event_date: string;
          account_id: string | null;
          kind: string | null;
          name: string;
          receivable_id: string | null;
        }>(
          `SELECT e.amount_centavos, to_char(e.event_date,'YYYY-MM-DD') AS event_date,
                  e.account_id, a.kind, e.name, e.receivable_id
             FROM financial_events e
             LEFT JOIN financial_accounts a ON a.id = e.account_id
            WHERE e.id = $1 AND e.event_type = 'inflow'`,
          [ev]
        )
      )[0];
      if (!evento) throw new RechazoCobro("Ese ingreso ya no existe");
      if (evento.receivable_id)
        throw new RechazoCobro("Ese ingreso ya está enlazado a un por cobrar");

      const recv = (
        await q<{ amount_centavos: number; status: string }>(
          `SELECT amount_centavos, status FROM receivables
            WHERE id = $1 AND archived_at IS NULL`,
          [rec]
        )
      )[0];
      if (!recv) throw new RechazoCobro("Ese por cobrar ya no existe");
      if (recv.status === "collected" || recv.status === "written_off")
        throw new RechazoCobro("Ese por cobrar ya está cerrado");
      if (evento.amount_centavos > recv.amount_centavos)
        throw new RechazoCobro(
          `El ingreso es de ${mxn(evento.amount_centavos / 100)} y solo faltan ` +
            `${mxn(recv.amount_centavos / 100)} por cobrar. Divide el ingreso o ` +
            `corrige el monto de la deuda.`
        );

      await q(
        `UPDATE financial_events SET receivable_id = $1, category = 'reembolsos'
          WHERE id = $2`,
        [rec, ev]
      );
      if (evento.account_id && evento.kind) {
        await huellaEnCuenta(q, {
          kind: evento.kind,
          accountId: evento.account_id,
          centavos: evento.amount_centavos,
          date: evento.event_date,
          nombre: evento.name,
          receivableId: rec,
        });
      }
      await abonarAlPorCobrar(q, {
        receivableId: rec,
        centavos: evento.amount_centavos,
        date: evento.event_date,
        full: evento.amount_centavos === recv.amount_centavos,
      });
      return { ok: true, errors: [] };
    });
  } catch (e) {
    if (e instanceof RechazoCobro) return { ok: false, errors: [e.message] };
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
}

/**
 * Corrige un abono ya registrado: monto, fecha o cuenta destino.
 *
 * No intenta calcular la diferencia contra lo que había —eso obliga a razonar
 * sobre qué rama tomó el cobro original y es donde se cuelan los descuadres—.
 * En vez de eso **lo deshace entero y lo vuelve a aplicar** con los datos
 * nuevos, dentro de una sola transacción. Sale un poco más caro y a cambio no
 * hay un segundo camino que mantener alineado con `aplicarCobro`.
 *
 * De ahí sale gratis la regla de que los abonos nunca superen la deuda: una vez
 * deshecho, el por-cobrar vuelve a valer todo lo que faltaba **incluyendo este
 * abono**, así que basta comparar el monto nuevo contra eso.
 */
export async function actualizarCobro(input: {
  eventId: string;
  accountId: string;
  centavos: number;
  date?: string;
}): Promise<CobroResult> {
  const { eventId, accountId, centavos } = input;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date ?? "") ? input.date! : todayMx();
  if (!accountId) return { ok: false, errors: ["Elige a qué cuenta entró"] };
  if (centavos <= 0) return { ok: false, errors: ["El monto debe ser mayor a 0"] };

  const accounts = await getFinancialAccounts();
  const account = accounts.find((a) => a.id === accountId);
  if (!account) return { ok: false, errors: ["Cuenta destino no encontrada"] };

  try {
    return await withTx(async (q) => {
      // Ojo: `withTx` hace COMMIT con lo que devuelva la función. Devolver
      // `{ok:false}` aquí adentro **no deshace nada**, y como lo primero que
      // se hace es revertir, el rechazo dejaría el por-cobrar restaurado y el
      // abono intacto: contado dos veces. Por eso los rechazos van por
      // excepción, que sí dispara el ROLLBACK.
      const previo = (
        await q<{ receivable_id: string | null; name: string }>(
          `SELECT receivable_id, name FROM financial_events
            WHERE id = $1 AND event_type = 'inflow'`,
          [eventId]
        )
      )[0];
      if (!previo?.receivable_id) throw new RechazoCobro("Cobro no encontrado");
      const recvId = previo.receivable_id;

      await revertirCobro(eventId, q);

      const recv = (
        await q<{ amount_centavos: number }>(
          `SELECT amount_centavos FROM receivables WHERE id = $1`,
          [recvId]
        )
      )[0];
      if (!recv) throw new RechazoCobro("Por cobrar no encontrado");
      if (centavos > recv.amount_centavos)
        throw new RechazoCobro(
          `Con eso los abonos pasarían de la deuda. Contando este, quedan ${mxn(
            recv.amount_centavos / 100
          )} por cobrar.`
        );

      await q(
        `UPDATE financial_events
            SET amount_centavos = $1, account_id = $2, event_date = $3
          WHERE id = $4`,
        [centavos, accountId, date, eventId]
      );
      await huellaEnCuenta(q, {
        kind: account.kind,
        accountId,
        centavos,
        date,
        nombre: previo.name,
        receivableId: recvId,
      });
      await abonarAlPorCobrar(q, {
        receivableId: recvId,
        centavos,
        date,
        full: centavos === recv.amount_centavos,
      });
      return { ok: true, errors: [] };
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
}
