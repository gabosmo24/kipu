import { query } from "@/lib/db";
import { todayMx } from "@/lib/finanzas/dominio";
import { getEventosEnRango } from "@/lib/agenda";
import { HORA_SIN_HORA } from "@/lib/agenda-ui";
import { getPaymentsAgenda } from "@/lib/finanzas/queries";

export const TIPOS_ALERTA = [
  { key: "evento", label: "Eventos" },
  { key: "recordatorio", label: "Recordatorios" },
  { key: "pago", label: "Pagos" },
  { key: "pendiente", label: "Pendientes" },
  { key: "cobro", label: "Cobros" },
] as const;

export type TipoAlerta = (typeof TIPOS_ALERTA)[number]["key"];

export const ES_TIPO = new Set<string>(TIPOS_ALERTA.map((t) => t.key));

export type Alerta = {
  id: number;
  tipo: TipoAlerta;
  titulo: string;
  detalle: string | null;
  url: string | null;
  /** "YYYY-MM-DD HH:MM" ya en hora de México (ver getAlertas). */
  ocurre_en: string;
  leida: boolean;
};

/** Fila que se va a insertar; `clave` es lo que evita duplicados. */
type Nueva = {
  clave: string;
  tipo: TipoAlerta;
  titulo: string;
  detalle: string | null;
  url: string;
  /**
   * Reloj de pared de México, "YYYY-MM-DD HH:MM". A timestamptz lo convierte
   * Postgres con `AT TIME ZONE`, que sí conoce las reglas de la zona; así el
   * resultado no depende del huso en que corra el servidor.
   */
  ocurre_en: string;
};

/** Ahora mismo, en reloj de pared de México ("YYYY-MM-DD HH:MM"). */
function ahoraEnMx(): string {
  // sv-SE da el formato ISO sin inventos.
  return new Date().toLocaleString("sv-SE", { timeZone: "America/Mexico_City" }).slice(0, 16);
}

/**
 * Resta minutos a una hora de pared sin salirse de ella: UTC se usa solo como
 * calculadora, así que ningún cambio de horario mueve el resultado.
 */
