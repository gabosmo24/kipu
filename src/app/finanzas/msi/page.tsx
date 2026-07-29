import PageHead from "@/components/ui/page-head";
import { CalendarClock } from "lucide-react";
import { getInstallmentPlans, getFinancialAccounts } from "@/lib/finanzas/queries";
import { mxn } from "@/lib/finanzas/dominio";
import SegmentedBar from "@/components/ui/segmented-bar";
import MsiForm from "@/components/finanzas/msi-form";
import BotonModal from "@/components/ui/boton-modal";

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

  if (activos.length === 0) {
    return (
      <div className="w-full">
        <PageHead icon={CalendarClock} title="MSI" sub="Compras a meses sin intereses.">
          <BotonModal label="Nuevo MSI" title="Nueva compra a meses">
            <MsiForm tarjetas={tarjetas} />
          </BotonModal>
        </PageHead>
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Sin compras a meses activas. Registra la primera con “Nuevo MSI”.
        </p>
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
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Deuda MSI</div>
          <div className="mt-1 font-mono text-lg font-semibold text-danger">{mxn(deudaTotal)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Mensualidad total</div>
          <div className="mt-1 font-mono text-lg font-semibold">{mxn(mensualTotal)}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-muted">Planes activos</div>
          <div className="mt-1 font-mono text-lg font-semibold">{activos.length}</div>
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {activos.map((p) => {
          const avance = p.installments_paid / p.installments_total;
          return (
            <li key={p.id} className="rounded-xl border border-line bg-surface p-4">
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
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold">{mxn(p.monthly_amount)}/mes</div>
                  <div className="text-[11px] text-muted">Restan {mxn((p.installments_total - p.installments_paid) * p.monthly_amount)}</div>
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[11px] text-muted">
                  <span>{p.installments_paid}/{p.installments_total} pagadas</span>
                  <span>{Math.round(avance * 100)}%</span>
                </div>
                <SegmentedBar total={p.installments_total} paid={p.installments_paid} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
