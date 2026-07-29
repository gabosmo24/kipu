import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  getAccount,
  getFinancialAccounts,
  getMovements,
  getCardTransactions,
  getInstallmentPlans,
  getSubcategories,
} from "@/lib/finanzas/queries";
import { mxn, KIND_LABEL, ENTITY_LABEL, esLiquida, esActivo } from "@/lib/finanzas/dominio";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import TraspasoForm from "@/components/finanzas/traspaso-form";
import CardTxnForm from "@/components/finanzas/card-txn-form";
import CardTxnItem from "@/components/finanzas/card-txn-item";
import SegmentedBar from "@/components/ui/segmented-bar";
import MsiForm from "@/components/finanzas/msi-form";
import BotonModal from "@/components/ui/boton-modal";
import MsiEditar from "@/components/finanzas/msi-editar";
import PagoButton from "@/components/finanzas/pago-button";

export const dynamic = "force-dynamic";

export default async function CuentaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await getAccount(id);

  if (!account) {
    return (
      <div className="w-full">
        <Link href="/finanzas" className="text-sm text-accent">
          ← Volver a Finanzas
        </Link>
        <p className="mt-6 rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Cuenta no encontrada.
        </p>
      </div>
    );
  }

  const isCard = account.kind === "credit_card";
  const isDebt = isCard || account.kind === "loan";
  const usoPct = isCard && account.credit_limit ? Math.min(1, account.balance / account.credit_limit) : null;

  // Desglose del saldo de la tarjeta: lo que resta de MSI vive en su propia
  // tabla, así que aquí se compara contra el saldo para detectar descuadres.
  const planes = isCard ? await getInstallmentPlans() : [];
  const msiPendiente = planes
    .filter((p) => p.account_id === account.id)
    .reduce((s, p) => s + (p.installments_total - p.installments_paid) * p.monthly_amount, 0);
  const revolvente = account.balance - msiPendiente;

  return (
    <div className="w-full">
      <Link href="/finanzas" className="inline-flex items-center gap-1 text-sm text-accent">
        <ArrowLeft size={15} /> Cuentas
      </Link>

      <div className="mt-3 rounded-xl border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">{account.name}</div>
            <div className="mt-0.5 text-xs text-muted">
              {KIND_LABEL[account.kind]}
              {account.institution ? ` · ${account.institution}` : ""} · {ENTITY_LABEL[account.entity]}
            </div>
          </div>
          <div className="text-right">
            <div className={`font-mono text-xl font-semibold ${isDebt ? "text-danger" : "text-text"}`}>
              {isDebt ? "−" : ""}
              {mxn(Math.abs(account.balance))}
            </div>
            <div className="text-[11px] text-muted">{account.derived ? "Saldo derivado" : "Saldo capturado"}</div>
          </div>
        </div>

        {usoPct !== null && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[11px] text-muted">
              <span>Uso de línea · {mxn(account.balance)} de {mxn(account.credit_limit ?? 0)}</span>
              <span>{Math.round(usoPct * 100)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={`h-full rounded-full ${usoPct > 0.8 ? "bg-danger" : usoPct > 0.5 ? "bg-warning" : "bg-accent"}`} style={{ width: `${usoPct * 100}%` }} />
            </div>
          </div>
        )}

        {isCard && msiPendiente > 0 && (
          <div className="mt-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-[11px] leading-snug text-muted">
            Del saldo, <span className="font-mono text-text">{mxn(msiPendiente)}</span> es lo que
            resta de tus compras a meses
            {revolvente >= 0 ? (
              <>
                {" "}
                y <span className="font-mono text-text">{mxn(revolvente)}</span> es saldo normal.
              </>
            ) : (
              <>
                . El saldo capturado ({mxn(account.balance)}) es{" "}
                <span className="text-warning">menor</span> que eso: revisa el plazo o las
                mensualidades ya pagadas de tus MSI, o actualiza el saldo con el de tu estado
                de cuenta (que ya incluye las mensualidades por venir).
              </>
            )}
          </div>
        )}

        {account.next_due_date && (
          <div className="mt-3 text-xs text-muted">
            Próximo pago: <span className="text-text">{account.next_due_date}</span>
            {account.next_due_amount ? ` · ${mxn(account.next_due_amount)}` : ""}
          </div>
        )}

        {isDebt && (
          <div className="mt-4">
            <PayForAccount targetId={account.id} amount={account.next_due_amount ?? account.balance} />
          </div>
        )}
      </div>

      {isCard ? (
        <CardBody accountId={account.id} />
      ) : (
        <MovementsBody accountId={account.id} kind={account.kind} />
      )}
    </div>
  );
}

async function PayForAccount({ targetId, amount }: { targetId: string; amount: number }) {
  const [accounts, plans] = await Promise.all([getFinancialAccounts(), getInstallmentPlans()]);
  const sources = accounts
    .filter((a) => esLiquida(a.kind))
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));
  const activos = plans.filter(
    (p) => p.account_id === targetId && p.installments_total - p.installments_paid > 0
  );
  return (
    <PagoButton
      targetId={targetId}
      defaultAmount={amount}
      sources={sources}
      msi={{
        planes: activos.length,
        mensual: activos.reduce((s, p) => s + p.monthly_amount, 0),
      }}
    />
  );
}

