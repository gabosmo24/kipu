import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  getAccount,
  getFinancialAccounts,
  getMovements,
  getCardTransactions,
  getInstallmentPlans,
  getSubcategories,
  getCreditoDetalle,
} from "@/lib/finanzas/queries";
import {
  mxn,
  KIND_LABEL,
  ENTITY_LABEL,
  CREDIT_TYPE_LABEL,
  esLiquida,
  esActivo,
  esDeuda,
  esCredito,
  esPrestamo,
} from "@/lib/finanzas/dominio";
import { proyectar, tablaAmortizacion } from "@/lib/finanzas/amortizacion";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CreditoPagoForm from "@/components/finanzas/credito-pago-form";
import CreditoCotejarForm from "@/components/finanzas/credito-cotejar-form";
import CreditoDatosForm from "@/components/finanzas/credito-datos-form";
import CreditoPagoItem from "@/components/finanzas/credito-pago-item";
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
  const isDebt = esDeuda(account.kind);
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
              {esCredito(account.kind) && account.credit_type
                ? ` · ${CREDIT_TYPE_LABEL[account.credit_type] ?? ""}`
                : ""}
              {account.institution ? ` · ${account.institution}` : ""} · {ENTITY_LABEL[account.entity]}
            </div>
          </div>
          <div className="text-right">
            <div className={`font-mono text-xl font-semibold ${isDebt ? "text-danger" : "text-text"}`}>
              {isDebt ? "−" : ""}
              {mxn(Math.abs(account.balance))}
            </div>
            <div className="text-[11px] text-muted">
              {esCredito(account.kind)
                ? account.balance_as_of
                  ? `Al ${account.balance_as_of.slice(0, 10)}`
                  : "Saldo capturado"
                : account.derived
                  ? "Saldo derivado"
                  : "Saldo capturado"}
            </div>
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

        {isCard && (
          <div className="mt-4">
            <PayForAccount targetId={account.id} amount={account.next_due_amount ?? account.balance} />
          </div>
        )}
        {(esCredito(account.kind) || esPrestamo(account.kind)) && (
          <CreditoAcciones cuenta={account} />
        )}
      </div>

      {isCard ? (
        <CardBody accountId={account.id} />
      ) : esCredito(account.kind) ? (
        <CreditoBody cuenta={account} />
      ) : esPrestamo(account.kind) ? (
        <PrestamoBody cuenta={account} />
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

/* ---- Crédito: pagar, cotejar con el banco y editar datos ---- */

async function CreditoAcciones({ cuenta }: { cuenta: FinancialAccount }) {
  const [cuentas, detalle] = await Promise.all([
    getFinancialAccounts(),
    getCreditoDetalle(cuenta.id),
  ]);
  // De mayor a menor saldo: la cuenta con más fondos es la que suele pagar.
  const origenes = cuentas
    .filter((a) => esLiquida(a.kind))
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }))
    .sort((x, y) => y.balance - x.balance);
  const prestamo = esPrestamo(cuenta.kind);
  const modo = prestamo ? ("prestamo" as const) : ("credito" as const);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-1.5">
      <BotonModal
        label={prestamo ? "Registrar abono" : "Registrar pago"}
        title={prestamo ? "Abono al préstamo" : "Pago del crédito"}
        icon="out"
        tone="danger"
        wide
      >
        <CreditoPagoForm
          accountId={cuenta.id}
          saldo={cuenta.balance}
          tasaAnual={cuenta.interest_rate_tia}
          mensualidad={cuenta.installment_amount}
          origenes={origenes}
          conceptosPrevios={detalle.conceptosPrevios}
          modo={modo}
        />
      </BotonModal>
      <BotonModal
        label={prestamo ? "Ajustar saldo" : "Cotejar con el banco"}
        title={prestamo ? "Ajustar el saldo del préstamo" : "Cotejar saldo con el banco"}
        icon="cuenta"
        variant="outline"
        wide
      >
        <CreditoCotejarForm
          accountId={cuenta.id}
          estimado={cuenta.balance}
          pagosHechos={cuenta.installments_paid}
          modo={modo}
        />
      </BotonModal>
      {!prestamo && (
        <BotonModal
          label="Datos del crédito"
          title="Datos del crédito"
          icon="editar"
          variant="outline"
          wide
        >
          <CreditoDatosForm cuenta={cuenta} />
        </BotonModal>
      )}
    </div>
  );
}

