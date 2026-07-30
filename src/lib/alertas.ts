import { query } from "@/lib/db";
import { todayMx, mxn } from "@/lib/finanzas/dominio";
import { getEventosEnRango } from "@/lib/agenda";
import { HORA_SIN_HORA } from "@/lib/agenda-ui";
import { getPaymentsAgenda, getFinancialAccounts } from "@/lib/finanzas/queries";
import type { ReglaAlerta } from "@/lib/alerta-reglas";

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
  /** Si además del aviso en Kipu se manda notificación del sistema. */
  push: boolean;
  /** Regla que hay que apagar si esta alerta llega a insertarse. */
  apagarRegla?: number;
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
      push: true,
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
      push: true,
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
    push: true,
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
    push: true,
  }));
}

/* ---- Alertas que salen de las reglas que configuró el usuario ---- */

/** Próxima vez que cae ese día del mes, contando desde hoy. */
function proximoDiaDelMes(hoy: string, dia: number): string {
  const [y, m, d] = [
    Number(hoy.slice(0, 4)),
    Number(hoy.slice(5, 7)) - 1,
    Number(hoy.slice(8, 10)),
  ];
  // Si el mes no llega a ese día (31 en abril), se toma el último.
  const enMes = (año: number, mes: number) => {
    const ultimo = new Date(Date.UTC(año, mes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(año, mes, Math.min(dia, ultimo))).toISOString().slice(0, 10);
  };
  const esteMes = enMes(y, m);
  return Number(esteMes.slice(8, 10)) >= d ? esteMes : enMes(y, m + 1);
}

/** Días entre dos fechas ISO (positivo si `b` es posterior). */
function diasEntre(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000
  );
}

async function getReglasActivas(): Promise<ReglaAlerta[]> {
  return query<ReglaAlerta>(
    `SELECT id, clase, objetivo_id, dias_antes, umbral_pct, push, activa
       FROM alerta_reglas WHERE activa ORDER BY id`
  );
}

/**
 * Evalúa las reglas del usuario. Cada una puede aplicar a todo lo de su clase
 * (`objetivo_id` nulo) o a una cuenta concreta; si hay las dos, gana la de la
 * cuenta, que es la más específica.
 */