async function CardBody({ accountId }: { accountId: string }) {
  const [txns, plans, cuentas] = await Promise.all([
    getCardTransactions(accountId),
    getInstallmentPlans(),
    getFinancialAccounts(),
  ]);
  const tarjetasOpc = cuentas
    .filter((a) => a.kind === "credit_card")
    .map((a) => ({ id: a.id, name: a.name, institution: a.institution }));
  const myPlans = plans.filter((p) => p.account_id === accountId);
  // Relación pagado / pendiente del total a meses de esta tarjeta.
  const msiPagado = myPlans.reduce((s, p) => s + p.installments_paid * p.monthly_amount, 0);
  const msiRestante = myPlans.reduce(
    (s, p) => s + (p.installments_total - p.installments_paid) * p.monthly_amount,
    0
  );
  const msiMensual = myPlans
    .filter((p) => p.installments_total - p.installments_paid > 0)
    .reduce((s, p) => s + p.monthly_amount, 0);

  return (
    <div className="mt-6 space-y-6">
      <div className="space-y-6">
        <section>
            <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 className="text-sm font-semibold text-muted">Compras a meses (MSI)</h2>
              <span className="font-mono text-xs font-medium text-muted">
                Pagado: <span className="text-success">{mxn(msiPagado)}</span>
                {" · "}
                Restan: <span className="text-danger">{mxn(msiRestante)}</span>
                {" · "}
                {mxn(msiMensual)}/mes
              </span>
              <span className="ml-auto">
                <BotonModal label="Nuevo MSI" title="Nueva compra a meses" icon="tarjeta" variant="outline">
                  <MsiForm accountId={accountId} />
                </BotonModal>
              </span>
            </div>
            {myPlans.length === 0 && (
              <p className="rounded-app border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                Sin compras a meses en esta tarjeta.
              </p>
            )}
            <ul className="space-y-2">
              {myPlans.map((p) => {
                const pagado = p.installments_paid * p.monthly_amount;
                const restante = (p.installments_total - p.installments_paid) * p.monthly_amount;
                const pct = p.installments_total
                  ? Math.round((p.installments_paid / p.installments_total) * 100)
                  : 0;
                return (
                  <li key={p.id} className="rounded-app border border-line bg-surface px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{p.plan_name}</div>
                        <div className="text-xs text-muted">
                          {p.installments_paid}/{p.installments_total} pagadas ·{" "}
                          {mxn(p.monthly_amount)}/mes
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <div className="font-mono text-sm font-semibold text-danger">
                            {mxn(restante)}
                          </div>
                          <div className="text-[11px] text-muted">por pagar</div>
                        </div>
                        <MsiEditar plan={p} tarjetas={tarjetasOpc} />
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <div className="mb-1 flex justify-between text-[11px] text-muted">
                        <span>
                          Pagado {mxn(pagado)} de {mxn(p.total_balance)}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <SegmentedBar total={p.installments_total} paid={p.installments_paid} />
                    </div>
                  </li>
                );
              })}
            </ul>
        </section>
        <section>
          <div className="mb-2 flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-muted">Movimientos de la tarjeta</h2>
            <span className="ml-auto">
              <BotonModal
                label="Nuevo movimiento"
                title="Cargo o pago de la tarjeta"
                icon="tarjeta"
                variant="outline"
              >
                <CardTxnForm accountId={accountId} />
              </BotonModal>
            </span>
          </div>
          {txns.length === 0 ? (
            <p className="rounded-app border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Sin cargos ni pagos registrados.
            </p>
          ) : (
            <ul className="space-y-2">
              {txns.map((t) => (
                <CardTxnItem key={t.id} txn={t} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

async function MovementsBody({ accountId, kind }: { accountId: string; kind: string }) {
  const [movs, accounts, subcats] = await Promise.all([
    getMovements({ accountId }),
    getFinancialAccounts(),
    getSubcategories(),
  ]);
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted">Movimientos</h2>
        <div className="flex items-center gap-1.5">
          <BotonModal
            label="Ingreso"
            title="Registrar ingreso"
            icon="in"
            tone="success"
            variant="outline"
            size="sm"
            wide
          >
            <MovimientoForm
              accounts={accounts}
              subcats={subcats}
              tipoFijo="inflow"
              accountId={accountId}
            />
          </BotonModal>
          <BotonModal
            label="Egreso"
            title="Registrar egreso"
            icon="out"
            tone="danger"
            variant="outline"
            size="sm"
            wide
          >
            <MovimientoForm
              accounts={accounts}
              subcats={subcats}
              tipoFijo="outflow"
              accountId={accountId}
            />
          </BotonModal>
          {esActivo(kind) && (
          <BotonModal
            label="Traspaso"
            title="Traspaso entre cuentas"
            icon="cuenta"
            variant="outline"
            size="sm"
          >
            <TraspasoForm accounts={accounts} />
          </BotonModal>
          )}
        </div>
      </div>
      {movs.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Sin movimientos en esta cuenta.
        </p>
      ) : (
        <ul className="space-y-2">
          {movs.map((m) => (
            <MovimientoItem key={m.id} mov={m} accounts={accounts} />
          ))}
        </ul>
      )}
    </section>
  );
}
