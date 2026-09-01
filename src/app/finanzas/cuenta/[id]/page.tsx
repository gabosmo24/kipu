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
  esBien,
} from "@/lib/finanzas/dominio";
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
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import { CLASES_TARJETA, CLASES_CREDITO } from "@/lib/alerta-reglas";
import MsiEditar from "@/components/finanzas/msi-editar";
import PagoButton from "@/components/finanzas/pago-button";
import ListaVerMas from "@/components/ui/lista-ver-mas";
import { resumenReglas } from "@/lib/alertas-ui";
import { EstadoVacio, Tarjeta } from "@/components/ui/paneles";
import { fechaMx } from "@/lib/fechas";
import { Bloque, Cifra, Renglones, Renglon } from "@/components/ui/bloque-datos";

export const dynamic = "force-dynamic";

/**
 * De dónde se entró al detalle. La misma cuenta se abre desde tres pantallas,
 * así que "volver" tiene que regresar a la de origen: quien entró por Tarjetas
 * espera Tarjetas, no Cuentas. Lo marca `?de=` en el enlace; sin él —enlace
 * pegado, favorito, recarga— cae a Cuentas, que es la lista completa.
 */
const ORIGENES: Record<string, { href: string; label: string }> = {
  tarjetas: { href: "/finanzas/tarjetas", label: "Tarjetas" },
  creditos: { href: "/finanzas/creditos", label: "Créditos" },
};

