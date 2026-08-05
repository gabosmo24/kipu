"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx, guessCategory } from "@/lib/finanzas/dominio";
import { esquemaPronostico, esquemaPronosticoReal } from "@/lib/finanzas/esquemas";
import { revisar, type EstadoForm } from "@/lib/validacion";

export type ForecastState = EstadoForm;

function revalidate() {
  revalidatePath("/finanzas/pronosticos");
  revalidatePath("/finanzas/flujo");
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/ingresos");
  revalidatePath("/finanzas/egresos");
}

// Crea o edita un pronóstico (estimado). is_forecast=true, status='expected'.
export async function createForecastAction(
  prev: ForecastState,
  fd: FormData
): Promise<ForecastState> {
  const editId = String(fd.get("id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const type = String(fd.get("event_type") ?? "outflow") === "inflow" ? "inflow" : "outflow";
  const name = String(fd.get("name") ?? "").trim();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  let category = String(fd.get("category") ?? "").trim() || null;
  if ((!category || category === "otros") && name) category = guessCategory(name, type);

  const revision = revisar(
    esquemaPronostico,
    { name, amount: centavos, event_date: date },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  if (editId) {
    await query(
      `UPDATE financial_events
         SET event_date=$1, event_type=$2, name=$3, amount_centavos=$4, category=$5
       WHERE id=$6 AND is_forecast = true`,
      [date, type, name, centavos, category, editId]
    );
  } else {
    await query(
      `INSERT INTO financial_events
         (event_date, event_type, name, amount_centavos, is_recurring, status, is_forecast, category, metadata)
       VALUES ($1,$2,$3,$4,false,'expected',true,$5,'{"source":"forecast"}'::jsonb)`,
      [date, type, name, centavos, category]
    );
  }
  revalidate();
  return { ok: true, errors: [] };
}

// Registra el importe REAL de un pronóstico (hereda tipo/nombre/categoría).
export async function registerActualAction(
  prev: ForecastState,
  fd: FormData
): Promise<ForecastState> {
  const forecastId = String(fd.get("forecast_id") ?? "").trim();
  const date = String(fd.get("event_date") ?? "").trim() || todayMx();
  const amountRaw = String(fd.get("amount") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(amountRaw) || 0) * 100);
  const accountId = String(fd.get("account_id") ?? "").trim() || null;

  // El id viaja oculto: no hay campo que corregir.
  if (!forecastId) return { ok: false, errors: ["Pronóstico no identificado"] };
  const revision = revisar(esquemaPronosticoReal, { amount: centavos }, fd, prev);
  if (!revision.ok) return revision;

  const fcRows = await query<{ event_type: string; name: string; category: string | null }>(
    `SELECT event_type, name, category FROM financial_events WHERE id = $1 AND is_forecast = true`,
    [forecastId]
  );
  const fc = fcRows[0];
  if (!fc) return { ok: false, errors: ["Pronóstico no encontrado"] };

  // Si este pronóstico ya había generado un movimiento y sólo se desvinculó,
  // se reutiliza en vez de crear otro: así marcar/desvincular no duplica.
  const huerfano = await query<{ id: string }>(
    `SELECT id FROM financial_events
     WHERE is_forecast = false AND forecast_id IS NULL
           AND (metadata->>'forecast_origin' = $1
                OR (name = $2 AND event_type = $3 AND metadata->>'source' = 'forecast_actual'))
     ORDER BY event_date DESC
     LIMIT 1`,
    [forecastId, fc.name, fc.event_type]
  );

  if (huerfano[0]) {
    await query(
      `UPDATE financial_events
         SET event_date=$1, amount_centavos=$2, account_id=$3, forecast_id=$4,
             status='confirmed'
       WHERE id=$5`,
      [date, centavos, accountId, forecastId, huerfano[0].id]
    );
  } else {
    await query(
      `INSERT INTO financial_events
         (event_date, event_type, name, amount_centavos, account_id, is_recurring, status, forecast_id, category, metadata)
       VALUES ($1,$2,$3,$4,$5,false,'confirmed',$6,$7,
               jsonb_build_object('source','forecast_actual','forecast_origin',$8::text))`,
      [date, fc.event_type, fc.name, centavos, accountId, forecastId, fc.category, forecastId]
    );
  }
  revalidate();
  return { ok: true, errors: [] };
}

export async function deleteForecastAction(id: string) {
  await query(`DELETE FROM financial_events WHERE id = $1 AND is_forecast = true`, [id]);
  revalidate();
}

// Camino (b): enlaza un movimiento real existente a un pronóstico.
export async function linkActualAction(forecastId: string, eventId: string) {
  await query(`UPDATE financial_events SET forecast_id = $1 WHERE id = $2`, [forecastId, eventId]);
  revalidate();
}

/** Desvincula el real de su pronóstico. Con `borrar`, además elimina el
 *  movimiento, para dejar el pronóstico como si nunca se hubiera registrado. */
export async function unlinkActualAction(eventId: string, borrar = false) {
  if (borrar) {
    await query(`DELETE FROM financial_events WHERE id = $1 AND is_forecast = false`, [eventId]);
  } else {
    await query(`UPDATE financial_events SET forecast_id = NULL WHERE id = $1`, [eventId]);
  }
  revalidate();
}
