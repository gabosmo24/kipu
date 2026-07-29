"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

function revalidar() {
  revalidatePath("/pendientes");
  revalidatePath("/");
}

const PRIORIDADES = new Set(["baja", "media", "alta"]);
const fechaOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export type TareaState = { ok: boolean; errors: string[] };

// Alta completa: título, proyecto, prioridad, fecha límite, notas y subtareas.
export async function crearTareaAction(_prev: TareaState, fd: FormData): Promise<TareaState> {
  const titulo = String(fd.get("titulo") ?? "").trim();
  if (!titulo) return { ok: false, errors: ["Título requerido"] };
  const proyecto_id = String(fd.get("proyecto_id") ?? "").trim() || null;
  const prioridad = PRIORIDADES.has(String(fd.get("prioridad"))) ? String(fd.get("prioridad")) : "media";
  const fechaRaw = String(fd.get("fecha_limite") ?? "").trim();
  const fecha_limite = fechaOk(fechaRaw) ? fechaRaw : null;
  const notas = String(fd.get("notas") ?? "").trim() || null;
  const subtareas = fd.getAll("subtarea").map((s) => String(s).trim()).filter(Boolean);

  const rows = await query<{ id: number }>(
    `INSERT INTO tareas (titulo, proyecto_id, prioridad, fecha_limite, notas)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [titulo, proyecto_id, prioridad, fecha_limite, notas]
  );
  const padre = rows[0].id;
  for (const st of subtareas.slice(0, 20)) {
    await query(
      `INSERT INTO tareas (titulo, proyecto_id, tarea_padre_id, prioridad) VALUES ($1,$2,$3,'media')`,
      [st, proyecto_id, padre]
    );
  }
  revalidar();
  return { ok: true, errors: [] };
}

export async function editarTareaAction(_prev: TareaState, fd: FormData): Promise<TareaState> {
  const id = Number(fd.get("id"));
  const titulo = String(fd.get("titulo") ?? "").trim();
  if (!id || !titulo) return { ok: false, errors: ["Datos inválidos"] };
  const proyecto_id = String(fd.get("proyecto_id") ?? "").trim() || null;
  const prioridad = PRIORIDADES.has(String(fd.get("prioridad"))) ? String(fd.get("prioridad")) : "media";
  const fechaRaw = String(fd.get("fecha_limite") ?? "").trim();
  const fecha_limite = fechaOk(fechaRaw) ? fechaRaw : null;
  const notas = String(fd.get("notas") ?? "").trim() || null;
  await query(
    `UPDATE tareas SET titulo=$1, proyecto_id=$2, prioridad=$3, fecha_limite=$4, notas=$5 WHERE id=$6`,
    [titulo, proyecto_id, prioridad, fecha_limite, notas, id]
  );
  revalidar();
  return { ok: true, errors: [] };
}

// Alta rápida (solo título) — para el botón del dashboard.
export async function agregarTareaRapida(fd: FormData) {
  const titulo = String(fd.get("titulo") ?? "").trim();
  if (!titulo) return;
  await query(`INSERT INTO tareas (titulo) VALUES ($1)`, [titulo]);
  revalidar();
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

export async function borrarTarea(id: number) {
  await query(`DELETE FROM tareas WHERE id = $1`, [id]);
  revalidar();
}

/* ---- Proyectos ---- */

export type ProyectoState = { ok: boolean; errors: string[] };

export async function crearProyectoAction(_prev: ProyectoState, fd: FormData): Promise<ProyectoState> {
  const nombre = String(fd.get("nombre") ?? "").trim();
  if (!nombre) return { ok: false, errors: ["Nombre requerido"] };
  const color = String(fd.get("color") ?? "#0d9488").trim() || "#0d9488";
  const descripcion = String(fd.get("descripcion") ?? "").trim() || null;
  const fechaRaw = String(fd.get("fecha_objetivo") ?? "").trim();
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
