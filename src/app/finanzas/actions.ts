"use server";

import { revalidatePath } from "next/cache";
import { ES_HEX_TARJETA, aclarar } from "@/lib/finanzas/tarjeta-estilos";
import { query, withTx } from "@/lib/db";
import {
  todayMx,
  guessCategory,
  esActivo,
  esCredito,
  esPrestamo,
  CREDIT_TYPES,
  frenteDeCredito,
  slugCategoria,
  FRENTES_BASE,
  mxn,
} from "@/lib/finanzas/dominio";
import { aplicarCobro, registrarDeudor, revertirCobro } from "@/lib/finanzas/cobros";
import {
  esquemaCuentaNueva,
  esquemaCuentaEditada,
  esquemaMovimiento,
  esquemaTraspaso,
} from "@/lib/finanzas/esquemas";
import { fallo, revisar, type EstadoForm } from "@/lib/validacion";

/** 'YYYY-MM-DD' + n meses (recorta al último día del mes destino). */
function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

const toCentavos = (pesos: string | null): number =>
  Math.round((Number(pesos) || 0) * 100);

const intOrNull = (v: string | null): number | null => {
  const n = Number(v);
  return v && Number.isFinite(n) ? Math.trunc(n) : null;
};

export async function createAccountAction(
  _prev: CuentaState,
  formData: FormData
): Promise<CuentaState> {
  const entity = String(formData.get("entity") ?? "personal");
  const kind = String(formData.get("kind") ?? "debit");
  const name = String(formData.get("name") ?? "").trim();

  const institution = String(formData.get("institution") ?? "").trim() || null;
  // Solo dígitos: se muestra como ····4732 junto al nombre.
  const accountMask =
    String(formData.get("account_mask") ?? "").replace(/\D/g, "").slice(-4) || null;
  const currency = String(formData.get("currency") ?? "MXN").trim().toUpperCase().slice(0, 3) || "MXN";
  const saldoCentavos = toCentavos(formData.get("saldo") as string | null);

  // Débito/inversión: el saldo capturado fija la apertura (el saldo se deriva
  // de ahí + movimientos). Tarjeta/crédito: el saldo es la deuda actual.
  const isAsset = esActivo(kind);
  const openingBalance = saldoCentavos;
  const openingDate = todayMx();

  const creditLimit =
    kind === "credit_card"
      ? toCentavos(formData.get("credit_limit") as string | null) || null
      : null;
  const cutDay = kind === "credit_card" ? intOrNull(formData.get("cut_day") as string | null) : null;
  const dueDay =
    kind === "credit_card" || esCredito(kind) || esPrestamo(kind)
      ? intOrNull(formData.get("due_day") as string | null)
      : null;

  // Crédito: tipo (sustituye al frente), tasa, plazo y mensualidad. El saldo
  // capturado es el corte de arranque cotejado con el banco.
  const esCred = esCredito(kind);
  const tipoRaw = String(formData.get("credit_type") ?? "").trim();
  const creditType = esCred
    ? CREDIT_TYPES.some((t) => t.key === tipoRaw)
      ? tipoRaw
      : "personal"
    : null;
  const tasaRaw = Number(String(formData.get("interest_rate") ?? "").replace(/[^0-9.]/g, ""));
  const tasa = esCred && Number.isFinite(tasaRaw) && tasaRaw > 0 ? tasaRaw : null;
  // El CAT es solo informativo: no entra en ningún cálculo, se guarda para
  // tenerlo a la mano junto a la tasa.
  const catRaw = Number(String(formData.get("interest_rate_cat") ?? "").replace(/[^0-9.]/g, ""));
  const cat = esCred && Number.isFinite(catRaw) && catRaw > 0 ? catRaw : null;
  const plazo = esCred ? intOrNull(formData.get("installments_total") as string | null) : null;
  const pagosHechos = esCred ? intOrNull(formData.get("installments_paid") as string | null) : null;
  const mensualidad = esCred
    ? toCentavos(formData.get("installment_amount") as string | null) || null
    : null;
  const proximoPago =
    esCred && dueDay ? siguienteDiaDelMes(dueDay, openingDate) : null;
  // Bien: el crédito que lo financia (casa ↔ hipotecario).
  const bienCreditoId =
    kind === "bien" ? String(formData.get("bien_credito_id") ?? "").trim() || null : null;

  // Antes esto era `if (!name) return;`: sin nombre no guardaba y no decía
  // nada, mientras la pantalla cerraba el modal igual. Ahora cada problema
  // vuelve pegado a su campo.
  const revision = esquemaCuentaNueva.safeParse({
    name,
    account_mask: accountMask,
    cut_day: cutDay,
    due_day: dueDay,
    interest_rate: tasa,
    interest_rate_cat: cat,
    installments_total: plazo,
    installments_paid: pagosHechos,
    saldo: saldoCentavos / 100,
  });
  if (!revision.success) return fallo(revision.error, formData, _prev);

  await withTx(async (q) => {
    const filas = await q<{ id: string }>(
      // `opening_set_at` va pegado al ancla: con ella, lo que captures HOY —el
      // mismo día en que diste de alta la cuenta— sí se le suma al saldo. Sin
      // hora, todo el día de la apertura quedaba dentro del saldo capturado y
      // el primer movimiento no aparecía hasta el día siguiente. No lleva
      // parámetro propio: sale de si hubo o no fecha de apertura.
      `INSERT INTO financial_accounts
         (entity, kind, name, institution, account_mask, currency, balance_centavos,
          opening_balance_centavos, opening_date, opening_set_at, credit_limit_centavos,
          cut_day, due_day, credit_type, interest_rate_tia, interest_rate_cat,
          installments_total, installments_paid, next_due_amount_centavos,
          next_due_date, bien_credito_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,
               CASE WHEN $9::date IS NULL THEN NULL ELSE now() END,
               $10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING id`,
      [
        esCred ? frenteDeCredito(creditType) : entity,
        kind,
        name,
        institution,
        accountMask,
        currency,
        saldoCentavos,
        openingBalance,
        isAsset ? openingDate : null,
        creditLimit,
        cutDay,
        dueDay,
        creditType,
        tasa,
        cat,
        plazo,
        pagosHechos,
        mensualidad,
        proximoPago,
        bienCreditoId,
      ]
    );
    // El corte de arranque: de aquí parte la amortización.
    if (esCred && saldoCentavos > 0) {
      await q(
        `INSERT INTO credit_snapshots
           (account_id, as_of, balance_centavos, payments_made, estimado_centavos, nota)
         VALUES ($1,$2,$3,$4,NULL,'Corte de arranque')`,
        [filas[0].id, openingDate, saldoCentavos, pagosHechos]
      );
    }
  });
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/creditos");
  revalidatePath("/finanzas/tarjetas");
  return { ok: true, errors: [] };
}