export default async function CuentaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string }>;
}) {
  const { id } = await params;
  const { de } = await searchParams;
  const origen = ORIGENES[de ?? ""] ?? { href: "/finanzas", label: "Cuentas" };
  const account = await getAccount(id);

  if (!account) {
    return (
      <div className="w-full">
        <Link href={origen.href} className="text-sm text-accent">
          ← Volver a {origen.label}
        </Link>
        <p className="mt-6 rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Cuenta no encontrada.
        </p>
      </div>
    );
  }

  const isCard = account.kind === "credit_card";
  const isDebt = esDeuda(account.kind);
  // Reglas propias de esta cuenta: la tarjeta trae tres, el crédito una.
  const esCreditoOPrestamo = esCredito(account.kind) || esPrestamo(account.kind);
  const reglasAlerta = isCard
    ? await getReglas(CLASES_TARJETA, account.id)
    : esCreditoOPrestamo
      ? await getReglas(CLASES_CREDITO, account.id)
      : [];
  const avisos = resumenReglas(reglasAlerta);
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
      <Link href={origen.href} className="inline-flex items-center gap-1 text-sm text-accent">
        <ArrowLeft size={15} /> {origen.label}
      </Link>

      <Tarjeta padding="lg" className="mt-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">
              {account.name}
              {account.account_mask && (
                <span className="ml-2 font-mono text-sm font-normal text-muted">
                  ····{account.account_mask}
                </span>
              )}
            </h1>
            <div className="mt-0.5 text-xs text-muted">
              {KIND_LABEL[account.kind]}
              {esCredito(account.kind) && account.credit_type
                ? ` · ${CREDIT_TYPE_LABEL[account.credit_type] ?? ""}`
                : ""}
              {account.institution ? ` · ${account.institution}` : ""}
              {esCredito(account.kind) ? "" : ` · ${ENTITY_LABEL[account.entity]}`}
            </div>
          </div>
          <div className="text-right">
            <div className={`font-mono text-xl font-semibold ${isDebt ? "text-danger" : "text-text"}`}>
              {isDebt ? "−" : ""}
              {mxn(Math.abs(account.balance))}
            </div>
            <div className="text-micro text-muted">
              {esBien(account.kind)
                ? account.balance_as_of
                  ? `Valor al ${fechaMx(account.balance_as_of)}`
                  : "Valor capturado"
                : esCredito(account.kind)
                ? account.balance_as_of
                  ? `Al ${fechaMx(account.balance_as_of)}`
                  : "Saldo capturado"
                : account.derived
                  ? "Saldo derivado"
                  : "Saldo capturado"}
            </div>
          </div>
        </div>

        {usoPct !== null && (
          <div className="mt-4">
            <div className="mb-1 flex items-baseline justify-between gap-2 text-micro text-muted">
              <span className="shrink-0">
                Uso de línea <span className="font-mono">{mxn(account.balance)}</span> (
                {Math.round(usoPct * 100)}%)
              </span>
              <span className="truncate">
                Disponible:{" "}
                <span className="font-mono">
                  {mxn((account.credit_limit ?? 0) - account.balance)} de{" "}
                  {mxn(account.credit_limit ?? 0)}
                </span>
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={`h-full rounded-full ${usoPct > 0.8 ? "bg-danger" : usoPct > 0.5 ? "bg-warning" : "bg-accent"}`} style={{ width: `${usoPct * 100}%` }} />
            </div>
          </div>
        )}

        {isCard && msiPendiente > 0 && (
          <div className="mt-3 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro leading-snug text-muted">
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
            Próximo pago: <span className="text-text">{fechaMx(account.next_due_date)}</span>
            {account.next_due_amount ? ` · ${mxn(account.next_due_amount)}` : ""}
          </div>
        )}

        {isCard && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <PayForAccount targetId={account.id} amount={account.next_due_amount ?? account.balance} />
            <BotonModal
              label="Alertas"
              title={`Avisos de ${account.name}`}
              icon="recordatorio"
              variant="outline"
              size="sm"
              activo={avisos.activas > 0}
              activoTitulo={avisos.titulo}
            >
              <ReglasForm
                clases={CLASES_TARJETA}
                objetivoId={account.id}
                reglas={reglasAlerta}
                nota="Solo para esta tarjeta."
              />
            </BotonModal>
          </div>
        )}
        {(esCredito(account.kind) || esPrestamo(account.kind)) && (
          <>
            <CreditoAcciones cuenta={account} />
            <div className="mt-3">
              <BotonModal
                label="Alertas"
                title={`Avisos de ${account.name}`}
                icon="recordatorio"
                variant="outline"
                size="sm"
                activo={avisos.activas > 0}
                activoTitulo={avisos.titulo}
              >
                <ReglasForm
                  clases={CLASES_CREDITO}
                  objetivoId={account.id}
                  reglas={reglasAlerta}
                  nota="Solo para este crédito."
                />
              </BotonModal>
            </div>
          </>
        )}
      </Tarjeta>

      {isCard ? (
        <CardBody accountId={account.id} />
      ) : esCredito(account.kind) ? (
        <CreditoBody cuenta={account} />
      ) : esPrestamo(account.kind) ? (
        <PrestamoBody cuenta={account} />
      ) : esBien(account.kind) ? (
        <BienBody cuenta={account} />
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
  const [txns, plans, cuentas, movs, subcats] = await Promise.all([
    getCardTransactions(accountId),
    getInstallmentPlans(),
    getFinancialAccounts(),
    getMovements({ accountId }),
    getSubcategories(),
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
              <EstadoVacio>
                Sin compras a meses en esta tarjeta.
              </EstadoVacio>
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
                          <div className="text-micro text-muted">por pagar</div>
                        </div>
                        <MsiEditar plan={p} tarjetas={tarjetasOpc} />
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <div className="mb-1 flex justify-between text-micro text-muted">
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
            <EstadoVacio>
              Sin cargos ni pagos registrados.
            </EstadoVacio>
          ) : (
            <ul className="space-y-2">
              {txns.map((t) => (
                <CardTxnItem key={t.id} txn={t} />
              ))}
            </ul>
          )}
        </section>
        {/* Lo cargado a la tarjeta desde Egresos. Es deuda de esta tarjeta
            igual que un cargo de arriba —y así se suma al saldo—, pero vive en
            la libreta de movimientos: sin enseñarlo aquí, el saldo incluía
            cifras que no aparecían por ningún lado de la ficha. */}
        {movs.length > 0 && (
          <section>
            <div className="mb-2 flex items-baseline gap-2">
              <h2 className="text-sm font-semibold text-muted">
                Cargado a esta tarjeta desde Egresos
              </h2>
            </div>
            <ul className="space-y-2">
              {movs.map((m) => (
                <MovimientoItem
                  key={m.id}
                  mov={m}
                  accounts={cuentas}
                  subcats={subcats}
                />
              ))}
            </ul>
          </section>
        )}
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
        <EstadoVacio>
          Sin movimientos en esta cuenta.
        </EstadoVacio>
      ) : (
        <ul className="space-y-2">
          {movs.map((m) => (
            <MovimientoItem key={m.id} mov={m} accounts={accounts} subcats={subcats} />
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
          mensualidad={cuenta.next_due_amount ?? cuenta.installment_amount}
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

/** Bien: vale dinero y suma al patrimonio; no tiene movimientos. */
async function BienBody({ cuenta }: { cuenta: FinancialAccount }) {
  const cuentas = await getFinancialAccounts();
  const credito = cuenta.bien_credito_id
    ? cuentas.find((a) => a.id === cuenta.bien_credito_id)
    : null;
  const capital = credito ? cuenta.balance - credito.balance : null;

  return (
    <div className="mt-6 space-y-6">
      {credito ? (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">Bien y crédito</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Dato label="Valor del bien" valor={mxn(cuenta.balance)} />
            <Dato
              label={`Crédito · ${credito.name}`}
              valor={mxn(credito.balance)}
              tono="text-danger"
            />
            <Dato
              label="Diferencia"
              valor={mxn(capital ?? 0)}
              sub="valor menos crédito"
              tono={(capital ?? 0) >= 0 ? "text-success" : "text-danger"}
            />
          </div>
          <p className="mt-2 text-micro leading-snug text-muted">
            Cada pago que registres en{" "}
            <Link href={`/finanzas/cuenta/${credito.id}`} className="text-accent">
              {credito.name}
            </Link>{" "}
            baja el crédito y sube la diferencia.
          </p>
        </section>
      ) : (
        <p className="rounded-app border border-line bg-surface-2 px-3 py-2.5 text-xs leading-snug text-muted">
          Si este bien está financiado con un crédito, lígalo desde el lápiz de la tarjeta en
          Cuentas: verás la diferencia entre el crédito y su valor.
        </p>
      )}

      <EstadoVacio>
        Un bien no tiene movimientos. Su valor lo actualizas en{" "}
        <Link href="/finanzas/saldos" className="text-accent">
          Actualizar saldos
        </Link>
        .
      </EstadoVacio>
    </div>
  );
}

/** Préstamo informal: solo abonos, sin tabla ni intereses. */
async function PrestamoBody({ cuenta }: { cuenta: FinancialAccount }) {
  const [detalle, cuentas] = await Promise.all([
    getCreditoDetalle(cuenta.id),
    getFinancialAccounts(),
  ]);
  const origenes = cuentas
    .filter((a) => esLiquida(a.kind))
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }))
    .sort((x, y) => y.balance - x.balance);
  return (
    <div className="mt-6 space-y-6">
      <p className="rounded-app border border-line bg-surface-2 px-3 py-2.5 text-xs leading-snug text-muted">
        Lo que abonas baja completo de la deuda. Si el saldo se desfasa de lo que traes con esa
        persona, ajústalo con “Ajustar saldo”.
      </p>
      <section>
        <h2 className="mb-2 text-sm font-semibold text-muted">Abonos registrados</h2>
        {detalle.pagos.length === 0 ? (
          <EstadoVacio>
            Todavía no registras abonos de este préstamo.
          </EstadoVacio>
        ) : (
          <ListaVerMas
            etiqueta="abonos"
            items={detalle.pagos.map((p) => (
              <CreditoPagoItem
                key={p.id}
                accountId={cuenta.id}
                pago={p}
                saldo={cuenta.balance}
                origenes={origenes}
                modo="prestamo"
              />
            ))}
          />
        )}
        {detalle.pagos.length > 0 && (
          <p className="mt-2 text-micro text-muted">
            Abonado: <span className="font-mono text-success">{mxn(detalle.capitalPagado)}</span>
          </p>
        )}
      </section>
    </div>
  );
}

async function CreditoBody({ cuenta }: { cuenta: FinancialAccount }) {
  const [detalle, cuentas] = await Promise.all([
    getCreditoDetalle(cuenta.id),
    getFinancialAccounts(),
  ]);
  // Si un bien apunta a este crédito, se muestra el capital ya cubierto.
  const bien = cuentas.find((a) => a.bien_credito_id === cuenta.id) ?? null;
  const origenes = cuentas
    .filter((a) => esLiquida(a.kind))
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }))
    .sort((x, y) => y.balance - x.balance);
  // Todo lo que se muestra es dato capturado: la próxima mensualidad la dice el
  // banco (o el último pago registrado), no una fórmula.
  const proxima = cuenta.next_due_amount ?? cuenta.installment_amount ?? 0;
  const corte = detalle.ultimoCorte;
  const deriva = corte?.estimado != null ? corte.balance - corte.estimado : null;

  return (
    <div className="mt-6 space-y-6">
      {bien && (
        <section className="rounded-app border border-line bg-surface px-3.5 py-3">
          <div className="text-xs leading-snug">
            Financia{" "}
            <Link href={`/finanzas/cuenta/${bien.id}`} className="font-medium text-accent">
              {bien.name}
            </Link>
            , con un valor de <span className="font-mono">{mxn(bien.balance)}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line pt-2">
            <span className="text-micro text-muted">
              Diferencia entre el crédito y el valor del bien
            </span>
            <span
              className={`font-mono text-sm font-semibold ${
                bien.balance - cuenta.balance >= 0 ? "text-success" : "text-danger"
              }`}
            >
              {mxn(bien.balance - cuenta.balance)}
            </span>
          </div>
        </section>
      )}

      {/* Dos preguntas, dos bloques, con la misma jerarquía que Cuentas: qué
          debes pagar y qué llevas pagado. Antes eran siete recuadros del mismo
          tamaño seguidos, y el que importa —la próxima mensualidad— pesaba
          igual que "Pagos registrados". */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Bloque titulo="El crédito">
          <Cifra
            label="Próxima mensualidad"
            value={proxima > 0 ? mxn(proxima) : "—"}
            sub={cuenta.next_due_date ? `Vence el ${fechaMx(cuenta.next_due_date)}` : undefined}
          />
          <Renglones>
            <Renglon
              label="Avance"
              value={
                cuenta.installments_total
                  ? `${cuenta.installments_paid ?? 0}/${cuenta.installments_total}`
                  : "—"
              }
              barra={
                cuenta.installments_total
                  ? (cuenta.installments_paid ?? 0) / cuenta.installments_total
                  : undefined
              }
              sub={
                cuenta.installments_total
                  ? `${Math.round(((cuenta.installments_paid ?? 0) / cuenta.installments_total) * 100)}% pagado`
                  : undefined
              }
            />
            <Renglon
              label="Tasa anual"
              value={cuenta.interest_rate_tia != null ? `${cuenta.interest_rate_tia}%` : "—"}
              sub={
                cuenta.interest_rate_cat != null
                  ? `CAT ${cuenta.interest_rate_cat}% · informativa`
                  : "informativa"
              }
            />
            <Renglon label="Pagos registrados" value={String(detalle.pagos.length)} />
          </Renglones>
        </Bloque>

        <Bloque titulo="Lo que llevas pagado">
          <Cifra
            label="Total pagado"
            value={mxn(detalle.capitalPagado + detalle.interesesPagados + detalle.extrasPagados)}
            sub={
              corte
                ? `Solo los pagos registrados en Kipu, desde el corte del ${fechaMx(corte.as_of)}`
                : "Solo los pagos registrados en Kipu"
            }
          />
          <Renglones>
            <Renglon label="A capital" value={mxn(detalle.capitalPagado)} tone="success" sub="Lo que baja la deuda" />
            <Renglon label="En intereses" value={mxn(detalle.interesesPagados)} tone="danger" sub="El costo del crédito" />
            <Renglon label="En seguros y otros" value={mxn(detalle.extrasPagados)} />
          </Renglones>
        </Bloque>
      </section>

      {corte && (
        <section className="rounded-app border border-line bg-surface px-3 py-2.5">
          <div className="text-xs font-medium">Último cotejo con el banco</div>
          <div className="mt-1 text-micro leading-snug text-muted">
            {fechaMx(corte.as_of)} · saldo del banco{" "}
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

      <section>
        <h2 className="mb-2 text-sm font-semibold text-muted">Pagos registrados</h2>
        {detalle.pagos.length === 0 ? (
          <EstadoVacio>
            Todavía no registras pagos de este crédito.
          </EstadoVacio>
        ) : (
          <ListaVerMas
            etiqueta="pagos"
            items={detalle.pagos.map((p) => (
              <CreditoPagoItem
                key={p.id}
                accountId={cuenta.id}
                pago={p}
                saldo={cuenta.balance}
                origenes={origenes}
              />
            ))}
          />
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
  barra,
}: {
  label: string;
  valor: string;
  sub?: string;
  tono?: string;
  /** Avance de 0 a 1: barrita al lado de la cifra, sin crecer la tarjeta. */
  barra?: number;
}) {
  const pct = barra != null ? Math.min(1, Math.max(0, barra)) : null;
  return (
    <div className="rounded-app border border-line bg-surface px-3 py-2.5">
      <div className="text-micro text-muted">{label}</div>
      <div className="mt-0.5 flex items-center gap-2">
        <div className={`font-mono text-sm font-semibold ${tono}`}>{valor}</div>
        {pct !== null && (
          <div className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct * 100}%` }} />
          </div>
        )}
      </div>
      {sub && <div className="text-micro text-muted">{sub}</div>}
    </div>
  );
}