async function deReglas(hoy: string, reglas: ReglaAlerta[]): Promise<Nueva[]> {
  if (reglas.length === 0) return [];
  const salida: Nueva[] = [];
  const para = (clase: string, objetivo?: string | null) =>
    reglas.find((r) => r.clase === clase && r.objetivo_id === objetivo) ??
    reglas.find((r) => r.clase === clase && r.objetivo_id === null);

  const necesitaCuentas = reglas.some(
    (r) => r.clase.startsWith("tarjeta_") || r.clase === "credito_pago"
  );
  const [agenda, tarjetas, cobros] = await Promise.all([
    para("pago_proximo") ? getPaymentsAgenda(60) : null,
    necesitaCuentas ? getFinancialAccounts() : null,
    para("cobro_proximo")
      ? query<{ id: string; debtor_name: string | null; concept: string | null; due_date: string }>(
          `SELECT id, debtor_name, concept, due_date FROM receivables
            WHERE status IN ('open','partial') AND archived_at IS NULL AND due_date IS NOT NULL
              AND due_date > $1`,
          [hoy]
        )
      : null,
  ]);

  // Pagos de la agenda que entran en la ventana de aviso.
  const rPago = para("pago_proximo");
  if (agenda && rPago) {
    for (const i of agenda.items) {
      const faltan = diasEntre(hoy, i.date);
      if (faltan < 0 || faltan > rPago.dias_antes) continue;
      salida.push({
        clave: `pago_proximo:${i.id}:${i.date}`,
        tipo: "pago",
        titulo: i.name,
        detalle: [i.meta, faltan === 0 ? "Vence hoy" : `Vence en ${faltan} día(s)`]
          .filter(Boolean)
          .join(" · "),
        url: "/finanzas/pagos",
        ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
        push: rPago.push,
      });
    }
  }

  // Cobros por venir.
  const rCobro = para("cobro_proximo");
  if (cobros && rCobro) {
    for (const c of cobros) {
      const faltan = diasEntre(hoy, c.due_date);
      if (faltan < 0 || faltan > rCobro.dias_antes) continue;
      salida.push({
        clave: `cobro_proximo:${c.id}:${c.due_date}`,
        tipo: "cobro",
        titulo: `Te va a pagar ${c.debtor_name ?? "alguien"}`,
        detalle: [c.concept, faltan === 0 ? "Es hoy" : `En ${faltan} día(s)`]
          .filter(Boolean)
          .join(" · "),
        url: "/finanzas/cobrar",
        ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
        push: rCobro.push,
      });
    }
  }

  // Tarjetas: corte, pago y uso de la línea.
  for (const t of tarjetas?.filter((a) => a.kind === "credit_card") ?? []) {
    const rCorte = para("tarjeta_corte", t.id);
    if (rCorte && t.cut_day) {
      const fecha = proximoDiaDelMes(hoy, t.cut_day);
      const faltan = diasEntre(hoy, fecha);
      if (faltan >= 0 && faltan <= rCorte.dias_antes) {
        salida.push({
          clave: `tarjeta_corte:${t.id}:${fecha}`,
          tipo: "pago",
          titulo: `Corte de ${t.name}`,
          detalle:
            faltan === 0
              ? "Corta hoy: lo que gastes ya cae en el siguiente periodo"
              : `Corta en ${faltan} día(s)`,
          url: `/finanzas/cuenta/${t.id}`,
          ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
          push: rCorte.push,
        });
      }
    }

    const rPagoT = para("tarjeta_pago", t.id);
    if (rPagoT && t.due_day) {
      const fecha = proximoDiaDelMes(hoy, t.due_day);
      const faltan = diasEntre(hoy, fecha);
      if (faltan >= 0 && faltan <= rPagoT.dias_antes) {
        salida.push({
          clave: `tarjeta_pago:${t.id}:${fecha}`,
          tipo: "pago",
          titulo: `Pago de ${t.name}`,
          detalle: faltan === 0 ? "Hoy es la fecha límite" : `Vence en ${faltan} día(s)`,
          url: `/finanzas/cuenta/${t.id}`,
          ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
          push: rPagoT.push,
        });
      }
    }

    const rUso = para("tarjeta_uso", t.id);
    if (rUso && t.credit_limit && t.credit_limit > 0) {
      const pct = Math.round((t.balance / t.credit_limit) * 100);
      const umbral = rUso.umbral_pct ?? 80;
      if (pct >= umbral) {
        // Avisa una sola vez: al insertarse, la regla se apaga sola y el
        // usuario la vuelve a prender cuando quiera. La fecha en la clave
        // evita chocar si la reactiva otro día y sigue arriba del umbral.
        salida.push({
          clave: `tarjeta_uso:${t.id}:${umbral}:${hoy}`,
          tipo: "pago",
          titulo: `${t.name} va en ${pct}% de su línea`,
          detalle: `Pasaste el ${umbral}% que pediste vigilar`,
          url: `/finanzas/cuenta/${t.id}`,
          ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
          push: rUso.push,
          apagarRegla: rUso.id,
        });
      }
    }
  }

  // Créditos y préstamos: la mensualidad. Se usa la fecha que ya trae la cuenta
  // y, si no hay, el día de pago del mes.
  for (const cta of tarjetas?.filter((a) => a.kind === "credito" || a.kind === "prestamo") ?? []) {
    const r = para("credito_pago", cta.id);
    if (!r) continue;
    const fecha =
      cta.next_due_date && cta.next_due_date >= hoy
        ? cta.next_due_date
        : cta.due_day
          ? proximoDiaDelMes(hoy, cta.due_day)
          : null;
    if (!fecha) continue;
    const faltan = diasEntre(hoy, fecha);
    if (faltan < 0 || faltan > r.dias_antes) continue;
    salida.push({
      clave: `credito_pago:${cta.id}:${fecha}`,
      tipo: "pago",
      titulo: `Mensualidad de ${cta.name}`,
      detalle: [
        cta.next_due_amount ? mxn(cta.next_due_amount) : null,
        faltan === 0 ? "Vence hoy" : `Vence en ${faltan} día(s)`,
      ]
        .filter(Boolean)
        .join(" · "),
      url: `/finanzas/cuenta/${cta.id}`,
      ocurre_en: `${hoy} ${HORA_SIN_HORA}`,
      push: r.push,
    });
  }

  return salida;
}

