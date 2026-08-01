import PageHead from "@/components/ui/page-head";
import { CalendarClock } from "lucide-react";
import { getInstallmentPlans, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import SegmentedBar from "@/components/ui/segmented-bar";
import MsiForm from "@/components/finanzas/msi-form";
import MsiEditar from "@/components/finanzas/msi-editar";
import BotonModal from "@/components/ui/boton-modal";
import { EstadoVacio, Tarjeta } from "@/components/ui/paneles";
import { Kpi } from "@/components/ui/bloque-datos";

export const dynamic = "force-dynamic";

const COVERAGE_LABEL: Record<string, string> = {
  self: "Propio",
  company: "Empresa",
  tita: "Espejo",
  other: "Otro",
};

export default async function MsiPage() {
  const [plans, cuentas] = await Promise.all([getInstallmentPlans(), getFinancialAccounts()]);
  const tarjetas = cuentas
    .filter((a) => a.kind === "credit_card")
    .map((a) => ({ id: a.id, name: a.name, institution: a.institution }));
  const nombreTarjeta = new Map(cuentas.map((a) => [a.id, a.name]));
  const activos = plans.filter((p) => p.installments_total - p.installments_paid > 0);
  const deudaTotal = activos.reduce(
    (s, p) => s + (p.installments_total - p.installments_paid) * p.monthly_amount,
    0
  );
  const mensualTotal = activos.reduce((s, p) => s + p.monthly_amount, 0);
  // Relación pagado / pendiente sobre el total contratado.
  const pagadoTotal = activos.reduce((s, p) => s + p.installments_paid * p.monthly_amount, 0);
  const contratado = pagadoTotal + deudaTotal;
  const avanceTotal = contratado > 0 ? pagadoTotal / contratado : 0;

  if (activos.length === 0) {
    return (
      <div className="w-full">
        <PageHead icon={CalendarClock} title="MSI" sub="Compras a meses sin intereses.">
          <BotonModal label="Nuevo MSI" title="Nueva compra a meses" icon="tarjeta">
            <MsiForm tarjetas={tarjetas} />
          </BotonModal>
        </PageHead>
        <EstadoVacio>
          Sin compras a meses activas. Registra la primera con “Nuevo MSI”.
        </EstadoVacio>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={CalendarClock} title="MSI" sub="Compras a meses sin intereses.">
        <BotonModal label="Nuevo MSI" title="Nueva compra a meses">
          <MsiForm tarjetas={tarjetas} />
        </BotonModal>
      </PageHead>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Deuda MSI" value={mxn(deudaTotal)} tone="danger" />
        <Kpi label="Mensualidad total" value={mxn(mensualTotal)} />
        <Kpi label="Ya pagado" value={mxn(pagadoTotal)} tone="success" />
        <Kpi label="Planes activos" value={activos.length} />
      </div>

      {/* Avance global: cuánto llevas pagado de todo lo contratado a meses */}
      <Tarjeta className="mb-5">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
          <span className="text-muted">
            Pagado <span className="font-mono text-success">{mxn(pagadoTotal)}</span> de{" "}
            <span className="font-mono text-text">{mxn(contratado)}</span> ·{" "}
            <span className="font-mono text-danger">{mxn(deudaTotal)}</span> por pagar
          </span>
          <span className="font-medium">{Math.round(avanceTotal * 100)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${Math.round(avanceTotal * 100)}%` }}
          />
        </div>
      </Tarjeta>

      <ul className="flex flex-col gap-2">
        {activos.map((p) => {
          const avance = p.installments_paid / p.installments_total;
          return (
            <Tarjeta as="li" key={p.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarClock size={18} className="text-accent" />
                  <div>
                    <div className="font-medium">{p.plan_name}</div>
                    <div className="text-xs text-muted">
                      {[p.account_id ? nombreTarjeta.get(p.account_id) ?? p.account_name_snapshot : p.account_name_snapshot, p.merchant, COVERAGE_LABEL[p.coverage]]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold">{mxn(p.monthly_amount)}/mes</div>
                    <div className="text-micro text-muted">
                      Restan {mxn((p.installments_total - p.installments_paid) * p.monthly_amount)}
                    </div>
                  </div>
                  <MsiEditar plan={p} tarjetas={tarjetas} />
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-micro text-muted">
                  <span>{p.installments_paid}/{p.installments_total} pagadas</span>
                  <span>{Math.round(avance * 100)}%</span>
                </div>
                <SegmentedBar total={p.installments_total} paid={p.installments_paid} />
              </div>
            </Tarjeta>
          );
        })}
      </ul>
    </div>
  );
}