/** Próxima fecha con ese día del mes, a partir de hoy. */
function siguienteDiaDelMes(dia: number, hoy: string): string {
  const [y, m] = hoy.split("-").map(Number);
  const d = Number(hoy.slice(8, 10));
  const mes = dia > d ? m : m + 1;
  const base = new Date(Date.UTC(y, mes - 1, 1));
  const ultimo = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)
  ).getUTCDate();
  base.setUTCDate(Math.min(dia, ultimo));
  return base.toISOString().slice(0, 10);
}

// Archivar = ocultar de listados y cálculos, sin borrar. Se puede restaurar
// desde "Cuentas archivadas" al final de la página de Cuentas.
export async function archiveAccountAction(id: string) {
  await query(
    `UPDATE financial_accounts SET archived_at = now() WHERE id = $1`,
    [id]
  );
  revalidatePath("/finanzas");
}

export async function restoreAccountAction(id: string) {
  await query(`UPDATE financial_accounts SET archived_at = NULL WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
}

/**
 * Guarda el orden en que el usuario acomodó sus tarjetas.
 *
 * Llegan los ids ya en el orden final y se numeran del 0 en adelante. Va todo
 * en una sola sentencia —no un UPDATE por tarjeta— para que el listado nunca se
 * lea a medias: o está el orden nuevo completo, o el anterior.
 *
 * No hace falta comprobar de quién son los ids: la política de RLS no deja
 * tocar filas de otro usuario, así que un id ajeno simplemente no actualiza
 * nada.
 */
export async function reordenarCuentasAction(ids: string[]) {
  const limpios = ids.filter((id) => typeof id === "string" && id.length > 0).slice(0, 200);
  if (limpios.length === 0) return;
  await query(
    `UPDATE financial_accounts AS a
        SET orden = v.orden
       FROM UNNEST($1::uuid[]) WITH ORDINALITY AS v(id, orden)
      WHERE a.id = v.id`,
    [limpios]
  );
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/tarjetas");
}

/** Borra la cuenta de forma definitiva (sus movimientos quedan sin cuenta). */
export async function deleteAccountAction(id: string) {
  await query(`DELETE FROM financial_accounts WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
}

/* ---- Frentes (persona / empresa / los que agregue el usuario) ---- */

export type FrenteState = EstadoForm & { key?: string };

export async function guardarFrenteAction(
  _prev: FrenteState,
  fd: FormData
): Promise<FrenteState> {
  const label = String(fd.get("label") ?? "").trim();
  const keyPrevia = String(fd.get("key") ?? "").trim();
  if (!label)
    return {
      ok: false,
      errors: ["Escribe el nombre del frente"],
      campos: { label: "Escribe el nombre del frente" },
    };
  const key = keyPrevia || slugCategoria(label);
  if (!key) return { ok: false, errors: ["Nombre inválido"] };
  if (!keyPrevia && FRENTES_BASE.some((f) => f.key === key))
    return { ok: false, errors: ["Ese frente ya existe"] };

  try {
    await query(
      `INSERT INTO frentes (key, label) VALUES ($1,$2)
       ON CONFLICT (usuario_id, key) DO UPDATE SET label = EXCLUDED.label`,
      [key, label]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  revalidatePath("/finanzas");
  return { ok: true, errors: [], key };
}

/** Borra un frente propio. Las cuentas que lo usaban pasan a "Personal". */
export async function eliminarFrenteAction(key: string) {
  if (FRENTES_BASE.some((f) => f.key === key)) return;
  await withTx(async (q) => {
    await q(`UPDATE financial_accounts SET entity='personal' WHERE entity=$1`, [key]);
    await q(`DELETE FROM frentes WHERE key=$1`, [key]);
  });
  revalidatePath("/finanzas");
}

/* ---- Movimientos (ingresos / egresos) ---- */

export type MovimientoState = EstadoForm;

// Firma compatible con useActionState: (prevState, formData).
export async function createMovimientoAction(
  prev: MovimientoState,
  fd: FormData
): Promise<MovimientoState> {
  const editId = String(fd.get("id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const type =
    String(fd.get("event_type") ?? "outflow") === "inflow" ? "inflow" : "outflow";
  const name = String(fd.get("name") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const monto = Number(amountRaw) || 0;
  const centavos = Math.round(monto * 100);
  const accountId = String(fd.get("account_id") ?? "").trim() || null;
  let category = String(fd.get("category") ?? "").trim() || null;
  if ((!category || category === "otros") && name) {
    category = guessCategory(name, type);
  }
  const subcategory = String(fd.get("subcategory") ?? "").trim() || null;
  // Etiqueta opcional: a qué proyecto pertenece este dinero.
  const proyectoId = String(fd.get("proyecto_id") ?? "").trim() || null;
  // Al editar solo se tocan los campos que el formulario mandó. El de edición
  // es más corto que el de alta, y sin esto guardar desde ahí borraba en
  // silencio lo que no aparecía en pantalla.
  const traeSub = fd.has("subcategory");
  const traeProyecto = fd.has("proyecto_id");

  // Ingreso marcado como pago de un por-cobrar: se delega a `aplicarCobro`,
  // que valida que no exceda el restante y cierra/abona el por-cobrar.
  const receivableId = String(fd.get("receivable_id") ?? "").trim();
  // Egreso espejo: lo pagas tú pero te lo deben; genera el por-cobrar.
  const espejoDeudor = String(fd.get("espejo_deudor") ?? "").trim();
  // Reparto entre varios: nombres y montos viajan en campos paralelos, en el
  // mismo orden en que se capturaron. Se descartan las filas a medias —quedan
  // al agregar una persona y no llenarla— en vez de rechazar el formulario por
  // un renglón vacío que el usuario ya dio por bueno.
  const nombresReparto = fd.getAll("reparto_nombre").map((v) => String(v).trim());
  const montosReparto = fd.getAll("reparto_monto").map((v) => String(v).trim());
  const reparto = nombresReparto
    .map((nombre, i) => ({
      nombre,
      centavos: Math.round((Number(montosReparto[i]?.replace(/[^0-9.]/g, "")) || 0) * 100),
    }))
    .filter((p) => p.nombre && p.centavos > 0);
  const espejoPlan = String(fd.get("plan") ?? "single");
  const mesesRaw = String(fd.get("installments_total") ?? "").trim();

  const revision = revisar(
    esquemaMovimiento({
      // Se exige deudor solo cuando hay que CREAR el por-cobrar. Viniendo de uno
      // que ya existe (`receivableId`) el deudor ya está puesto, y pedirlo otra
      // vez rechazaba el guardado sin que se entendiera por qué.
      // Con reparto los nombres van en `reparto_nombre`, no en este campo.
      creaPorCobrar:
        category === "espejo" && !editId && !receivableId && reparto.length === 0,
      saldaCobro: !editId && type === "inflow" && !!receivableId,
      aMeses: category === "espejo" && espejoPlan === "msi",
    }),
    {
      name,
      amount: monto,
      event_date: date,
      account_id: accountId,
      espejo_deudor: espejoDeudor,
      installments_total: mesesRaw === "" ? null : Number(mesesRaw),
    },
    fd,
    prev
  );
  if (!revision.ok) return revision;
  const espejoMeses = espejoPlan === "msi" ? revision.datos.installments_total : null;

  if (!editId && type === "inflow" && receivableId) {
    const res = await aplicarCobro({
      receivableId,
      accountId: accountId ?? "",
      centavos,
      date,
      concepto: name,
    });
    if (!res.ok) return res;
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/egresos");
    revalidatePath("/finanzas/ingresos");
    revalidatePath("/finanzas/cobrar");
    if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
    return { ok: true, errors: [] };
  }

  // Egreso creado desde un por-cobrar que ya existía: solo se enlaza. Sin esto
  // se crearía un segundo por-cobrar y la misma deuda saldría dos veces.
  if (!editId && type === "outflow" && category === "espejo" && receivableId) {
    try {
      await withTx(async (q) => {
        const ev = await q<{ id: string }>(
          `INSERT INTO financial_events
             (event_date, event_type, name, amount_centavos, account_id,
              is_recurring, status, category, subcategory, proyecto_id, metadata)
           VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','espejo',$5,$6,
                   '{"source":"claudio","espejo":true}'::jsonb)
           RETURNING id`,
          [date, name, centavos, accountId, subcategory, proyectoId]
        );
        // El enlace vive en la deuda, no en el gasto: así un mismo gasto puede
        // repartirse entre varias personas.
        await q(`UPDATE receivables SET egreso_id = $1 WHERE id = $2`, [
          ev[0].id,
          receivableId,
        ]);
      });
    } catch (e) {
      return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
    }
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/egresos");
    revalidatePath("/finanzas/cobrar");
    if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
    return { ok: true, errors: [] };
  }

  // Gasto repartido entre varias personas: una deuda por cada quien, y lo que
  // sobre es tu parte —no genera deuda porque no te lo debes a ti mismo—.
  if (!editId && type === "outflow" && category === "espejo" && reparto.length > 0) {
    const sumaPartes = reparto.reduce((t, p) => t + p.centavos, 0);
    if (sumaPartes > centavos)
      return {
        ok: false,
        errors: [
          `Las partes suman ${mxn(sumaPartes / 100)} y el gasto es de ` +
            `${mxn(centavos / 100)}. Nadie puede deberte más de lo que saliste.`,
        ],
      };
    try {
      await withTx(async (q) => {
        const ev = await q<{ id: string }>(
          `INSERT INTO financial_events
             (event_date, event_type, name, amount_centavos, account_id,
              is_recurring, status, category, subcategory, proyecto_id, metadata)
           VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','espejo',$5,$6,
                   '{"source":"claudio","espejo":true}'::jsonb)
           RETURNING id`,
          [date, name, centavos, accountId, subcategory, proyectoId]
        );
        for (const p of reparto) {
          await q(
            `INSERT INTO receivables
               (debtor_name, concept, amount_centavos, receivable_type, status,
                due_date, egreso_id)
             VALUES ($1,$2,$3,'mirror_debt','open',$4,$5)`,
            [p.nombre, name, p.centavos, addMonths(date, 1), ev[0].id]
          );
          await registrarDeudor(p.nombre, q);
        }
      });
    } catch (e) {
      return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
    }
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/egresos");
    revalidatePath("/finanzas/cobrar");
    if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
    return { ok: true, errors: [] };
  }

  if (!editId && type === "outflow" && category === "espejo" && espejoDeudor) {
    try {
      await withTx(async (q) => {
        const ev = await q<{ id: string }>(
          `INSERT INTO financial_events
             (event_date, event_type, name, amount_centavos, account_id,
              is_recurring, status, category, subcategory, proyecto_id, metadata)
           VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','espejo',$5,$6,
                   '{"source":"claudio","espejo":true}'::jsonb)
           RETURNING id`,
          [date, name, centavos, accountId, subcategory, proyectoId]
        );
        // La deuda nace por el total del gasto y apuntando a él. Si después se
        // reparte entre más personas, se le baja el monto a ésta y se agregan
        // las otras; el tope de `huecoDelEgreso` lo cuida.
        await q(
          `INSERT INTO receivables
             (debtor_name, concept, amount_centavos, receivable_type, status,
              due_date, installments_total, egreso_id)
           VALUES ($1,$2,$3,'mirror_debt','open',$4,$5,$6)`,
          [espejoDeudor, name, centavos, addMonths(date, 1), espejoMeses, ev[0].id]
        );
        await registrarDeudor(espejoDeudor, q);
      });
    } catch (e) {
      return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
    }
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/egresos");
    revalidatePath("/finanzas/cobrar");
    if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
    return { ok: true, errors: [] };
  }

  try {
    if (editId) {
      const sets = [
        "event_date = $1",
        "event_type = $2",
        "name = $3",
        "amount_centavos = $4",
        "account_id = $5",
        "category = $6",
      ];
      const params: unknown[] = [date, type, name, centavos, accountId, category];
      if (traeSub) {
        params.push(subcategory);
        sets.push(`subcategory = $${params.length}`);
      }
      if (traeProyecto) {
        params.push(proyectoId);
        sets.push(`proyecto_id = $${params.length}`);
      }
      params.push(editId);
      await query(
        `UPDATE financial_events SET ${sets.join(", ")} WHERE id = $${params.length}`,
        params
      );

      // Si el egreso trae un por-cobrar colgado, se le pasan el concepto, el
      // monto y —si vino en el formulario— el deudor: son la misma deuda vista
      // de dos lados y no deben separarse.
      //
      // **Salvo que ya hayan abonado algo.** El monto del por-cobrar es lo que
      // FALTA, no lo que costó: en cuanto entra un cobro deja de ser una copia
      // del egreso y pasa a ser un saldo vivo. Pisarlo ahí borraría los abonos
      // registrados. Por eso solo se sincroniza mientras esté intacto, y el
      // concepto —que no es un saldo— siempre.
      // Ojo: el monto solo se copia cuando el gasto tiene UNA sola deuda. Con
      // varias personas, copiarle el total a cada una multiplicaría la deuda
      // por el número de deudores.
      await query(
        `UPDATE receivables r
            SET concept = $1,
                amount_centavos = CASE
                  WHEN r.status = 'open' AND r.installments_paid = 0
                       AND (SELECT count(*) FROM receivables o
                             WHERE o.egreso_id = r.egreso_id
                               AND o.archived_at IS NULL) = 1
                  THEN $2 ELSE r.amount_centavos END,
                debtor_name = COALESCE(NULLIF($4, ''), r.debtor_name)
          WHERE r.egreso_id = $3`,
        [name, centavos, editId, espejoDeudor]
      );
    } else {
      await query(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id,
            is_recurring, status, category, subcategory, proyecto_id, metadata)
         VALUES ($1,$2,$3,$4,$5, false, 'confirmed', $6,$7,$8, '{"source":"claudio"}'::jsonb)`,
        [date, type, name, centavos, accountId, category, subcategory, proyectoId]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/proyectos");
  if (accountId) revalidatePath(`/finanzas/cuenta/${accountId}`);
  return { ok: true, errors: [] };
}

export async function deleteMovimientoAction(id: string) {
  // Si es un traspaso, se borran sus dos patas: dejar una sola descuadra saldos.
  const rows = await query<{ pair: string | null }>(
    `SELECT metadata->>'pair' AS pair FROM financial_events WHERE id = $1`,
    [id]
  );
  const pair = rows[0]?.pair;
  await withTx(async (q) => {
    // Un ingreso que cobraba un por-cobrar deja de existir: la deuda tiene que
    // volver a subir lo mismo. Va en la transacción del borrado, no antes ni
    // después, para que no pueda quedarse a medias.
    await revertirCobro(id, q);
    if (pair) {
      await q(`DELETE FROM financial_events WHERE metadata->>'pair' = $1`, [pair]);
    } else {
      await q(`DELETE FROM financial_events WHERE id = $1`, [id]);
    }
  });
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/cobrar");
}

/** Edita un traspaso: cuentas, monto y fecha. El concepto se arma solo. */
export async function updateTraspasoAction(
  prev: TransferState,
  fd: FormData
): Promise<TransferState> {
  const pair = String(fd.get("pair_id") ?? "").trim();
  const from = String(fd.get("from_account_id") ?? "").trim();
  const to = String(fd.get("to_account_id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);

  // El par viaja oculto: no hay campo que corregir.
  if (!pair) return { ok: false, errors: ["Traspaso no identificado"] };
  const revision = revisar(
    esquemaTraspaso,
    { from_account_id: from, to_account_id: to, amount: centavos },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  const accs = await query<{ id: string; name: string; kind: string }>(
    `SELECT id, name, kind FROM financial_accounts WHERE id IN ($1, $2)`,
    [from, to]
  );
  const fromAcc = accs.find((a) => a.id === from);
  const toAcc = accs.find((a) => a.id === to);
  if (!fromAcc || !toAcc) return { ok: false, errors: ["Cuenta no encontrada"] };
  const OK = ["debit", "cash", "investment"];
  if (!OK.includes(fromAcc.kind) || !OK.includes(toAcc.kind)) {
    return { ok: false, errors: ["El traspaso es solo entre cuentas de débito, efectivo o inversión"] };
  }

  try {
    await withTx(async (q) => {
      await q(
        `UPDATE financial_events
           SET event_date=$1, amount_centavos=$2, account_id=$3, name=$4
         WHERE metadata->>'pair' = $5 AND event_type='outflow'`,
        [date, centavos, from, `Traspaso → ${toAcc.name}`, pair]
      );
      await q(
        `UPDATE financial_events
           SET event_date=$1, amount_centavos=$2, account_id=$3, name=$4
         WHERE metadata->>'pair' = $5 AND event_type='inflow'`,
        [date, centavos, to, `Traspaso ← ${fromAcc.name}`, pair]
      );
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/ingresos");
  return { ok: true, errors: [] };
}

/* ---- Traspaso entre cuentas propias (débito/inversión) ---- */

export type TransferState = EstadoForm;

export async function transferAction(
  prev: TransferState,
  fd: FormData
): Promise<TransferState> {
  const from = String(fd.get("from_account_id") ?? "").trim();
  const to = String(fd.get("to_account_id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const note = String(fd.get("name") ?? "").trim();

  const revision = revisar(
    esquemaTraspaso,
    { from_account_id: from, to_account_id: to, amount: centavos },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  const accs = await query<{ id: string; name: string; kind: string }>(
    `SELECT id, name, kind FROM financial_accounts WHERE id IN ($1, $2)`,
    [from, to]
  );
  const fromAcc = accs.find((a) => a.id === from);
  const toAcc = accs.find((a) => a.id === to);
  if (!fromAcc || !toAcc) return { ok: false, errors: ["Cuenta no encontrada"] };
  const OK = ["debit", "cash", "investment"];
  if (!OK.includes(fromAcc.kind) || !OK.includes(toAcc.kind)) {
    return { ok: false, errors: ["El traspaso es solo entre cuentas de débito/inversión"] };
  }

  const meta = JSON.stringify({ source: "transfer", pair: crypto.randomUUID() });
  const outName = note || `Traspaso → ${toAcc.name}`;
  const inName = note || `Traspaso ← ${fromAcc.name}`;
  try {
    await withTx(async (q) => {
      await q(
        `INSERT INTO financial_events (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, category, metadata)
         VALUES ($1,'outflow',$2,$3,$4,false,'confirmed','traspaso',$5::jsonb)`,
        [date, outName, centavos, from, meta]
      );
      await q(
        `INSERT INTO financial_events (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, category, metadata)
         VALUES ($1,'inflow',$2,$3,$4,false,'confirmed','traspaso',$5::jsonb)`,
        [date, inName, centavos, to, meta]
      );
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  return { ok: true, errors: [] };
}

/* ---- Editar una cuenta (incluye datos de tarjeta y deuda espejo) ---- */

/** Compartido por el alta y la edición: las dos pantallas pintan los mismos
 *  errores por campo. */
export type CuentaState = EstadoForm;

export async function updateAccountAction(
  _prev: CuentaState,
  fd: FormData
): Promise<CuentaState> {
  const id = String(fd.get("id") ?? "").trim();
  const name = String(fd.get("name") ?? "").trim();
  // "Datos inválidos" no decía cuál: la cuenta no identificada es cosa nuestra
  // —el id viaja oculto— y el nombre es del usuario, así que van por separado.
  if (!id) return { ok: false, errors: ["Cuenta no identificada"] };

  const institution = String(fd.get("institution") ?? "").trim() || null;
  const currency = String(fd.get("currency") ?? "MXN").trim().toUpperCase().slice(0, 3) || "MXN";
  const account_mask = String(fd.get("account_mask") ?? "").replace(/\D/g, "").slice(-4) || null;
  let entity = String(fd.get("entity") ?? "").trim() || "personal";
  // En un crédito el campo del frente es el tipo de crédito: el frente se deriva.
  const tipoCred = String(fd.get("credit_type") ?? "").trim();
  const creditType = CREDIT_TYPES.some((t) => t.key === tipoCred) ? tipoCred : null;
  if (creditType) entity = frenteDeCredito(creditType);
  // Bien ligado a su crédito: "" = sin crédito.
  const bienCredito = fd.has("bien_credito_id")
    ? String(fd.get("bien_credito_id") ?? "").trim() || null
    : undefined;
  // Deuda espejo: quién paga realmente esta deuda (vacío = la pagas tú).
  const mirror_holder = String(fd.get("mirror_holder") ?? "").trim() || null;

  const creditLimit = fd.get("credit_limit")
    ? Math.round((Number(String(fd.get("credit_limit")).replace(/[^0-9.]/g, "")) || 0) * 100) || null
    : null;
  const cutDay = intOrNull(fd.get("cut_day") as string | null);
  const dueDay = intOrNull(fd.get("due_day") as string | null);
  const nextDueRaw = String(fd.get("next_due_date") ?? "").trim();
  const nextDueDate = /^\d{4}-\d{2}-\d{2}$/.test(nextDueRaw) ? nextDueRaw : null;
  const nextDueAmount = fd.get("next_due_amount")
    ? Math.round((Number(String(fd.get("next_due_amount")).replace(/[^0-9.]/g, "")) || 0) * 100) || null
    : null;

  const revision = esquemaCuentaEditada.safeParse({
    name,
    account_mask,
    cut_day: cutDay,
    due_day: dueDay,
  });
  if (!revision.success) return fallo(revision.error, fd, _prev);

  try {
    await query(
      `UPDATE financial_accounts
         SET name=$1, institution=$2, currency=$3, account_mask=$4, mirror_holder=$5,
             credit_limit_centavos=$6, cut_day=$7, due_day=$8,
             next_due_date=$9, next_due_amount_centavos=$10, entity=$11,
             credit_type=COALESCE($12, credit_type),
             bien_credito_id = CASE WHEN $14 THEN $13 ELSE bien_credito_id END
       WHERE id=$15`,
      [
        name, institution, currency, account_mask, mirror_holder,
        creditLimit, cutDay, dueDay, nextDueDate, nextDueAmount, entity,
        creditType, bienCredito ?? null, bienCredito !== undefined, id,
      ]
    );
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/tarjetas");
  revalidatePath("/finanzas/creditos");
  revalidatePath(`/finanzas/cuenta/${id}`);
  return { ok: true, errors: [] };
}

/**
 * Guarda el degradado de una tarjeta. Los tonos oscuros se aclaran en vez de
 * rechazarse: el contenido de la tarjeta va en oscuro encima y tiene que
 * seguir leyéndose.
 */
export async function guardarEstiloTarjetaAction(
  accountId: string,
  a: string | null,
  b: string | null,
  metalico: boolean
) {
  const validos = a && b && ES_HEX_TARJETA.test(a) && ES_HEX_TARJETA.test(b);
  await query(
    `UPDATE financial_accounts SET color_a = $1, color_b = $2, metalico = $3 WHERE id = $4`,
    [validos ? aclarar(a) : null, validos ? aclarar(b) : null, metalico, accountId]
  );
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/tarjetas");
  revalidatePath(`/finanzas/cuenta/${accountId}`);
}