/** Préstamo informal: solo abonos, sin tabla ni intereses. */
async function PrestamoBody({ cuenta }: { cuenta: FinancialAccount }) {
  const detalle = await getCreditoDetalle(cuenta.id);
  return (
    <div className="mt-6 space-y-6">
      <p className="rounded-app border border-line bg-surface-2 px-3 py-2.5 text-xs leading-snug text-muted">
        Un préstamo no lleva tasa ni tabla de pagos: lo que abonas baja completo de la deuda. Si el
        saldo se desfasa de lo que traes con esa persona, ajústalo con “Ajustar saldo”.
      </p>
      <section>
        <h2 className="mb-2 text-sm font-semibold text-muted">Abonos registrados</h2>
        {detalle.pagos.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            Todavía no registras abonos de este préstamo.
          </p>
        ) : (
          <ul className="space-y-2">
            {detalle.pagos.map((p) => (
              <CreditoPagoItem key={p.id} accountId={cuenta.id} pago={p} />
            ))}
          </ul>
        )}
        {detalle.pagos.length > 0 && (
          <p className="mt-2 text-[11px] text-muted">
            Abonado: <span className="font-mono text-success">{mxn(detalle.capitalPagado)}</span>
          </p>
        )}
      </section>
    </div>
  );
}

async function CreditoBody({ cuenta }: { cuenta: FinancialAccount }) {
  const detalle = await getCreditoDetalle(cuenta.id);
  const seguros = cuenta.payment_extras ?? 0;
  const mensualidad = cuenta.installment_amount ?? 0;
  const faltanDatos = cuenta.interest_rate_tia == null || mensualidad === 0;

  const proyeccion =
    mensualidad > 0 && cuenta.balance > 0
      ? proyectar({
          saldo: cuenta.balance,
          tasaAnual: cuenta.interest_rate_tia,
          pago: mensualidad,
          extras: seguros,
          proximoPago: cuenta.next_due_date,
          crecimientoAnual: cuenta.payment_growth_pct ?? 0,
        })
      : null;

  const tabla =
    mensualidad > 0 && cuenta.balance > 0
      ? tablaAmortizacion({
          saldo: cuenta.balance,
          tasaAnual: cuenta.interest_rate_tia,
          pago: mensualidad,
          extras: seguros,
          desdeFecha: cuenta.next_due_date,
          desdePago: (cuenta.installments_paid ?? 0) + 1,
          maxFilas: 12,
          crecimientoAnual: cuenta.payment_growth_pct ?? 0,
        })
      : [];

  // Tasa que implica el último pago capturado: interés / saldo × 12. Es la que
  // de verdad te está cobrando el banco, sin depender de lo que se capturó.
  const ultimo = detalle.pagos.find((p) => p.interes > 0 && (p.saldo_antes ?? 0) > 0);
  const tasaEfectiva =
    ultimo && ultimo.saldo_antes
      ? (ultimo.interes / ultimo.saldo_antes) * 12 * 100
      : null;

  const faltanPorPlazo =
    cuenta.installments_total != null
      ? cuenta.installments_total - (cuenta.installments_paid ?? 0)
      : null;
  const descuadre =
    proyeccion?.pagosRestantes != null && faltanPorPlazo != null
      ? proyeccion.pagosRestantes - faltanPorPlazo
      : null;
  const corte = detalle.ultimoCorte;
  const deriva = corte?.estimado != null ? corte.balance - corte.estimado : null;

  return (
    <div className="mt-6 space-y-6">
      {faltanDatos && (
        <p className="rounded-app border border-warning/40 bg-warning/5 px-3 py-2.5 text-xs leading-snug text-warning">
          Para que los cálculos salgan bien, captura la tasa de interés anual y la mensualidad en
          “Datos del crédito”. Mientras falten, un pago se aplicaría completo a la deuda.
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Dato label="Mensualidad" valor={mensualidad > 0 ? mxn(mensualidad) : "—"} />
        <Dato
          label={cuenta.rate_variable ? "Tasa anual (variable)" : "Tasa anual"}
          valor={cuenta.interest_rate_tia != null ? `${cuenta.interest_rate_tia}%` : "—"}
          sub={
            tasaEfectiva != null
              ? `${tasaEfectiva.toFixed(2)}% según tu último pago`
              : cuenta.interest_rate_cat != null
                ? `CAT ${cuenta.interest_rate_cat}%`
                : undefined
          }
        />
        <Dato
          label="Avance"
          valor={
            cuenta.installments_total
              ? `${cuenta.installments_paid ?? 0}/${cuenta.installments_total}`
              : "—"
          }
        />
        <Dato
          label="Liquidación estimada"
          valor={proyeccion?.fechaLiquidacion ?? "—"}
          sub={
            proyeccion?.pagosRestantes != null ? `en ${proyeccion.pagosRestantes} pagos` : undefined
          }
        />
      </section>

      {descuadre !== null && Math.abs(descuadre) > 2 && (
        <p className="rounded-app border border-line bg-surface-2 px-3 py-2.5 text-xs leading-snug text-muted">
          Ojo: por plazo te faltan <span className="font-mono text-text">{faltanPorPlazo}</span>{" "}
          pagos, pero con estos datos el saldo se liquida en{" "}
          <span className="font-mono text-text">{proyeccion?.pagosRestantes}</span>.{" "}
          {cuenta.rate_variable || (cuenta.payment_growth_pct ?? 0) > 0
            ? "En un crédito de tasa variable o pago creciente es normal: la proyección usa los datos de hoy y se acomoda cuando los actualices."
            : "Suele ser que la mensualidad incluye seguros o comisión, o que tu crédito es de pago creciente. Ajústalo en “Datos del crédito”."}
        </p>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-muted">Lo que llevas pagado</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Dato label="A capital" valor={mxn(detalle.capitalPagado)} tono="text-success" />
          <Dato label="En intereses" valor={mxn(detalle.interesesPagados)} tono="text-danger" />
          <Dato label="En seguros" valor={mxn(detalle.extrasPagados)} />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted">
          Solo cuenta los pagos registrados en Kipu
          {corte ? `, a partir del corte del ${corte.as_of}` : ""}.
        </p>
      </section>

      {corte && (
        <section className="rounded-app border border-line bg-surface px-3 py-2.5">
          <div className="text-xs font-medium">Último cotejo con el banco</div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            {corte.as_of} · saldo del banco{" "}
            <span className="font-mono text-text">{mxn(corte.balance)}</span>
            {deriva !== null && deriva !== 0 && (
              <>
                {" "}
                · Kipu calculaba{" "}
                <span className="font-mono text-text">{mxn(corte.estimado ?? 0)}</span> (
                {deriva > 0 ? "+" : "−"}
                {mxn(Math.abs(deriva))})
              </>
            )}
            {corte.nota ? ` · ${corte.nota}` : ""}
          </div>
        </section>
      )}

      {tabla.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">
            Próximos pagos (proyección)
          </h2>
          <div className="overflow-x-auto rounded-app border border-line">
            <table className="w-full min-w-[520px] text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">#</th>
                  <th className="px-3 py-2 text-left font-medium">Fecha</th>
                  <th className="px-3 py-2 text-right font-medium">Pago</th>
                  <th className="px-3 py-2 text-right font-medium">Interés</th>
                  <th className="px-3 py-2 text-right font-medium">Capital</th>
                  <th className="px-3 py-2 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {tabla.map((f) => (
                  <tr key={f.n} className="border-t border-line">
                    <td className="px-3 py-1.5 text-muted">{f.n}</td>
                    <td className="px-3 py-1.5">{f.fecha ?? "—"}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{mxn(f.pago)}</td>
                    <td className="px-3 py-1.5 text-right font-mono text-danger">{mxn(f.interes)}</td>
                    <td className="px-3 py-1.5 text-right font-mono text-success">{mxn(f.capital)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{mxn(f.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted">
            Es una estimación con los datos de hoy
            {(cuenta.payment_growth_pct ?? 0) > 0
              ? ` (la mensualidad sube ${cuenta.payment_growth_pct}% cada 12 pagos)`
              : ""}
            ; tu banco puede diferir por días exactos, seguros o comisiones
            {cuenta.rate_variable ? ", y tu tasa es variable" : ""}. Cuando lo cotejes, el saldo
            real manda.
          </p>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-muted">Pagos registrados</h2>
        {detalle.pagos.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            Todavía no registras pagos de este crédito.
          </p>
        ) : (
          <ul className="space-y-2">
            {detalle.pagos.map((p) => (
              <CreditoPagoItem key={p.id} accountId={cuenta.id} pago={p} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Dato({
  label,
  valor,
  sub,
  tono = "text-text",
}: {
  label: string;
  valor: string;
  sub?: string;
  tono?: string;
}) {
  return (
    <div className="rounded-app border border-line bg-surface px-3 py-2.5">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`mt-0.5 font-mono text-sm font-semibold ${tono}`}>{valor}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </div>
  );
}
