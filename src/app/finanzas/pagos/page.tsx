import {
  CreditCard,
  Landmark,
  CalendarClock,
  Home,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  getPaymentsAgenda,
  getMonedaBase,
  getInstallmentPlans,
  getResumenPagos,
  getFinancialAccounts,
} from "@/lib/finanzas/queries";
import { money, esLiquida } from "@/lib/finanzas/dominio";
import PagoGeneralForm from "@/components/finanzas/pago-general-form";
import type { AgendaItem } from "@/lib/finanzas/types";
import PagoButton from "@/components/finanzas/pago-button";
import PageHead from "@/components/ui/page-head";
import BotonModal from "@/components/ui/boton-modal";
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import { resumenReglas } from "@/lib/alertas-ui";

export const dynamic = "force-dynamic";

const ICON: Record<AgendaItem["kind"], LucideIcon> = {
  card: CreditCard,
  loan: Landmark,
  msi: CalendarClock,
  home: Home,
  bolt: Zap,
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function diasEntre(a: string, b: string): number {
  return Math.round(
    (new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / 86_400_000
  );
}

function etiquetaDia(iso: string, hoy: string): { titulo: string; nota: string; tono: string } {
  const d = new Date(`${iso}T00:00:00Z`);
  const n = diasEntre(iso, hoy);
  const fecha = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
  if (n < 0) return { titulo: fecha, nota: `vencido hace ${Math.abs(n)} d`, tono: "text-danger" };
  if (n === 0) return { titulo: "Hoy", nota: fecha, tono: "text-accent" };
  if (n === 1) return { titulo: "Mañana", nota: fecha, tono: "text-warning" };
  return { titulo: fecha, nota: `en ${n} días`, tono: "text-muted" };
}

export default async function PagosPage() {
  const [agenda, base, plans, reglasAlerta, resumenPagos, cuentas] = await Promise.all([
    getPaymentsAgenda(30),
    getMonedaBase(),
    getInstallmentPlans(),
    getReglas(["pago_proximo"]),
    getResumenPagos(),
    getFinancialAccounts(),
  ]);
  const origenesPago = cuentas
    .filter((a) => esLiquida(a.kind))
    .sort((x, y) => y.balance - x.balance)
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));
  // MSI activos por tarjeta, para ofrecer avanzarlos al pagarla.
  const msiPorCuenta = new Map<string, { planes: number; mensual: number }>();
  for (const p of plans) {
    if (!p.account_id || p.installments_total - p.installments_paid <= 0) continue;
    const e = msiPorCuenta.get(p.account_id) ?? { planes: 0, mensual: 0 };
    e.planes += 1;
    e.mensual += p.monthly_amount;
    msiPorCuenta.set(p.account_id, e);
  }
  const total = agenda.items.reduce((s, i) => s + i.amount, 0);
  const vencidos = agenda.items.filter((i) => i.date < agenda.today);

  // Agrupar por fecha (ya vienen ordenados cronológicamente).
  const grupos: Array<{ date: string; items: AgendaItem[] }> = [];
  for (const it of agenda.items) {
    const last = grupos[grupos.length - 1];
    if (last && last.date === it.date) last.items.push(it);
    else grupos.push({ date: it.date, items: [it] });
  }

  return (
    <div className="w-full">
      <PageHead
        icon={CalendarClock}
        title="Agenda de pagos"
        sub="Lo que tienes que pagar en los próximos 30 días."
      >
        <BotonModal label="Registrar pago" title="Registrar pago" icon="out" variant="outline" wide>
          <PagoGeneralForm destinos={resumenPagos} origenes={origenesPago} />
        </BotonModal>
        <BotonModal
          label="Alertas"
          title="Avisos de pagos"
          icon="recordatorio"
          variant="outline"
          activo={resumenReglas(reglasAlerta).activas > 0}
          activoTitulo={resumenReglas(reglasAlerta).titulo}
        >
          <ReglasForm
            clases={["pago_proximo"]}
            reglas={reglasAlerta}
            nota="Aplica a todo lo que aparece en esta agenda: tarjetas, créditos, MSI y recurrentes."
          />
        </BotonModal>
      </PageHead>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Por pagar (30 días)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-danger">{money(total, base)}</div>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <div className="text-xs text-muted">Disponible en débito</div>
          <div className="mt-1 font-mono text-lg font-semibold text-success">
            {money(agenda.saldo_hoy, base)}
          </div>
        </div>
        {vencidos.length > 0 && (
          <div className="rounded-panel border border-danger bg-danger/5 p-4">
            <div className="text-xs text-danger">Vencidos</div>
            <div className="mt-1 font-mono text-lg font-semibold text-danger">
              {vencidos.length} · {money(vencidos.reduce((s, i) => s + i.amount, 0), base)}
            </div>
          </div>
        )}
      </div>

      {agenda.items.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nada por pagar en los próximos 30 días. 🎉
        </p>
      ) : (
        <div className="space-y-4">
          {grupos.map((g) => {
            const e = etiquetaDia(g.date, agenda.today);
            const subtotal = g.items.reduce((s, i) => s + i.amount, 0);
            return (
              <section key={g.date} className="overflow-hidden rounded-panel border border-line bg-surface">
                <div className="flex items-center justify-between border-b border-line bg-surface-2/50 px-4 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className={`text-sm font-semibold ${e.tono}`}>{e.titulo}</span>
                    <span className="text-micro text-muted">{e.nota}</span>
                  </div>
                  <span className="font-mono text-xs font-medium text-muted">
                    {money(subtotal, base)}
                  </span>
                </div>
                <ul className="divide-y divide-line">
                  {g.items.map((it) => {
                    const Icon = ICON[it.kind];
                    return (
                      <li key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                            it.tipo === "deuda" ? "bg-danger/10 text-danger" : "bg-surface-2 text-muted"
                          }`}
                        >
                          <Icon size={15} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{it.name}</div>
                          <div className="truncate text-xs text-muted">{it.meta}</div>
                        </div>
                        <div className="shrink-0 font-mono text-sm font-semibold">
                          {money(it.amount, base)}
                        </div>
                        {it.account_id && (
                          <PagoButton
                            targetId={it.account_id}
                            defaultAmount={it.amount}
                            sources={agenda.sources}
                            msi={msiPorCuenta.get(it.account_id)}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
