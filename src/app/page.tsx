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
import AgregarPendienteBoton from "@/components/pendientes/agregar-pendiente-boton";
import AgendarBoton from "@/components/agenda/agendar-boton";

export const dynamic = "force-dynamic";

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

function Kpi({
  label,
  value,
  tone = "text",
  href,
}: {
  label: string;
  value: string;
  tone?: "text" | "success" | "danger";
  href?: string;
}) {
  const cls = tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  const inner = (
    <div className="rounded-panel border border-line bg-surface p-4 transition-colors hover:border-accent">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export default async function Home() {
  const hoy = todayMx();
  const month = hoy.slice(0, 7);
  const [accounts, agenda, matrix, movimientos, cmp, eventos, pendientes, catMap] = await Promise.all([
    getFinancialAccounts(),
    getPaymentsAgenda(30),
    getCashflowMatrix(),
    getMovements({ fromDays: 40, toDays: 0 }),
    getBudgetComparison(month),
    getProximosEventos(),
    query<{ id: number; titulo: string }>(
      "SELECT id, titulo FROM tareas WHERE estado = 'abierta' AND tarea_padre_id IS NULL ORDER BY creado_en DESC LIMIT 4"
    ),
    getCategoriaMap(),
  ]);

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

  return (
    <div className="w-full">
      <header className="mb-6 anim-in">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">{hoyLabel()}</p>
      </header>

      {/* Hoy: agenda de hoy, lo que sigue y pendientes */}
      <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Agenda de hoy */}
        <div className="rounded-panel border border-line bg-surface p-5 anim-in">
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
        </div>

        {/* Lo que viene después de hoy */}
        <div className="rounded-panel border border-line bg-surface p-5 anim-in">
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
        </div>

        {/* Pendientes abiertos */}
        <div className="rounded-panel border border-line bg-surface p-5 anim-in">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ListTodo size={16} className="text-accent" /> Pendientes abiertos
            </h2>
            <Link href="/pendientes" className="text-xs text-accent">
              Ver →
            </Link>
          </div>
          {pendientes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <p className="text-sm text-muted">Sin pendientes. 🎉</p>
              <AgregarPendienteBoton label="Agrega un pendiente" variant="button" />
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
        </div>
      </section>

      {/* KPIs */}
      <section className="mb-6 grid grid-cols-2 gap-3 stagger sm:grid-cols-4">
        <Kpi label="Patrimonio neto" value={mxn(ov.neto)} tone={ov.neto >= 0 ? "success" : "danger"} href="/finanzas" />
        <Kpi label="Disponible" value={mxn(agenda.saldo_hoy)} tone="success" href="/finanzas/saldos" />
        <Kpi
          label="Cap. de ahorro"
          value={mxn(cmp.income.cap_ahorro)}
          tone={cmp.income.cap_ahorro >= 0 ? "success" : "danger"}
          href="/finanzas/presupuesto"
        />
        <Kpi
          label={`Por pagar (${nombreMes(hoy)})`}
          value={mxn(porPagar)}
          tone="danger"
          href="/finanzas/pagos"
        />
      </section>

      {/* Proyección de saldo */}
      <section className="mb-6 rounded-panel border border-line bg-surface p-5 anim-in">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <TrendingUp size={16} className="text-accent" /> Proyección de saldo
          </h2>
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
          <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
            <TriangleAlert size={13} /> Saldo negativo hacia la semana del {runwayWeek.label}.
          </p>
        ) : (
          <p className="mt-2 text-xs text-muted">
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
      </section>

      {/* Dos columnas */}
      <section className="mb-6 grid gap-4 md:grid-cols-2">
        {/* Próximos pagos */}
        <div className="rounded-panel border border-line bg-surface p-4 anim-in">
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
        </div>

        {/* Movimientos recientes */}
        <div className="rounded-panel border border-line bg-surface p-4 anim-in">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Movimientos recientes</h2>
            <Link href="/finanzas/movimientos" className="text-xs text-accent">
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
        </div>
      </section>

      {/* Shortcuts */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-muted">Accesos</h2>
        {/* Una columna por acceso: los 5 caben en la misma fila en pantalla amplia. */}
        <div
          className="grid grid-cols-2 gap-3 stagger sm:grid-cols-3 lg:grid-cols-5"
        >
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-2.5 rounded-panel border border-line bg-surface p-3 transition-colors hover:border-accent"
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
