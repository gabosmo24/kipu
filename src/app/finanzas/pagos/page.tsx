import {
  CreditCard,
  Landmark,
  CalendarClock,
  Home,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { getPaymentsAgenda } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import type { AgendaItem } from "@/lib/finanzas/types";
import PagoButton from "@/components/finanzas/pago-button";

export const dynamic = "force-dynamic";

const ICON: Record<AgendaItem["kind"], LucideIcon> = {
  card: CreditCard,
  loan: Landmark,
  msi: CalendarClock,
  home: Home,
  bolt: Zap,
};

function fechaLabel(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const d = new Date(`${iso}T00:00:00Z`);
  const dow = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getUTCDay()];
  return `${dow} ${d.getUTCDate()} ${meses[d.getUTCMonth()]}`;
}

export default async function PagosPage() {
  const agenda = await getPaymentsAgenda(30);
  const total = agenda.items.reduce((s, i) => s + i.amount, 0);

  // Agrupar por fecha conservando el orden ya ordenado.
  const groups: Array<{ date: string; items: AgendaItem[] }> = [];
  for (const it of agenda.items) {
    const last = groups[groups.length - 1];
    if (last && last.date === it.date) last.items.push(it);
    else groups.push({ date: it.date, items: [it] });
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Comprometido (30 días)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-danger">
            {mxn(total)}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Saldo disponible (débito)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-success">
            {mxn(agenda.saldo_hoy)}
          </div>
        </div>
      </div>

      {agenda.items.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nada por pagar en los próximos 30 días.
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => {
            const overdue = g.date < agenda.today;
            return (
              <section key={g.date}>
                <h2
                  className={`mb-2 text-xs font-semibold ${
                    overdue ? "text-danger" : "text-muted"
                  }`}
                >
                  {fechaLabel(g.date, agenda.today)}
                  {overdue ? " · vencido" : ""}
                </h2>
                <div className="space-y-2">
                  {g.items.map((it) => {
                    const Icon = ICON[it.kind];
                    return (
                      <div
                        key={it.id}
                        className="rounded-app border border-line bg-surface px-3 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                              it.tipo === "deuda"
                                ? "bg-danger/10 text-danger"
                                : "bg-surface-2 text-muted"
                            }`}
                          >
                            <Icon size={15} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{it.name}</div>
                            <div className="truncate text-xs text-muted">{it.meta}</div>
                          </div>
                          <div className="shrink-0 font-mono text-sm font-semibold">
                            {mxn(it.amount)}
                          </div>
                          {it.account_id && (
                            <PagoButton
                              targetId={it.account_id}
                              defaultAmount={it.amount}
                              sources={agenda.sources}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
