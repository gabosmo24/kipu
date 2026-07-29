import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { getCalendarItems, type CalendarItem } from "@/lib/agenda";
import { mxn, todayMx } from "@/lib/finanzas/dominio";

export const dynamic = "force-dynamic";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DOW = ["L", "M", "M", "J", "V", "S", "D"];

function shiftMonth(ym: string, delta: number): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + delta;
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const sp = await searchParams;
  const today = todayMx();
  const ym = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : today.slice(0, 7);
  const items = await getCalendarItems(ym);

  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) {
    if (!byDay.has(it.date)) byDay.set(it.date, []);
    byDay.get(it.date)!.push(it);
  }

  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const firstWeekday = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // lunes=0
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const chipCls = (k: CalendarItem["kind"]) =>
    k === "evento" ? "bg-accent-soft text-accent" : k === "inflow" ? "bg-success/10 text-success" : "bg-danger/10 text-danger";

  return (
    <div className="max-w-3xl">
      <header className="mb-6 anim-in">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <CalendarDays size={24} className="text-accent" /> Calendario
        </h1>
        <p className="mt-1 text-sm text-muted">Agenda y movimientos del mes.</p>
      </header>

      <div className="mb-4 flex items-center justify-between">
        <Link href={`/calendario?mes=${shiftMonth(ym, -1)}`} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Mes anterior">
          <ChevronLeft size={16} />
        </Link>
        <h2 className="text-sm font-semibold capitalize">
          {MESES[m - 1]} {y}
        </h2>
        <Link href={`/calendario?mes=${shiftMonth(ym, 1)}`} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Mes siguiente">
          <ChevronRight size={16} />
        </Link>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {DOW.map((d, i) => (
          <div key={i} className="pb-1 text-center text-[11px] font-medium text-muted">
            {d}
          </div>
        ))}
        {Array.from({ length: totalCells }).map((_, idx) => {
          const dayNum = idx - firstWeekday + 1;
          const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
          const date = `${ym}-${String(dayNum).padStart(2, "0")}`;
          const dayItems = inMonth ? byDay.get(date) ?? [] : [];
          const isToday = date === today;
          return (
            <div
              key={idx}
              className={`min-h-[76px] rounded-app border p-1.5 ${
                inMonth ? "border-line bg-surface" : "border-transparent"
              } ${isToday ? "ring-1 ring-accent" : ""}`}
            >
              {inMonth && (
                <>
                  <div className={`mb-1 text-right text-[11px] ${isToday ? "font-semibold text-accent" : "text-muted"}`}>
                    {dayNum}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {dayItems.slice(0, 3).map((it, i) => (
                      <div
                        key={i}
                        title={it.amount != null ? `${it.label} · ${mxn(it.amount)}` : it.label}
                        className={`truncate rounded px-1 py-0.5 text-[10px] ${chipCls(it.kind)}`}
                      >
                        {it.label}
                      </div>
                    ))}
                    {dayItems.length > 3 && (
                      <div className="px-1 text-[10px] text-muted">+{dayItems.length - 3}</div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Agenda
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-success" /> Ingresos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-danger" /> Egresos
        </span>
      </div>
    </div>
  );
}
