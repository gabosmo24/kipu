import Link from "next/link";
import {
  ArrowRight,
  TrendingUp,
  TriangleAlert,
  CalendarClock,
  ArrowDownLeft,
  ArrowUpRight,
  Sun,
  Clock,
  ListTodo,
} from "lucide-react";
import { NAV_LINKS } from "@/lib/nav";
import {
  getFinancialAccounts,
  accountsOverview,
  getPaymentsAgenda,
  getCashflowMatrix,
  getMovements,
  getBudgetComparison,
} from "@/lib/finanzas/queries";
import { mxn, todayMx, finDeMes, nombreMes } from "@/lib/finanzas/dominio";
import { getCategoriaMap } from "@/lib/finanzas/categorias";
import { getProximosEventos } from "@/lib/agenda";
import { query } from "@/lib/db";
import SaldoSparkline from "@/components/finanzas/saldo-sparkline";
import { getEtiquetas, getProyectos } from "@/lib/tareas";
import TareaForm from "@/components/pendientes/tarea-form";
import BotonModal from "@/components/ui/boton-modal";
import AgendarBoton from "@/components/agenda/agendar-boton";
import { getCurrentUser } from "@/lib/auth";
import { Tarjeta, clasesTarjeta } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

/** "Buenos días" / "Buenas tardes" / "Buenas noches", en hora de México. */
function saludo(): string {
  const h = Number(
    new Intl.DateTimeFormat("es-MX", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Mexico_City",
    }).format(new Date())
  );
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}