// No vale la pena rehacer el cálculo en cada navegación: con una vez por
// minuto y por usuario alcanza para que el contador se sienta al día.
const ultimaPasada = new Map<string, number>();
const CADA_MS = 60_000;

/**
 * Registra las alertas que hoy corresponden y todavía no existen. Es
 * idempotente: la clave única deja pasar solo la primera vez.
 */
export async function generarAlertas(
  usuarioId: string,
  opciones?: { forzar?: boolean }
): Promise<void> {
  // El cron pasa `forzar`: corre cada cuarto de hora, no tiene sentido que el
  // throttle pensado para las navegaciones lo deje sin hacer nada.
  if (!opciones?.forzar) {
    const previa = ultimaPasada.get(usuarioId) ?? 0;
    const ahoraMs = Date.now();
    if (ahoraMs - previa < CADA_MS) return;
    ultimaPasada.set(usuarioId, ahoraMs);
  }

  const hoy = todayMx();
  const reglas = await getReglasActivas().catch(() => []);
  const grupos = await Promise.all([
    deAgenda(hoy, ahoraEnMx()),
    dePagos(hoy),
    dePendientes(hoy),
    deCobros(hoy),
    deReglas(hoy, reglas),
  ]).catch(() => []);
  const nuevas = grupos.flat();
  if (nuevas.length === 0) return;

  // Un solo INSERT con todas: las repetidas las descarta la clave única.
  const insertadas = await query<{ clave: string }>(
    `INSERT INTO alertas (clave, tipo, titulo, detalle, url, ocurre_en, push)
     SELECT clave, tipo, titulo, detalle, url,
            ocurre::timestamp AT TIME ZONE 'America/Mexico_City', push
       FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::boolean[])
              AS t(clave, tipo, titulo, detalle, url, ocurre, push)
     ON CONFLICT DO NOTHING
     RETURNING clave`,
    [
      nuevas.map((n) => n.clave),
      nuevas.map((n) => n.tipo),
      nuevas.map((n) => n.titulo),
      nuevas.map((n) => n.detalle),
      nuevas.map((n) => n.url),
      nuevas.map((n) => n.ocurre_en),
      nuevas.map((n) => n.push),
    ]
  );

  // Solo se apaga la regla si su alerta realmente entró (no era repetida).
  const entraron = new Set(insertadas.map((f) => f.clave));
  const apagar = nuevas
    .filter((n) => n.apagarRegla && entraron.has(n.clave))
    .map((n) => n.apagarRegla as number);
  if (apagar.length > 0) {
    await query(`UPDATE alerta_reglas SET activa = false WHERE id = ANY($1::bigint[])`, [apagar]);
  }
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

/* ---- Reglas configuradas por el usuario ---- */

/** Reglas de un ámbito: las globales de esas clases y las de un objetivo. */
export async function getReglas(
  clases: string[],
  objetivoId?: string | null
): Promise<ReglaAlerta[]> {
  return query<ReglaAlerta>(
    `SELECT id, clase, objetivo_id, dias_antes, umbral_pct, push, activa
       FROM alerta_reglas
      WHERE clase = ANY($1::text[])
        AND (objetivo_id IS NOT DISTINCT FROM $2)
      ORDER BY id`,
    [clases, objetivoId ?? null]
  );
}
