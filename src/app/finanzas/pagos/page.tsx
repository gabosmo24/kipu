import { CalendarClock } from "lucide-react";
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
import FilaPago from "@/components/finanzas/fila-pago";
import PageHead from "@/components/ui/page-head";
import BotonModal from "@/components/ui/boton-modal";
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import { resumenReglas } from "@/lib/alertas-ui";
import { EstadoVacio, Tarjeta } from "@/components/ui/paneles";
import { Kpi } from "@/components/ui/bloque-datos";

export const dynamic = "force-dynamic";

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
        <Kpi label="Por pagar (30 días)" value={money(total, base)} tone="danger" />
        <Kpi label="Disponible en débito" value={money(agenda.saldo_hoy, base)} tone="success" />
        {vencidos.length > 0 && (
          <Tarjeta tono="peligro">
            <div className="text-xs text-danger">Vencidos</div>
            <div className="mt-1 font-mono text-lg font-semibold text-danger">
              {vencidos.length} · {money(vencidos.reduce((s, i) => s + i.amount, 0), base)}
            </div>
          </Tarjeta>
        )}
      </div>

      {agenda.items.length === 0 ? (
        <EstadoVacio>
          Nada por pagar en los próximos 30 días. 🎉
        </EstadoVacio>
      ) : (
        <div className="space-y-4">
          {grupos.map((g) => {
            const e = etiquetaDia(g.date, agenda.today);
            const subtotal = g.items.reduce((s, i) => s + i.amount, 0);
            return (
              <Tarjeta as="section" key={g.date} padding="none" className="overflow-hidden">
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
                  {g.items.map((it) => (
                    <FilaPago
                      key={it.id}
                      item={it}
                      base={base}
                      sources={agenda.sources}
                      msi={it.account_id ? msiPorCuenta.get(it.account_id) : undefined}
                    />
                  ))}
                </ul>
              </Tarjeta>
            );
          })}
        </div>
      )}
    </div>
  );
}