function hoyLabel(): string {
  const s = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Mexico_City",
  }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fechaCorta(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${meses[d.getUTCMonth()]}`;
}

export default async function Home() {
  const user = await getCurrentUser();
  const hoy = todayMx();
  const month = hoy.slice(0, 7);
  const [accounts, agenda, matrix, movimientos, cmp, eventos, pendientes, catMap] = await Promise.all([
    getFinancialAccounts(),
    getPaymentsAgenda(30),
    getCashflowMatrix(),
    getMovements({ fromDays: 40, toDays: 0 }),
    getBudgetComparison(month),
    getProximosEventos(),
    query<{ id: number; titulo: string; fecha_limite: string | null }>(
      `SELECT id, titulo, to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite
         FROM tareas WHERE estado = 'abierta' AND tarea_padre_id IS NULL
        ORDER BY creado_en DESC LIMIT 4`
    ),
    getCategoriaMap(),
  ]);

  // El alta de pendientes es la MISMA de la pantalla de Pendientes, así que
  // necesita su catálogo de proyectos y etiquetas. Se pide solo cuando el
  // bloque vacío se va a pintar: en el caso normal —tener pendientes— el
  // dashboard no paga esas dos consultas.
  const sinPendientes = pendientes.length === 0;
  const [proyectosTarea, etiquetasTarea] = sinPendientes
    ? await Promise.all([getProyectos(), getEtiquetas()])
    : [[], []];

  const eventosHoy = eventos.filter((e) => e.fecha === hoy);
  const proximosEventos = eventos.filter((e) => e.fecha > hoy).slice(0, 4);
  const ov = accountsOverview(accounts);
  // Por mes calendario, no ventana móvil: así el número sí se vacía al cerrar el mes.
  const cierreMes = finDeMes(hoy);
  const compromisosDelMes = agenda.items.filter((i) => i.date <= cierreMes);
  const porPagar = compromisosDelMes.reduce((s, i) => s + i.amount, 0);
  const proximos = agenda.items.slice(0, 5);
  const recientes = movimientos.slice(0, 5);
  // El primer punto es el saldo de hoy, así que las semanas van corridas una
  // posición: el índice del runway hay que recorrerlo igual.
  const saldoValues = [matrix.saldo_inicial, ...matrix.weeks.map((w) => w.saldo_final)];
  const saldoLabels = ["hoy", ...matrix.weeks.map((w) => w.label)];
  // El saldo de cada semana es el del cierre, así que ese es el día que toca
  // mostrar al pasar el cursor.
  const saldoFechas = [hoy, ...matrix.weeks.map((w) => w.end)];
  const runwayWeek = matrix.runway_week_index != null ? matrix.weeks[matrix.runway_week_index] : null;
  const runwayPunto = matrix.runway_week_index == null ? null : matrix.runway_week_index + 1;
  const shortcuts = NAV_LINKS.filter((l) => l.href !== "/");

  // Lo que pide atención HOY y vive en OTRA pantalla. Cada renglón solo aparece
  // si de verdad pasa algo, así que en un día limpio esta franja no existe: eso
  // es lo que hace que la pantalla cambie con el día en vez de ser un tablero
  // fijo. El quiebre de saldo no entra aquí: ya se dice arriba, junto a la
  // línea que lo muestra.
  const vencidos = agenda.items.filter((i) => i.date < hoy);
  const venceHoy = agenda.items.filter((i) => i.date === hoy);
  const pendientesVencidos = pendientes.filter(
    (t) => t.fecha_limite != null && t.fecha_limite < hoy
  );
  const atencion: Array<{ texto: string; href: string; tono: "danger" | "warning" }> = [
    ...(vencidos.length > 0
      ? [
          {
            texto: `${vencidos.length} pago${vencidos.length === 1 ? "" : "s"} vencido${vencidos.length === 1 ? "" : "s"} · ${mxn(vencidos.reduce((s2, i) => s2 + i.amount, 0))}`,
            href: "/finanzas/pagos",
            tono: "danger" as const,
          },
        ]
      : []),
    ...(venceHoy.length > 0
      ? [
          {
            texto: `${venceHoy.length} pago${venceHoy.length === 1 ? "" : "s"} vence${venceHoy.length === 1 ? "" : "n"} hoy`,
            href: "/finanzas/pagos",
            tono: "warning" as const,
          },
        ]
      : []),
    ...(pendientesVencidos.length > 0
      ? [
          {
            texto: `${pendientesVencidos.length} pendiente${pendientesVencidos.length === 1 ? "" : "s"} fuera de fecha`,
            href: "/pendientes",
            tono: "warning" as const,
          },
        ]
      : []),
  ];

  return (
    <div className="w-full">
      <header className="mb-5 anim-in">
        <h1 className="text-2xl font-semibold">
          {saludo()}{user ? `, ${user.nombre.split(" ")[0]}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted">{hoyLabel()}</p>
      </header>

      {/* Hoy: agenda de hoy, lo que sigue y pendientes */}
      <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Agenda de hoy */}
        <Tarjeta padding="lg" anim className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Sun size={16} className="text-accent" /> Hoy en tu agenda
            </h2>
            <Link href="/agenda" className="text-xs text-accent">
              Ver →
            </Link>
          </div>
          {eventosHoy.length === 0 ? (
            <p className="py-3 text-center text-sm text-muted">
              Nada agendado hoy. ¡Día despejado! ☀️
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {eventosHoy.map((e) => (
                <li key={`${e.id}-${e.fecha}`} className="flex items-center gap-2 text-sm">
                  <Clock size={14} className="shrink-0 text-accent" />
                  {e.hora && <span className="shrink-0 font-mono text-xs text-muted">{e.hora}</span>}
                  <span className="min-w-0 flex-1 truncate">{e.titulo}</span>
                  {e.lugar && <span className="shrink-0 text-micro text-muted">{e.lugar}</span>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {/* Lo que viene después de hoy */}
        <Tarjeta padding="lg" anim className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock size={16} className="text-accent" /> Próximo en tu agenda
            </h2>
            <Link href="/agenda" className="text-xs text-accent">
              Ver →
            </Link>
          </div>
          {proximosEventos.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <p className="text-sm text-muted">Nada más por ahora. 🗓️</p>
              <AgendarBoton label="Agrega un evento o recordatorio" />
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {proximosEventos.map((e) => (
                <li key={`${e.id}-${e.fecha}`} className="flex items-center gap-2 text-sm">
                  <span className="w-14 shrink-0 text-xs text-muted">{fechaCorta(e.fecha, hoy)}</span>
                  <span className="min-w-0 flex-1 truncate">{e.titulo}</span>
                  {e.hora && (
                    <span className="shrink-0 font-mono text-micro text-muted">{e.hora}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {/* Pendientes abiertos */}
        <Tarjeta padding="lg" anim className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ListTodo size={16} className="text-accent" /> Pendientes abiertos
            </h2>
            <Link href="/pendientes" className="text-xs text-accent">
              Ver →
            </Link>
          </div>
          {sinPendientes ? (
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <p className="text-sm text-muted">Sin pendientes. 🎉</p>
              {/* `candidatas` va vacío y no es un olvido: este bloque solo
                  aparece cuando no hay pendientes abiertos, y las candidatas a
                  bloquear son justamente esos. */}
              <BotonModal label="Agrega un pendiente" title="Nuevo pendiente" wide>
                <TareaForm proyectos={proyectosTarea} etiquetasDisponibles={etiquetasTarea} />
              </BotonModal>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {pendientes.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0 truncate">{p.titulo}</span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </section>

      {/* La franja que hace que la pantalla no sea la misma todos los días:
          solo existe si hay algo que atender. En un día limpio, no ocupa nada. */}
      {atencion.length > 0 && (
        <section className="mb-5 flex flex-wrap gap-2 anim-in">
          {atencion.map((a) => (
            <Link
              key={a.href + a.texto}
              href={a.href}
              className={`inline-flex items-center gap-2 rounded-app border px-3 py-2 text-xs font-medium transition-colors ${
                a.tono === "danger"
                  ? "border-danger/40 bg-danger/10 text-danger hover:bg-danger/15"
                  : "border-warning/40 bg-warning/10 text-warning hover:bg-warning/15"
              }`}
            >
              <TriangleAlert size={14} className="shrink-0" />
              {a.texto}
            </Link>
          ))}
        </section>
      )}

      {/* El dinero: cuánto tienes y hacia dónde va. Antes eran dos bloques
          separados —una tarjeta de KPI con el disponible y, cuatro secciones
          más abajo, la proyección—, así que el dato y su tendencia no se leían
          juntos. Es el único momento grande de la pantalla. */}
      <Tarjeta as="section" padding="none" anim className="mb-4 overflow-hidden">
        <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center">
          <div>
            <div className="text-xs text-muted">Disponible hoy</div>
            <div className="font-mono text-4xl font-semibold tracking-tight text-success">
              {mxn(agenda.saldo_hoy)}
            </div>
            <div className="mt-1 text-micro text-muted">Débito y efectivo</div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="text-muted">
                Patrimonio{" "}
                <span className={`font-mono ${ov.neto >= 0 ? "text-success" : "text-danger"}`}>
                  {mxn(ov.neto)}
                </span>
              </span>
              <span className="text-muted">
                Por pagar en {nombreMes(hoy)}{" "}
                <span className="font-mono text-danger">{mxn(porPagar)}</span>
              </span>
              {/* En cero por déficit no es lo mismo que en cero por justo:
                  el número solo ya no lo distingue, así que lo dice al lado. */}
              <span className="text-muted">
                Capacidad de ahorro{" "}
                <span
                  className={`font-mono ${
                    cmp.income.deficit > 0
                      ? "text-danger"
                      : cmp.income.cap_ahorro > 0
                        ? "text-success"
                        : "text-text"
                  }`}
                >
                  {mxn(cmp.income.cap_ahorro)}
                </span>
                {cmp.income.deficit > 0 && (
                  <span className="text-danger">
                    {" "}· te pasas {mxn(cmp.income.deficit)}
                  </span>
                )}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <TrendingUp size={14} className="text-accent" /> Proyección hasta fin de año
              </span>
              <Link href="/finanzas/flujo" className="text-xs text-accent">
                Ver flujo →
              </Link>
            </div>
            <SaldoSparkline
              values={saldoValues}
              labels={saldoLabels}
              fechas={saldoFechas}
              runwayIndex={runwayPunto}
            />
            {runwayWeek ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-danger">
                <TriangleAlert size={13} /> Saldo negativo hacia la semana del {runwayWeek.label}.
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted">
                Cierre proyectado:{" "}
                <span
                  className={`font-mono ${
                    matrix.totales.saldo_final_last < 0 ? "text-danger" : "text-text"
                  }`}
                >
                  {mxn(matrix.totales.saldo_final_last)}
                </span>
              </p>
            )}
          </div>
        </div>
      </Tarjeta>

      {/* Dos columnas */}
      <section className="mb-6 grid gap-4 md:grid-cols-2">
        {/* Próximos pagos */}
        <Tarjeta anim className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock size={16} className="text-accent" /> Próximos pagos
            </h2>
            <Link href="/finanzas/pagos" className="text-xs text-accent">
              Todos →
            </Link>
          </div>
          {proximos.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">Nada por pagar pronto.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {proximos.map((it) => (
                <li key={it.id} className="flex items-center gap-2 text-sm">
                  <span className="w-12 shrink-0 text-xs text-muted">{fechaCorta(it.date, agenda.today)}</span>
                  <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  <span className="shrink-0 font-mono text-xs font-medium">{mxn(it.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {/* Movimientos recientes */}
        <Tarjeta anim className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Movimientos recientes</h2>
            <Link href="/finanzas/egresos" className="text-xs text-accent">
              Todos →
            </Link>
          </div>
          {recientes.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">Sin movimientos aún.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recientes.map((m) => {
                const inflow = m.event_type === "inflow";
                const cat = m.category ? catMap.get(m.category) : null;
                return (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    {inflow ? (
                      <ArrowDownLeft size={14} className="shrink-0 text-success" />
                    ) : (
                      <ArrowUpRight size={14} className="shrink-0 text-danger" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    {cat && <span className="shrink-0 text-micro text-muted">{cat.label}</span>}
                    <span className={`shrink-0 font-mono text-xs font-medium ${inflow ? "text-success" : "text-danger"}`}>
                      {inflow ? "+" : "−"}
                      {mxn(Math.abs(m.amount ?? 0))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Tarjeta>
      </section>

      {/* Shortcuts */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-muted">Accesos</h2>
        {/* Una columna por acceso: los 5 caben en la misma fila en pantalla amplia. */}
        <div
          className="grid grid-cols-2 gap-3 stagger sm:grid-cols-3 lg:grid-cols-6"
        >
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`group flex items-center gap-2.5 ${clasesTarjeta({ padding: "sm", hover: true })}`}
            >
              <Icon size={18} className="shrink-0 text-accent" />
              <span className="min-w-0 truncate text-sm font-medium">{label}</span>
              <ArrowRight
                size={14}
                className="ml-auto shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
