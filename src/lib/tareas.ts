import { query } from "@/lib/db";

export type Proyecto = {
  id: string;
  nombre: string;
  color: string;
  estado: string;
  descripcion: string | null;
  fecha_objetivo: string | null;
  abiertas: number;
};

export type Prioridad = "baja" | "media" | "alta";

export type Tarea = {
  id: number;
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  proyecto_color: string | null;
  titulo: string;
  notas: string | null;
  estado: "abierta" | "hecha";
  prioridad: Prioridad;
  fecha_limite: string | null;
  monto: number | null;        // si es un pago, su importe
  categoria: string | null;    // categoría del pago
  pagado: boolean;             // ya generó el movimiento en finanzas
  subtareas: Tarea[];
};

export async function getProyectos(): Promise<Proyecto[]> {
  return query<Proyecto>(
    `SELECT p.id, p.nombre, p.color, p.estado, p.descripcion, p.fecha_objetivo,
            COUNT(t.id) FILTER (WHERE t.estado = 'abierta' AND t.tarea_padre_id IS NULL)::int AS abiertas
     FROM proyectos p
     LEFT JOIN tareas t ON t.proyecto_id = p.id
     WHERE p.estado <> 'archivado'
     GROUP BY p.id
     ORDER BY p.creado_en ASC`
  );
}

type TareaRow = {
  id: number;
  proyecto_id: string | null;
  proyecto_nombre: string | null;
  proyecto_color: string | null;
  tarea_padre_id: number | null;
  titulo: string;
  notas: string | null;
  estado: "abierta" | "hecha";
  prioridad: Prioridad;
  fecha_limite: string | null;
  monto_centavos: number | null;
  categoria: string | null;
  pago_evento_id: string | null;
  pago_card_txn_id: string | null;
};

// Tareas raíz con sus subtareas anidadas. Ordena por estado, prioridad y fecha.
export async function getTareas(proyectoId?: string): Promise<Tarea[]> {
  const params: unknown[] = [];
  let filtro = "";
  if (proyectoId) {
    params.push(proyectoId);
    filtro = `AND (t.proyecto_id = $1 OR t.tarea_padre_id IN (SELECT id FROM tareas WHERE proyecto_id = $1))`;
  }
  const rows = await query<TareaRow>(
    `SELECT t.id, t.proyecto_id, p.nombre AS proyecto_nombre, p.color AS proyecto_color,
            t.tarea_padre_id, t.titulo, t.notas, t.estado, t.prioridad, t.fecha_limite,
            t.monto_centavos, t.categoria, t.pago_evento_id, t.pago_card_txn_id
     FROM tareas t
     LEFT JOIN proyectos p ON p.id = t.proyecto_id
     WHERE 1=1 ${filtro}
     ORDER BY t.estado ASC,
              CASE t.prioridad WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END,
              t.fecha_limite ASC NULLS LAST, t.creado_en DESC`,
    params
  );

  const map = new Map<number, Tarea>();
  for (const r of rows) {
    map.set(r.id, {
      id: r.id,
      proyecto_id: r.proyecto_id,
      proyecto_nombre: r.proyecto_nombre,
      proyecto_color: r.proyecto_color,
      titulo: r.titulo,
      notas: r.notas,
      estado: r.estado,
      prioridad: r.prioridad,
      fecha_limite: r.fecha_limite,
      monto: r.monto_centavos == null ? null : Number(r.monto_centavos) / 100,
      categoria: r.categoria,
      pagado: r.pago_evento_id != null || r.pago_card_txn_id != null,
      subtareas: [],
    });
  }
  const raiz: Tarea[] = [];
  for (const r of rows) {
    const t = map.get(r.id)!;
    if (r.tarea_padre_id && map.has(r.tarea_padre_id)) {
      map.get(r.tarea_padre_id)!.subtareas.push(t);
    } else if (!r.tarea_padre_id) {
      raiz.push(t);
    }
  }
  return raiz;
}
