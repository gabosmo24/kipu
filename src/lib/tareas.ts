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

export type Etiqueta = { id: number; nombre: string; color: string };

/** Una tarea de la que depende otra, con su estado para saber si bloquea. */
export type Dependencia = { id: number; titulo: string; estado: "abierta" | "hecha" };

/** Rato apartado en la agenda para trabajar una tarea. */
export type BloqueTiempo = {
  id: number;
  tarea_id: number;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
};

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
  etiquetas: Etiqueta[];
  /** De qué depende esta tarea. Si algo sigue abierto, está bloqueada. */
  depende_de: Dependencia[];
  bloques: BloqueTiempo[];
  subtareas: Tarea[];
};

// `estaBloqueada` vive en tareas-ui.ts: la usan componentes de cliente y este
// módulo toca la BD.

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

// Las tres consultas de abajo se hacen en bloque para los ids que se van a
// pintar: una sola vuelta a la BD por cosa, en vez de una por tarea.

async function etiquetasDe(ids: number[]): Promise<Map<number, Etiqueta[]>> {
  const salida = new Map<number, Etiqueta[]>();
  if (ids.length === 0) return salida;
  const filas = await query<{ tarea_id: number; id: number; nombre: string; color: string }>(
    `SELECT te.tarea_id, e.id, e.nombre, e.color
       FROM tarea_etiquetas te JOIN etiquetas e ON e.id = te.etiqueta_id
      WHERE te.tarea_id = ANY($1::bigint[])
      ORDER BY e.nombre ASC`,
    [ids]
  );
  for (const f of filas) {
    const lista = salida.get(f.tarea_id) ?? [];
    lista.push({ id: f.id, nombre: f.nombre, color: f.color });
    salida.set(f.tarea_id, lista);
  }
  return salida;
}

async function dependenciasDe(ids: number[]): Promise<Map<number, Dependencia[]>> {
  const salida = new Map<number, Dependencia[]>();
  if (ids.length === 0) return salida;
  const filas = await query<{
    tarea_id: number;
    id: number;
    titulo: string;
    estado: "abierta" | "hecha";
  }>(
    `SELECT d.tarea_id, t.id, t.titulo, t.estado
       FROM tarea_dependencias d JOIN tareas t ON t.id = d.depende_de_id
      WHERE d.tarea_id = ANY($1::bigint[])
      ORDER BY t.estado ASC, t.titulo ASC`,
    [ids]
  );
  for (const f of filas) {
    const lista = salida.get(f.tarea_id) ?? [];
    lista.push({ id: f.id, titulo: f.titulo, estado: f.estado });
    salida.set(f.tarea_id, lista);
  }
  return salida;
}

async function bloquesDe(ids: number[]): Promise<Map<number, BloqueTiempo[]>> {
  const salida = new Map<number, BloqueTiempo[]>();
  if (ids.length === 0) return salida;
  const filas = await query<BloqueTiempo>(
    `SELECT id, tarea_id, fecha,
            to_char(hora_inicio,'HH24:MI') AS hora_inicio,
            to_char(hora_fin,'HH24:MI') AS hora_fin
       FROM bloques_tiempo
      WHERE tarea_id = ANY($1::bigint[])
      ORDER BY fecha ASC, hora_inicio ASC`,
    [ids]
  );
  for (const f of filas) {
    const lista = salida.get(f.tarea_id) ?? [];
    lista.push(f);
    salida.set(f.tarea_id, lista);
  }
  return salida;
}

/**
 * Etiquetas en uso, con cuántas tareas abiertas tiene cada una. Las que se
 * quedaron sin ninguna tarea no se listan: así una etiqueta escrita por error
 * desaparece sola al quitarla de la última tarea, sin tener que borrarla.
 */
export async function getEtiquetas(): Promise<Array<Etiqueta & { abiertas: number }>> {
  return query<Etiqueta & { abiertas: number }>(
    `SELECT e.id, e.nombre, e.color,
            COUNT(t.id) FILTER (WHERE t.estado = 'abierta')::int AS abiertas
       FROM etiquetas e
       JOIN tarea_etiquetas te ON te.etiqueta_id = e.id
       JOIN tareas t ON t.id = te.tarea_id
      GROUP BY e.id
      ORDER BY e.nombre ASC`
  );
}

/** Bloques de tiempo de un rango, con el título de su tarea (para el calendario). */
export async function getBloquesEnRango(
  desde: string,
  hasta: string
): Promise<Array<BloqueTiempo & { titulo: string; estado: "abierta" | "hecha"; proyecto_color: string | null }>> {
  return query(
    `SELECT b.id, b.tarea_id, b.fecha,
            to_char(b.hora_inicio,'HH24:MI') AS hora_inicio,
            to_char(b.hora_fin,'HH24:MI') AS hora_fin,
            t.titulo, t.estado, p.color AS proyecto_color
       FROM bloques_tiempo b
       JOIN tareas t ON t.id = b.tarea_id
       LEFT JOIN proyectos p ON p.id = t.proyecto_id
      WHERE b.fecha BETWEEN $1 AND $2
      ORDER BY b.fecha ASC, b.hora_inicio ASC`,
    [desde, hasta]
  );
}

