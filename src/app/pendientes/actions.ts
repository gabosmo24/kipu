"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { todayMx, guessCategory } from "@/lib/finanzas/dominio";
import { revisar, type EstadoForm } from "@/lib/validacion";
import {
  esquemaTarea,
  esquemaBloque,
  esquemaProyecto,
  esquemaPagoTarea,
} from "@/lib/pendientes-esquemas";

function revalidar() {
  revalidatePath("/pendientes");
  revalidatePath("/");
  revalidatePath("/calendario"); // los bloques de tiempo se ven ahí
}

/**
 * Deja la tarea con exactamente las etiquetas que vengan en el formulario.
 * Las que el usuario escribe y no existen se crean sobre la marcha.
 */
async function guardarEtiquetas(tareaId: number, nombres: string[]) {
  const limpios = [...new Set(nombres.map((n) => n.trim()).filter(Boolean))].slice(0, 12);
  await query(`DELETE FROM tarea_etiquetas WHERE tarea_id = $1`, [tareaId]);
  for (const nombre of limpios) {
    // ON CONFLICT no aplica sobre un índice con lower(), así que se busca antes.
    const existentes = await query<{ id: number }>(
      `SELECT id FROM etiquetas WHERE lower(nombre) = lower($1)`,
      [nombre]
    );
    const id =
      existentes[0]?.id ??
      (
        await query<{ id: number }>(
          `INSERT INTO etiquetas (nombre) VALUES ($1) RETURNING id`,
          [nombre]
        )
      )[0].id;
    await query(
      `INSERT INTO tarea_etiquetas (tarea_id, etiqueta_id) VALUES ($1,$2)
       ON CONFLICT DO NOTHING`,
      [tareaId, id]
    );
  }
}

/**
 * Deja la tarea dependiendo exactamente de los ids que vengan. Se descartan la
 * propia tarea y las que la tienen a ella como dependencia (evita el ciclo
 * A→B→A, que dejaría a las dos bloqueadas para siempre).
 */
async function guardarDependencias(tareaId: number, ids: number[]) {
  await query(`DELETE FROM tarea_dependencias WHERE tarea_id = $1`, [tareaId]);
  const limpios = [...new Set(ids.filter((n) => Number.isFinite(n) && n !== tareaId))].slice(0, 20);
  if (limpios.length === 0) return;
  await query(
    `INSERT INTO tarea_dependencias (tarea_id, depende_de_id)
     SELECT $1, x FROM unnest($2::bigint[]) x
      WHERE EXISTS (SELECT 1 FROM tareas WHERE id = x)
        AND NOT EXISTS (
          SELECT 1 FROM tarea_dependencias
           WHERE tarea_id = x AND depende_de_id = $1)
     ON CONFLICT DO NOTHING`,
    [tareaId, limpios]
  );
}

const leerEtiquetas = (fd: FormData) => fd.getAll("etiqueta").map(String);
const leerDependencias = (fd: FormData) =>
  fd.getAll("depende_de").map((v) => Number(String(v)));

const PRIORIDADES = new Set(["baja", "media", "alta"]);
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export type TareaState = EstadoForm;

