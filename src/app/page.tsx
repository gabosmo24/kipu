import Link from "next/link";
import {
  ArrowRight,
  TrendingUp,
  TriangleAlert,
  CalendarClock,
  ArrowDownLeft,
  ArrowUpRight,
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
import { mxn, todayMx, CATEGORIA_MAP } from "@/lib/finanzas/dominio";
import SaldoSparkline from "@/components/finanzas/saldo-sparkline";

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
    <div className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export default async function Home() {
  const month = todayMx().slice(0, 7);
  const [accounts, agenda, matrix, movimientos, cmp] = await Promise.all([
    getFinancialAccounts(),
    getPaymentsAgenda(30),
    getCashflowMatrix(),
    getMovements({ fromDays: 40, toDays: 0 }),
    getBudgetComparison(month),
  ]);

  const ov = accountsOverview(accounts);
  const porPagar = agenda.items.reduce((s, i) => s + i.amount, 0);
  const proximos = agenda.items.slice(0, 5);
  const recientes = movimientos.slice(0, 5);
  const saldoValues = [matrix.saldo_inicial, ...matrix.weeks.map((w) => w.saldo_final)];
  const runwayWeek = matrix.runway_week_index != null ? matrix.weeks[matrix.runway_week_index] : null;
  const shortcuts = NAV_LINKS.filter((l) => l.href !== "/");

  return (
    <div className="max-w-4xl">
      <header className="mb-6 anim-in">
        <h1 className="text-2xl font-semibold">Inicio</h1>
        <p className="mt-1 text-sm text-muted">{hoyLabel()}</p>
      </header>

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
        <Kpi label="Por pagar (30d)" value={mxn(porPagar)} tone="danger" href="/finanzas/pagos" />
      </section>

      {/* Proyección de saldo */}
      <section className="mb-6 rounded-xl border border-line bg-surface p-5 anim-in">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <TrendingUp size={16} className="text-accent" /> Proyección de saldo
          </h2>
          <Link href="/finanzas/flujo" className="text-xs text-accent">
            Ver flujo →
          </Link>
        </div>
        <SaldoSparkline values={saldoValues} runwayIndex={matrix.runway_week_index} />
        {runwayWeek ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
            <TriangleAlert size={13} /> Saldo negativo hacia la semana del {runwayWeek.label}.
          </p>
        ) : (
          <p className="mt-2 text-xs text-muted">
            Cierre proyectado: <span className="font-mono text-text">{mxn(matrix.totales.saldo_final_last)}</span>
          </p>
        )}
      </section>

      {/* Dos columnas */}
      <section className="mb-6 grid gap-4 md:grid-cols-2">
        {/* Próximos pagos */}
        <div className="rounded-xl border border-line bg-surface p-4 anim-in">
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
        <div className="rounded-xl border border-line bg-surface p-4 anim-in">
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
                const cat = m.category ? CATEGORIA_MAP.get(m.category) : null;
                return (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    {inflow ? (
                      <ArrowDownLeft size={14} className="shrink-0 text-success" />
                    ) : (
                      <ArrowUpRight size={14} className="shrink-0 text-danger" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    {cat && <span className="shrink-0 text-[11px] text-muted">{cat.label}</span>}
                    <span className={`shrink-0 font-mono text-xs font-medium ${inflow ? "text-success" : "text-text"}`}>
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
        <div className="grid grid-cols-2 gap-3 stagger sm:grid-cols-4">
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-2.5 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-accent"
            >
              <Icon size={18} className="text-accent" />
              <span className="text-sm font-medium">{label}</span>
              <ArrowRight size={14} className="ml-auto text-muted transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
