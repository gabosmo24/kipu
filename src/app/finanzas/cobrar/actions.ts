"use server";

import { revalidatePath } from "next/cache";
import { query, withTx } from "@/lib/db";
import {
  aplicarCobro,
  actualizarCobro,
  registrarDeudor,
  huecoDelEgreso,
  enlazarIngresoComoCobro,
} from "@/lib/finanzas/cobros";
import { esquemaPorCobrar } from "@/lib/finanzas/esquemas";
import { mxn } from "@/lib/finanzas/dominio";

/** Rechazo a media transacción: se lanza para que el ROLLBACK deshaga lo hecho. */
class RechazoEnlace extends Error {}
import { revisar, type EstadoForm } from "@/lib/validacion";

export type ReceivableState = EstadoForm;
const TYPES = new Set(["liquid", "mirror_debt", "compensation"]);
const STATUS = new Set(["open", "partial", "collected", "written_off"]);

export async function saveReceivableAction(
  prev: ReceivableState,
  fd: FormData
): Promise<ReceivableState> {
  const editId = String(fd.get("id") ?? "").trim();
  const debtor = String(fd.get("debtor_name") ?? "").trim();
  const concept = String(fd.get("concept") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const typeRaw = String(fd.get("receivable_type") ?? "liquid");
  const type = TYPES.has(typeRaw) ? typeRaw : "liquid";
  const statusRaw = String(fd.get("status") ?? "open");
  const status = STATUS.has(statusRaw) ? statusRaw : "open";
  const due = String(fd.get("due_date") ?? "").trim() || null;
  const notes = String(fd.get("notes") ?? "").trim() || null;
  // Forma de cobro: una sola exhibición (null) o a N meses.
  const plan = String(fd.get("plan") ?? "single");
  const mesesRaw = String(fd.get("installments_total") ?? "").trim();
  const meses = plan === "msi" ? Math.trunc(Number(mesesRaw)) || null : null;

  const revision = revisar(
    esquemaPorCobrar({ aMeses: plan === "msi" }),
    {
      debtor_name: debtor,
      concept,
      amount: centavos,
      installments_total: mesesRaw === "" ? null : Number(mesesRaw),
    },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  const collectedAt = status === "collected" ? new Date().toISOString() : null;
  try {
    if (editId) {
      await query(
        `UPDATE receivables SET debtor_name=$1, concept=$2, amount_centavos=$3,
           receivable_type=$4, status=$5, due_date=$6, collected_at=$7, notes=$8,
           installments_total=$9 WHERE id=$10`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes, meses, editId]
      );
    } else {
      await query(
        `INSERT INTO receivables (debtor_name, concept, amount_centavos, receivable_type,
           status, due_date, collected_at, notes, installments_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [debtor, concept, centavos, type, status, due, collectedAt, notes, meses]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }
  await registrarDeudor(debtor);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/flujo");
  return { ok: true, errors: [] };
}

/** Archiva un por-cobrar liquidado: sale de la vista sin borrar su historial. */
/**
 * Guarda el orden de los por cobrar dentro de un deudor, y el de los deudores
 * entre sí. Cada uno numera del 1 en adelante en una sola sentencia: o está el
 * orden nuevo completo o el anterior. RLS impide tocar lo de otro usuario.
 */
export async function reordenarCobrosAction(ids: string[]) {
  const limpios = ids.filter((id) => typeof id === "string" && id.length > 0).slice(0, 500);
  if (limpios.length === 0) return;
  await query(
    `UPDATE receivables AS r
        SET orden = v.orden
       FROM UNNEST($1::uuid[]) WITH ORDINALITY AS v(id, orden)
      WHERE r.id = v.id`,
    [limpios]
  );
  revalidatePath("/finanzas/cobrar");
}

/**
 * El orden de los deudores es por sección: la misma persona puede salir en
 * Espejo y en Préstamo, y también en la vista que los junta a todos. Con un
 * solo orden, acomodarla en una la movía en las demás.
 */
export async function reordenarDeudoresAction(seccion: string, nombres: string[]) {
  const s = seccion.trim().slice(0, 40);
  const limpios = nombres.map((n) => n.trim()).filter(Boolean).slice(0, 500);
  if (!s || limpios.length === 0) return;
  await query(
    `INSERT INTO deudor_orden (seccion, nombre, orden)
     SELECT $1, nombre, orden
       FROM UNNEST($2::text[]) WITH ORDINALITY AS v(nombre, orden)
     ON CONFLICT (usuario_id, seccion, nombre) DO UPDATE SET orden = EXCLUDED.orden`,
    [s, limpios]
  );
  revalidatePath("/finanzas/cobrar");
}

export async function archiveReceivableAction(id: string) {
  await query(`UPDATE receivables SET archived_at = now() WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
}

export async function restoreReceivableAction(id: string) {
  await query(`UPDATE receivables SET archived_at = NULL WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
}

export async function deleteReceivableAction(id: string) {
  await query(`DELETE FROM receivables WHERE id = $1`, [id]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/flujo");
}

// Cobra un por-cobrar hacia una cuenta de débito. Las reglas viven en
// `aplicarCobro` para que el registro desde Ingresos se comporte igual.
export async function collectAction(_prev: ReceivableState, fd: FormData): Promise<ReceivableState> {
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const res = await aplicarCobro({
    receivableId: String(fd.get("receivable_id") ?? "").trim(),
    accountId: String(fd.get("account_id") ?? "").trim(),
    centavos: Math.round((Number(amountRaw) || 0) * 100),
    date: String(fd.get("date") ?? "").trim(),
  });
  if (!res.ok) return res;

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/egresos");
  return { ok: true, errors: [] };
}

/**
 * Corrige un abono ya registrado, desde la ficha del por-cobrar.
 *
 * Antes solo se podía desde Ingresos, buscando entre todos los movimientos cuál
 * de los "Cobro Fulano · …" era el que estaba mal. Se corrige donde se ve el
 * problema.
 */
export async function actualizarCobroAction(
  _prev: ReceivableState,
  fd: FormData
): Promise<ReceivableState> {
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const res = await actualizarCobro({
    eventId: String(fd.get("event_id") ?? "").trim(),
    accountId: String(fd.get("account_id") ?? "").trim(),
    centavos: Math.round((Number(amountRaw) || 0) * 100),
    date: String(fd.get("date") ?? "").trim(),
  });
  if (!res.ok) return res;

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/egresos");
  return { ok: true, errors: [] };
}

/**
 * Enlaza un egreso que ya existe con un por-cobrar que ya existe.
 *
 * Sirve en los dos sentidos —desde el por-cobrar eligiendo el gasto, o desde el
 * gasto eligiendo el por-cobrar— porque es la misma operación: poner el
 * `egreso_id` que faltaba. Se hace así y no copiando datos de uno a otro
 * justamente para que sigan siendo un solo hecho con dos caras.
 *
 * **Un gasto admite varias deudas** —pagaste la cena de cuatro—, pero la suma
 * no puede pasar del gasto: eso diría que te deben más de lo que saliste. El
 * tope lo calcula `huecoDelEgreso`, que cuenta el total ORIGINAL de cada deuda
 * y no lo que falta (si no, el hueco crecería solo conforme te van pagando).
 *
 * La categoría del egreso pasa a `espejo`: si no, quedaría enlazado pero
 * clasificado como otra cosa, y los totales por categoría dirían que ese dinero
 * fue un gasto normal cuando en realidad te lo van a devolver.
 */
export async function enlazarEgresoConCobroAction(
  eventId: string,
  receivableId: string
): Promise<ReceivableState> {
  const ev = String(eventId ?? "").trim();
  const rec = String(receivableId ?? "").trim();
  if (!ev || !rec) return { ok: false, errors: ["Faltan datos para enlazar"] };

  try {
    await withTx(async (q) => {
      const deuda = (
        await q<{ total: string }>(
          `SELECT r.amount_centavos + COALESCE((
                    SELECT SUM(a.amount_centavos) FROM financial_events a
                     WHERE a.receivable_id = r.id AND a.event_type = 'inflow'
                  ), 0) AS total
             FROM receivables r WHERE r.id = $1 AND r.archived_at IS NULL`,
          [rec]
        )
      )[0];
      if (!deuda) throw new RechazoEnlace("Ese por cobrar ya no existe");

      // `exceptoId` deja fuera a esta misma deuda: si ya estaba enlazada a otro
      // gasto y se está moviendo, contarla dos veces la haría no caber en
      // ningún lado.
      const espacio = await huecoDelEgreso(ev, { exceptoId: rec, q });
      if (!espacio) throw new RechazoEnlace("Ese egreso ya no existe");

      const total = Number(deuda.total);
      if (total > espacio.hueco) {
        throw new RechazoEnlace(
          espacio.repartido > 0
            ? `No cabe: de ese gasto (${mxn(espacio.gasto / 100)}) ya hay ` +
              `${mxn(espacio.repartido / 100)} repartidos entre otras deudas, y solo ` +
              `quedan ${mxn(espacio.hueco / 100)}. Esta es de ${mxn(total / 100)}.`
            : `No cabe: la deuda es de ${mxn(total / 100)} y el gasto fue de ` +
              `${mxn(espacio.gasto / 100)}. Nadie puede deberte más de lo que saliste.`
        );
      }

      await q(`UPDATE receivables SET egreso_id = $1 WHERE id = $2`, [ev, rec]);
      await q(
        `UPDATE financial_events SET category = 'espejo'
          WHERE id = $1 AND event_type = 'outflow'`,
        [ev]
      );
    });
  } catch (e) {
    if (e instanceof RechazoEnlace) return { ok: false, errors: [e.message] };
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}

/**
 * Marca como abono un ingreso que ya estaba registrado.
 *
 * Para cuando te adelantan dinero **antes** de que exista la deuda: el ingreso
 * ya se capturó en su momento y solo falta decir de qué era.
 */
export async function enlazarIngresoConCobroAction(
  eventId: string,
  receivableId: string
): Promise<ReceivableState> {
  const res = await enlazarIngresoComoCobro(eventId, receivableId);
  if (!res.ok) return res;
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/cobrar");
  revalidatePath("/finanzas/ingresos");
  return { ok: true, errors: [] };
}

/**
 * Quita el enlace entre una deuda y su gasto, sin borrar ninguno de los dos.
 *
 * Va por la deuda y no por el gasto porque un gasto puede tener varias: soltar
 * "el enlace del egreso" se llevaría de golpe a los cuatro deudores.
 *
 * La categoría del gasto **no se toca**. Si le quedan otras deudas sigue siendo
 * espejo; y si se queda sin ninguna, devolverlo a "otros" a sus espaldas
 * cambiaría sus totales por categoría sin que nadie lo pidiera. Se deja como
 * está y el usuario lo edita si quiere.
 */
export async function desenlazarEgresoAction(receivableId: string): Promise<ReceivableState> {
  const rec = String(receivableId ?? "").trim();
  if (!rec) return { ok: false, errors: ["Por cobrar no identificado"] };
  await query(`UPDATE receivables SET egreso_id = NULL WHERE id = $1`, [rec]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}