// Alta completa: título, proyecto, prioridad, fecha límite, notas y subtareas.
export async function crearTareaAction(prev: TareaState, fd: FormData): Promise<TareaState> {
  const titulo = String(fd.get("titulo") ?? "").trim();
  const proyecto_id = String(fd.get("proyecto_id") ?? "").trim() || null;
  const prioridad = PRIORIDADES.has(String(fd.get("prioridad"))) ? String(fd.get("prioridad")) : "media";
  const fechaRaw = String(fd.get("fecha_limite") ?? "").trim();
  const notas = String(fd.get("notas") ?? "").trim() || null;
  const { montoCentavos, categoria, esPago } = leerPago(fd);
  const subtareas = fd.getAll("subtarea").map((s) => String(s).trim()).filter(Boolean);

  const revision = revisar(
    esquemaTarea({ esPago }),
    { titulo, fecha_limite: fechaRaw, monto: montoCentavos },
    fd,
    prev
  );
  if (!revision.ok) return revision;
  const fecha_limite = fechaOk(fechaRaw) ? fechaRaw : null;

  const rows = await query<{ id: number }>(
    `INSERT INTO tareas (titulo, proyecto_id, prioridad, fecha_limite, notas, monto_centavos, categoria)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [titulo, proyecto_id, prioridad, fecha_limite, notas, montoCentavos, categoria]
  );
  const padre = rows[0].id;
  for (const st of subtareas.slice(0, 20)) {
    await query(
      `INSERT INTO tareas (titulo, proyecto_id, tarea_padre_id, prioridad) VALUES ($1,$2,$3,'media')`,
      [st, proyecto_id, padre]
    );
  }
  await guardarEtiquetas(padre, leerEtiquetas(fd));
  await guardarDependencias(padre, leerDependencias(fd));
  revalidar();
  return { ok: true, errors: [] };
}

export async function editarTareaAction(prev: TareaState, fd: FormData): Promise<TareaState> {
  const id = Number(fd.get("id"));
  // Esto no es de ningún campo: el id viaja oculto y el usuario no puede
  // corregirlo. Antes iba junto con el título en un "Datos inválidos" que no
  // decía cuál de los dos faltaba.
  if (!id) return { ok: false, errors: ["Pendiente no identificado"] };
  const titulo = String(fd.get("titulo") ?? "").trim();
  const proyecto_id = String(fd.get("proyecto_id") ?? "").trim() || null;
  const prioridad = PRIORIDADES.has(String(fd.get("prioridad"))) ? String(fd.get("prioridad")) : "media";
  const fechaRaw = String(fd.get("fecha_limite") ?? "").trim();
  const notas = String(fd.get("notas") ?? "").trim() || null;
  const { montoCentavos, categoria, esPago } = leerPago(fd);

  const revision = revisar(
    esquemaTarea({ esPago }),
    { titulo, fecha_limite: fechaRaw, monto: montoCentavos },
    fd,
    prev
  );
  if (!revision.ok) return revision;
  const fecha_limite = fechaOk(fechaRaw) ? fechaRaw : null;

  // Solo se tocan los campos que el formulario mandó. Hoy no hay control para
  // las notas, así que sin esto cada edición las dejaba en NULL: se borraría
  // algo que esta pantalla ni siquiera enseña.
  const sets = [
    "titulo=$1",
    "proyecto_id=$2",
    "prioridad=$3",
    "fecha_limite=$4",
    "monto_centavos=$5",
    "categoria=$6",
  ];
  const params: unknown[] = [titulo, proyecto_id, prioridad, fecha_limite, montoCentavos, categoria];
  if (fd.has("notas")) {
    params.push(notas);
    sets.push(`notas=$${params.length}`);
  }
  params.push(id);
  await query(`UPDATE tareas SET ${sets.join(", ")} WHERE id=$${params.length}`, params);
  await guardarEtiquetas(id, leerEtiquetas(fd));
  await guardarDependencias(id, leerDependencias(fd));
  revalidar();
  return { ok: true, errors: [] };
}

export async function alternarTarea(id: number, hecha: boolean) {
  await query(
    `UPDATE tareas SET estado = $1, completada_en = $2 WHERE id = $3 OR tarea_padre_id = $3`,
    [hecha ? "hecha" : "abierta", hecha ? new Date().toISOString() : null, id]
  );
  revalidar();
}

export async function alternarSubtarea(id: number, hecha: boolean) {
  await query(
    `UPDATE tareas SET estado = $1, completada_en = $2 WHERE id = $3`,
    [hecha ? "hecha" : "abierta", hecha ? new Date().toISOString() : null, id]
  );
  revalidar();
}

/**
 * Agregar una subtarea desde la lista, sin abrir el formulario de edición.
 *
 * El proyecto y el padre salen del propio SELECT: así hereda el proyecto sin
 * mandarlo desde el cliente, y si el padre no es de este usuario la política de
 * RLS no devuelve fila y no se inserta nada.
 */
export async function agregarSubtareaAction(padreId: number, titulo: string) {
  const t = titulo.trim().slice(0, 200);
  if (!t) return;
  await query(
    `INSERT INTO tareas (titulo, proyecto_id, tarea_padre_id, prioridad)
     SELECT $2, proyecto_id, id, 'media' FROM tareas WHERE id = $1`,
    [padreId, t]
  );
  revalidar();
}

/**
 * Guarda el orden en que el usuario acomodó sus pendientes.
 *
 * Los ids llegan ya en el orden final y se numeran del 1 en adelante, todo en
 * una sola sentencia: o está el orden nuevo completo o el anterior. RLS impide
 * tocar tareas de otro usuario, así que un id ajeno no actualiza nada.
 */
export async function reordenarTareasAction(ids: number[]) {
  const limpios = ids.filter((id) => Number.isInteger(id)).slice(0, 500);
  if (limpios.length === 0) return;
  await query(
    `UPDATE tareas AS t
        SET orden = v.orden
       FROM UNNEST($1::bigint[]) WITH ORDINALITY AS v(id, orden)
      WHERE t.id = v.id`,
    [limpios]
  );
  revalidar();
}

export async function borrarTarea(id: number) {
  await query(`DELETE FROM tareas WHERE id = $1`, [id]);
  revalidar();
}

/* ---- Bloques de tiempo ---- */

export type BloqueState = EstadoForm;

/** Aparta un rato en la agenda para trabajar una tarea. */
export async function agregarBloqueAction(
  prev: BloqueState,
  fd: FormData
): Promise<BloqueState> {
  const tareaId = Number(fd.get("tarea_id"));
  const fecha = String(fd.get("fecha") ?? "").trim();
  const inicio = String(fd.get("hora_inicio") ?? "").trim();
  const fin = String(fd.get("hora_fin") ?? "").trim();

  // El id viaja oculto: no hay campo que corregir, así que queda a nivel de
  // formulario.
  if (!tareaId) return { ok: false, errors: ["Pendiente no identificado"] };
  const revision = revisar(
    esquemaBloque,
    { fecha, hora_inicio: inicio, hora_fin: fin },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  // Avisar si se encima con otro bloque del mismo día, pero no impedirlo: a
  // veces uno quiere apartar dos cosas a la misma hora y luego decidir.
  const encimados = await query<{ titulo: string; hora_inicio: string }>(
    `SELECT t.titulo, to_char(b.hora_inicio,'HH24:MI') AS hora_inicio
       FROM bloques_tiempo b JOIN tareas t ON t.id = b.tarea_id
      WHERE b.fecha = $1 AND b.hora_inicio < $3::time AND b.hora_fin > $2::time`,
    [fecha, inicio, fin]
  );

  await query(
    `INSERT INTO bloques_tiempo (tarea_id, fecha, hora_inicio, hora_fin) VALUES ($1,$2,$3,$4)`,
    [tareaId, fecha, inicio, fin]
  );
  revalidar();
  return {
    ok: true,
    errors: encimados.length
      ? [`Ojo: se encima con “${encimados[0].titulo}” (${encimados[0].hora_inicio}).`]
      : [],
  };
}

export async function borrarBloqueAction(id: number) {
  await query(`DELETE FROM bloques_tiempo WHERE id = $1`, [id]);
  revalidar();
}

/* ---- Proyectos ---- */

export type ProyectoState = EstadoForm;

export async function crearProyectoAction(prev: ProyectoState, fd: FormData): Promise<ProyectoState> {
  const nombre = String(fd.get("nombre") ?? "").trim();
  const fechaRaw = String(fd.get("fecha_objetivo") ?? "").trim();
  const revision = revisar(esquemaProyecto, { nombre, fecha_objetivo: fechaRaw }, fd, prev);
  if (!revision.ok) return revision;

  // Solo hex: el color puede venir del selector del sistema, así que se valida
  // en vez de guardar lo que llegue. No es un campo que se teclee —se elige de
  // una paleta— así que no tiene mensaje: se cae al de siempre.
  const colorRaw = String(fd.get("color") ?? "").trim();
  const color = /^#[0-9a-fA-F]{6}$/.test(colorRaw) ? colorRaw : "#0d9488";
  const descripcion = String(fd.get("descripcion") ?? "").trim() || null;
  const fecha_objetivo = fechaOk(fechaRaw) ? fechaRaw : null;
  await query(
    `INSERT INTO proyectos (nombre, color, descripcion, fecha_objetivo) VALUES ($1,$2,$3,$4)`,
    [nombre, color, descripcion, fecha_objetivo]
  );
  revalidar();
  return { ok: true, errors: [] };
}

export async function borrarProyectoAction(id: string) {
  // Las tareas quedan sin proyecto (FK ON DELETE SET NULL).
  await query(`DELETE FROM proyectos WHERE id = $1`, [id]);
  revalidar();
}

/* ---- Pendientes que son un pago ---- */

// Lee los campos de pago del formulario (monto en pesos -> centavos).
function leerPago(fd: FormData): {
  montoCentavos: number | null;
  categoria: string | null;
  esPago: boolean;
} {
  const esPago = String(fd.get("es_pago") ?? "") === "1";
  if (!esPago) return { montoCentavos: null, categoria: null, esPago };
  const raw = String(fd.get("monto") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = raw ? Math.round(Number(raw) * 100) : null;
  const categoria = String(fd.get("categoria") ?? "").trim() || null;
  return { montoCentavos: centavos && centavos > 0 ? centavos : null, categoria, esPago };
}

export type PagoTareaState = EstadoForm;

/**
 * Completa un pendiente-pago registrando el movimiento real en finanzas:
 * - cuenta de débito/inversión -> egreso confirmado (baja el saldo derivado)
 * - tarjeta de crédito        -> cargo en el ledger (sube la deuda)
 */
export async function pagarTareaAction(
  prev: PagoTareaState,
  fd: FormData
): Promise<PagoTareaState> {
  const id = Number(fd.get("id"));
  const accountId = String(fd.get("account_id") ?? "").trim();
  const fechaRaw = String(fd.get("fecha") ?? "").trim();
  const fecha = fechaOk(fechaRaw) ? fechaRaw : todayMx();
  const montoRaw = String(fd.get("monto") ?? "").replace(/[^0-9.]/g, "").trim();
  const centavos = Math.round((Number(montoRaw) || 0) * 100);

  if (!id) return { ok: false, errors: ["Pendiente no identificado"] };
  const revision = revisar(
    esquemaPagoTarea,
    { account_id: accountId, monto: centavos, fecha },
    fd,
    prev
  );
  if (!revision.ok) return revision;

  // El proyecto de la tarea se hereda al movimiento: es el mismo dinero, y sin
  // esto el gasto quedaba huérfano aunque el pendiente sí tuviera proyecto.
  const tareas = await query<{ titulo: string; categoria: string | null; proyecto_id: string | null }>(
    `SELECT titulo, categoria, proyecto_id FROM tareas WHERE id = $1`,
    [id]
  );
  const tarea = tareas[0];
  if (!tarea) return { ok: false, errors: ["Pendiente no encontrado"] };

  const cuentas = await query<{ kind: string; name: string }>(
    `SELECT kind, name FROM financial_accounts WHERE id = $1`,
    [accountId]
  );
  const cuenta = cuentas[0];
  if (!cuenta) return { ok: false, errors: ["Cuenta no encontrada"] };

  const categoria = tarea.categoria || guessCategory(tarea.titulo, "outflow");
  const meta = JSON.stringify({ source: "pendiente", tarea_id: id });

  try {
    if (cuenta.kind === "credit_card") {
      const r = await query<{ id: string }>(
        `INSERT INTO card_transactions
           (account_id, txn_date, kind, amount_centavos, category, merchant, proyecto_id, metadata)
         VALUES ($1,$2,'charge',$3,$4,$5,$6,$7::jsonb) RETURNING id`,
        [accountId, fecha, centavos, categoria, tarea.titulo, tarea.proyecto_id, meta]
      );
      await query(
        `UPDATE tareas SET estado='hecha', completada_en=now(), pago_card_txn_id=$1, monto_centavos=$2 WHERE id=$3`,
        [r[0].id, centavos, id]
      );
    } else {
      const r = await query<{ id: string }>(
        `INSERT INTO financial_events
           (event_date, event_type, name, amount_centavos, account_id, is_recurring,
            status, category, proyecto_id, metadata)
         VALUES ($1,'outflow',$2,$3,$4,false,'confirmed',$5,$6,$7::jsonb) RETURNING id`,
        [fecha, tarea.titulo, centavos, accountId, categoria, tarea.proyecto_id, meta]
      );
      await query(
        `UPDATE tareas SET estado='hecha', completada_en=now(), pago_evento_id=$1, monto_centavos=$2 WHERE id=$3`,
        [r[0].id, centavos, id]
      );
    }
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : "error"] };
  }

  revalidar();
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
  return { ok: true, errors: [] };
}

/** Reabre un pendiente-pago y borra el movimiento que había generado. */
export async function revertirPagoTarea(id: number) {
  const rows = await query<{ pago_evento_id: string | null; pago_card_txn_id: string | null }>(
    `SELECT pago_evento_id, pago_card_txn_id FROM tareas WHERE id = $1`,
    [id]
  );
  const t = rows[0];
  if (t?.pago_evento_id) await query(`DELETE FROM financial_events WHERE id = $1`, [t.pago_evento_id]);
  if (t?.pago_card_txn_id) await query(`DELETE FROM card_transactions WHERE id = $1`, [t.pago_card_txn_id]);
  await query(
    `UPDATE tareas SET estado='abierta', completada_en=NULL, pago_evento_id=NULL, pago_card_txn_id=NULL WHERE id=$1`,
    [id]
  );
  revalidar();
  revalidatePath("/finanzas");
  revalidatePath("/finanzas/egresos");
}
