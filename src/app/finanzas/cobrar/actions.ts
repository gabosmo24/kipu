"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { aplicarCobro, actualizarCobro, registrarDeudor } from "@/lib/finanzas/cobros";

export type ReceivableState = { ok: boolean; errors: string[] };
const TYPES = new Set(["liquid", "mirror_debt", "compensation"]);
const STATUS = new Set(["open", "partial", "collected", "written_off"]);

export async function saveReceivableAction(
  _prev: ReceivableState,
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
  const mesesRaw = Number(String(fd.get("installments_total") ?? ""));
  const meses =
    plan === "msi" && Number.isFinite(mesesRaw) && mesesRaw > 1
      ? Math.min(Math.trunc(mesesRaw), 60)
      : null;

  const errors: string[] = [];
  if (!debtor) errors.push("Deudor requerido");
  if (!concept) errors.push("Concepto requerido");
  if (centavos <= 0) errors.push("El monto debe ser mayor a 0");
  if (plan === "msi" && !meses) errors.push("Los meses deben ser 2 o más");
  if (errors.length) return { ok: false, errors };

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
 * `receivable_id` que faltaba. Se hace así y no copiando datos de uno a otro
 * justamente para que sigan siendo un solo hecho con dos caras.
 *
 * La categoría del egreso pasa a `espejo`: si no, quedaría enlazado pero
 * clasificado como otra cosa, y los totales por categoría dirían que ese dinero
 * fue un gasto normal cuando en realidad te lo van a devolver.
 *
 * El `WHERE` exige que el egreso NO tenga ya un por-cobrar: enlazar sobre uno
 * enlazado movería la deuda de sitio sin que nadie se entere.
 */
export async function enlazarEgresoConCobroAction(
  eventId: string,
  receivableId: string
): Promise<ReceivableState> {
  const ev = String(eventId ?? "").trim();
  const rec = String(receivableId ?? "").trim();
  if (!ev || !rec) return { ok: false, errors: ["Faltan datos para enlazar"] };

  const filas = await query<{ id: string }>(
    `UPDATE financial_events
        SET receivable_id = $1, category = 'espejo'
      WHERE id = $2 AND event_type = 'outflow' AND receivable_id IS NULL
      RETURNING id`,
    [rec, ev]
  );
  if (filas.length === 0)
    return { ok: false, errors: ["Ese egreso ya está enlazado o no existe"] };

  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}

/** Quita el enlace, sin borrar ninguno de los dos. */
export async function desenlazarEgresoAction(eventId: string): Promise<ReceivableState> {
  const ev = String(eventId ?? "").trim();
  if (!ev) return { ok: false, errors: ["Egreso no identificado"] };
  await query(`UPDATE financial_events SET receivable_id = NULL WHERE id = $1`, [ev]);
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  revalidatePath("/finanzas/cobrar");
  return { ok: true, errors: [] };
}