function menosMinutos(fecha: string, hhmm: string, minutos: number): string {
  const d = new Date(`${fecha}T${hhmm}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() - minutos);
  return d.toISOString().slice(0, 16).replace("T", " ");
}

// Cuánto hacia atrás se generan alertas la primera vez. Sin esto, estrenar la
// pantalla traería el historial completo de golpe.
const DIAS_ATRAS = 14;

function masDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Alertas de la agenda: eventos y recordatorios cuyo aviso ya pasó. La hora del
 * aviso se calcula con el mismo helper que usa el navegador, así el historial y
 * el toast hablan de lo mismo.
 */
async function deAgenda(hoy: string, ahora: string): Promise<Nueva[]> {
  const eventos = await getEventosEnRango(masDias(hoy, -DIAS_ATRAS), hoy);
  const salida: Nueva[] = [];
  for (const e of eventos) {
    if (e.alerta_minutos == null) continue;
    const hhmm = e.todo_el_dia || !e.hora ? HORA_SIN_HORA : e.hora;
    const cuando = menosMinutos(e.fecha, hhmm, e.alerta_minutos);
    if (cuando > ahora) continue; // todavía no toca
    salida.push({
      clave: `${e.tipo}:${e.id}:${e.fecha}`,
      tipo: e.tipo,
      titulo: e.titulo,
      detalle: [e.todo_el_dia || !e.hora ? "Todo el día" : `A las ${e.hora}`, e.lugar]
        .filter(Boolean)
        .join(" · "),
      url: "/agenda",
      ocurre_en: cuando,
    });
  }
  return salida;
}

/** Pagos que vencen hoy o que ya se pasaron. */
async function dePagos(hoy: string): Promise<Nueva[]> {
  const agenda = await getPaymentsAgenda(30);
  return agenda.items
    .filter((i) => i.date <= hoy)
    .map((i) => ({
      clave: `pago:${i.id}:${i.date}`,
      tipo: "pago" as const,
      titulo: i.name,
      detalle: [i.meta, i.date < hoy ? "Vencido" : "Vence hoy"].filter(Boolean).join(" · "),
      url: "/finanzas/pagos",
      ocurre_en: `${i.date} ${HORA_SIN_HORA}`,
    }));
}

/** Pendientes con fecha límite vencida o de hoy, todavía abiertos. */
async function dePendientes(hoy: string): Promise<Nueva[]> {
  const filas = await query<{ id: number; titulo: string; fecha_limite: string }>(
    `SELECT id, titulo, fecha_limite FROM tareas
      WHERE estado = 'abierta' AND tarea_padre_id IS NULL
        AND fecha_limite IS NOT NULL AND fecha_limite <= $1 AND fecha_limite >= $2`,
    [hoy, masDias(hoy, -DIAS_ATRAS)]
  );
  return filas.map((t) => ({
    clave: `pendiente:${t.id}:${t.fecha_limite}`,
    tipo: "pendiente" as const,
    titulo: t.titulo,
    detalle: t.fecha_limite < hoy ? "Se pasó la fecha límite" : "Vence hoy",
    url: "/pendientes",
    ocurre_en: `${t.fecha_limite} ${HORA_SIN_HORA}`,
  }));
}

/** Cobros cuya fecha esperada ya pasó y siguen sin cobrarse. */
async function deCobros(hoy: string): Promise<Nueva[]> {
  const filas = await query<{
    id: string;
    debtor_name: string | null;
    concept: string | null;
    due_date: string;
  }>(
    `SELECT id, debtor_name, concept, due_date
       FROM receivables
      WHERE status IN ('open','partial') AND archived_at IS NULL
        AND due_date IS NOT NULL AND due_date <= $1 AND due_date >= $2`,
    [hoy, masDias(hoy, -DIAS_ATRAS)]
  );
  return filas.map((r) => ({
    clave: `cobro:${r.id}:${r.due_date}`,
    tipo: "cobro" as const,
    titulo: `Te debe ${r.debtor_name ?? "alguien"}`,
    detalle: [r.concept, r.due_date < hoy ? "Ya se pasó la fecha" : "Toca cobrar hoy"]
      .filter(Boolean)
      .join(" · "),
    url: "/finanzas/cobrar",
    ocurre_en: `${r.due_date} ${HORA_SIN_HORA}`,
  }));
}

// No vale la pena rehacer el cálculo en cada navegación: con una vez por
// minuto y por usuario alcanza para que el contador se sienta al día.
const ultimaPasada = new Map<string, number>();
const CADA_MS = 60_000;

/**
 * Registra las alertas que hoy corresponden y todavía no existen. Es
 * idempotente: la clave única deja pasar solo la primera vez.
 */
export async function generarAlertas(usuarioId: string): Promise<void> {
  const previa = ultimaPasada.get(usuarioId) ?? 0;
  const ahoraMs = Date.now();
  if (ahoraMs - previa < CADA_MS) return;
  ultimaPasada.set(usuarioId, ahoraMs);

  const hoy = todayMx();
  const grupos = await Promise.all([
    deAgenda(hoy, ahoraEnMx()),
    dePagos(hoy),
    dePendientes(hoy),
    deCobros(hoy),
  ]).catch(() => []);
  const nuevas = grupos.flat();
  if (nuevas.length === 0) return;

  // Un solo INSERT con todas: las repetidas las descarta la clave única.
  await query(
    `INSERT INTO alertas (clave, tipo, titulo, detalle, url, ocurre_en)
     SELECT clave, tipo, titulo, detalle, url,
            ocurre::timestamp AT TIME ZONE 'America/Mexico_City'
       FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
              AS t(clave, tipo, titulo, detalle, url, ocurre)
     ON CONFLICT DO NOTHING`,
    [
      nuevas.map((n) => n.clave),
      nuevas.map((n) => n.tipo),
      nuevas.map((n) => n.titulo),
      nuevas.map((n) => n.detalle),
      nuevas.map((n) => n.url),
      nuevas.map((n) => n.ocurre_en),
    ]
  );
}

/** Cuántas alertas sin leer tiene el usuario (para el badge). */
export async function contarNoLeidas(): Promise<number> {
  const r = await query<{ n: number }>(
    `SELECT count(*)::int n FROM alertas WHERE leida_en IS NULL`
  );
  return r[0]?.n ?? 0;
}

/** Historial, lo más reciente primero. `tipo` filtra; sin él, todas. */
export async function getAlertas(tipo?: TipoAlerta, limite = 200): Promise<Alerta[]> {
  const params: unknown[] = [limite];
  let filtro = "";
  if (tipo) {
    params.push(tipo);
    filtro = ` AND tipo = $${params.length}`;
  }
  // La hora sale ya formateada en zona de México: TIMESTAMPTZ llega como Date
  // (solo DATE trae parser a string) y el formateo se haría dos veces, en el
  // servidor y en el cliente, con riesgo de desfase.
  return query<Alerta>(
    `SELECT id, tipo, titulo, detalle, url,
            to_char(ocurre_en AT TIME ZONE 'America/Mexico_City', 'YYYY-MM-DD HH24:MI') AS ocurre_en,
            (leida_en IS NOT NULL) AS leida
       FROM alertas WHERE 1=1 ${filtro}
      ORDER BY ocurre_en DESC, id DESC
      LIMIT $1`,
    params
  );
}

/** Cuántas hay de cada tipo y cuántas sin leer, para los filtros. */
export async function conteoPorTipo(): Promise<Map<string, { total: number; noLeidas: number }>> {
  const filas = await query<{ tipo: string; total: number; no_leidas: number }>(
    `SELECT tipo, count(*)::int total,
            count(*) FILTER (WHERE leida_en IS NULL)::int no_leidas
       FROM alertas GROUP BY tipo`
  );
  return new Map(filas.map((f) => [f.tipo, { total: f.total, noLeidas: f.no_leidas }]));
}

// `textoBadge` vive en alertas-ui.ts: lo usa la barra lateral, que es cliente.