// Tareas raíz con sus subtareas anidadas. Ordena por estado, prioridad y fecha.
export async function getTareas(proyectoId?: string, etiquetaId?: number): Promise<Tarea[]> {
  const params: unknown[] = [];
  let filtro = "";
  if (proyectoId) {
    params.push(proyectoId);
    const p = `$${params.length}`;
    filtro += ` AND (t.proyecto_id = ${p} OR t.tarea_padre_id IN (SELECT id FROM tareas WHERE proyecto_id = ${p}))`;
  }
  if (etiquetaId) {
    params.push(etiquetaId);
    const p = `$${params.length}`;
    // La subtarea se queda si su padre trae la etiqueta: si no, el filtro
    // dejaría tareas sin sus hijas y se verían incompletas.
    filtro += ` AND (t.id IN (SELECT tarea_id FROM tarea_etiquetas WHERE etiqueta_id = ${p})
                  OR t.tarea_padre_id IN (SELECT tarea_id FROM tarea_etiquetas WHERE etiqueta_id = ${p}))`;
  }
  const rows = await query<TareaRow>(
    `SELECT t.id, t.proyecto_id, p.nombre AS proyecto_nombre, p.color AS proyecto_color,
            t.tarea_padre_id, t.titulo, t.notas, t.estado, t.prioridad, t.fecha_limite,
            t.monto_centavos, t.categoria, t.pago_evento_id, t.pago_card_txn_id
     FROM tareas t
     LEFT JOIN proyectos p ON p.id = t.proyecto_id
     WHERE 1=1 ${filtro}
     -- Lo hecho al final, siempre. Dentro de lo abierto manda el orden que
     -- puso el usuario arrastrando; lo que nunca acomodó (orden NULL) sigue
     -- por prioridad y fecha, como siempre.
     ORDER BY t.estado ASC,
              t.orden ASC NULLS LAST,
              CASE t.prioridad WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END,
              t.fecha_limite ASC NULLS LAST, t.creado_en DESC`,
    params
  );

  const ids = rows.map((r) => r.id);
  const [etiquetas, dependencias, bloques] = await Promise.all([
    etiquetasDe(ids),
    dependenciasDe(ids),
    bloquesDe(ids),
  ]);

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
      etiquetas: etiquetas.get(r.id) ?? [],
      depende_de: dependencias.get(r.id) ?? [],
      bloques: bloques.get(r.id) ?? [],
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

/** Lo que un proyecto lleva movido en dinero. */
export type FinanzasDeProyecto = {
  ingresos: number;
  egresos: number;
  neto: number;
  movimientos: number;
};

/**
 * Ingresos y egresos por proyecto. Suma los movimientos normales y los cargos a
 * tarjeta, que también son gasto real aunque no pasen por `financial_events`.
 * Los pagos de la tarjeta no cuentan: son traspaso de deuda, no gasto nuevo.
 */
export async function getFinanzasPorProyecto(): Promise<Map<string, FinanzasDeProyecto>> {
  const filas = await query<{ proyecto_id: string; ingresos: number; egresos: number; n: number }>(
    `WITH movs AS (
       SELECT proyecto_id,
              SUM(CASE WHEN event_type = 'inflow'  THEN amount_centavos ELSE 0 END) AS ing,
              SUM(CASE WHEN event_type = 'outflow' THEN amount_centavos ELSE 0 END) AS egr,
              count(*) AS n
         FROM financial_events
        WHERE proyecto_id IS NOT NULL
          AND status <> 'cancelled' AND NOT is_forecast
          AND COALESCE(category,'') <> 'traspaso'
        GROUP BY proyecto_id
       UNION ALL
       SELECT proyecto_id, 0 AS ing, SUM(amount_centavos) AS egr, count(*) AS n
         FROM card_transactions
        WHERE proyecto_id IS NOT NULL AND kind = 'charge'
        GROUP BY proyecto_id
     )
     SELECT proyecto_id,
            COALESCE(SUM(ing),0)::bigint AS ingresos,
            COALESCE(SUM(egr),0)::bigint AS egresos,
            COALESCE(SUM(n),0)::int      AS n
       FROM movs GROUP BY proyecto_id`
  );
  return new Map(
    filas.map((f) => {
      const ingresos = Number(f.ingresos) / 100;
      const egresos = Number(f.egresos) / 100;
      return [f.proyecto_id, { ingresos, egresos, neto: ingresos - egresos, movimientos: f.n }];
    })
  );
}
