import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { Landmark, HandCoins, TriangleAlert } from "lucide-react";
import {
  getFinancialAccounts,
  getMonedaBase,
  getFrentes,
  getResumenPagos,
  getArchivedAccounts,
} from "@/lib/finanzas/queries";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";
import PagoGeneralForm from "@/components/finanzas/pago-general-form";
import BotonModal from "@/components/ui/boton-modal";
import {
  money,
  mxn,
  todayMx,
  esCredito,
  esPrestamo,
  esLiquida,
  CREDIT_TYPE_LABEL,
  diffDiasIso,
} from "@/lib/finanzas/dominio";
import SegmentedBar from "@/components/ui/segmented-bar";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { EstadoVacio } from "@/components/ui/paneles";
import { fechaMx } from "@/lib/fechas";
import CuentasArchivadas from "@/components/finanzas/cuentas-archivadas";

export const dynamic = "force-dynamic";

/** Días sin cotejar con el banco a partir de los cuales conviene revisar. */
const DIAS_PARA_COTEJAR = 35;

export default async function CreditosPage() {
  const [accounts, base, frentes, resumenPagos, archivadas] = await Promise.all([
    getFinancialAccounts(),
    getMonedaBase(),
    getFrentes(),
    getResumenPagos(),
    getArchivedAccounts(),
  ]);
  // Solo lo que pertenece a esta pantalla: aquí no pintan tarjetas ni bienes.
  const archivados = archivadas.filter((a) => a.kind === "credito" || a.kind === "prestamo");
  // Destinos de pago de esta pantalla: solo créditos y préstamos.
  const destinosPago = resumenPagos.filter((r) => r.kind !== "credit_card");
  const origenesPago = accounts
    .filter((a) => esLiquida(a.kind))
    .sort((x, y) => y.balance - x.balance)
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));
  const creditos = accounts.filter((a) => esCredito(a.kind));
  const prestamos = accounts.filter((a) => esPrestamo(a.kind));
  const total = [...creditos, ...prestamos].reduce((s, a) => s + a.balance_base, 0);

  const vacio = creditos.length === 0 && prestamos.length === 0;

  return (
    <div className="w-full">
      <PageHead icon={Landmark} title="Créditos" sub="Lo que debes a instituciones y a personas.">
        {destinosPago.length > 0 && (
          <BotonModal label="Registrar pago" title="Registrar pago" icon="out" variant="outline" wide>
            <PagoGeneralForm destinos={destinosPago} origenes={origenesPago} />
          </BotonModal>
        )}
        <NuevaCuentaForm
            frentes={frentes}
            kindInicial="credito"
            label="Nuevo crédito o préstamo"
            kinds={["credito", "prestamo"]}
          />
      </PageHead>

      {vacio ? (
        <EstadoVacio>
          No tienes créditos ni préstamos. Agrega el primero con “Nuevo crédito o préstamo”.
        </EstadoVacio>
      ) : (
        <>
      <div className="mb-5 rounded-panel border border-line bg-surface p-4">
        <div className="text-xs text-muted">Deuda en créditos y préstamos</div>
        <div className="mt-1 font-mono text-lg font-semibold text-danger">{money(total, base)}</div>
      </div>

      {creditos.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-muted">Créditos</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {creditos.map((a) => (
              <CreditoCard key={a.id} a={a} base={base} />
            ))}
          </div>
        </section>
      )}

      {prestamos.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">Préstamos</h2>
          <p className="mb-2 text-micro text-muted">
            Dinero que te prestaron: lo que abonas baja directo del saldo.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {prestamos.map((a) => (
              <Link
                key={a.id}
                href={`/finanzas/cuenta/${a.id}?de=creditos`}
                className="rounded-panel border border-line bg-surface p-4 transition-colors hover:border-accent"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <HandCoins size={18} className="text-accent" />
                    <div>
                      <div className="font-medium">{a.name}</div>
                      <div className="text-xs text-muted">{a.institution ?? "Sin acreedor"}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold text-danger">
                      −{money(a.balance, a.currency)}
                    </div>
                    {a.next_due_date && (
                      <div className="text-micro text-muted">Próximo: {fechaMx(a.next_due_date)}</div>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Faltaba: un crédito archivado desaparecía de su propia pantalla.
          Cuentas y Tarjetas ya tenían su sección; esta no. */}
      {archivados.length > 0 && <CuentasArchivadas cuentas={archivados} />}
        </>
      )}
    </div>
  );
}

function CreditoCard({ a, base }: { a: FinancialAccount; base: string }) {
  const avance =
    a.installments_total && a.installments_paid != null
      ? a.installments_paid / a.installments_total
      : null;
  // La próxima mensualidad es un dato capturado, no un cálculo.
  const proxima = a.next_due_amount ?? a.installment_amount ?? 0;

  const diasSinCotejar = a.balance_as_of
    ? diffDiasIso(a.balance_as_of.slice(0, 10), todayMx())
    : null;

  return (
    <Link
      href={`/finanzas/cuenta/${a.id}?de=creditos`}
      className="rounded-panel border border-line bg-surface p-4 transition-colors hover:border-accent"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Landmark size={18} className="text-accent" />
          <div>
            <div className="font-medium">{a.name}</div>
            <div className="text-xs text-muted">
              {CREDIT_TYPE_LABEL[a.credit_type ?? ""] ?? "Sin tipo"}
              {a.institution ? ` · ${a.institution}` : ""}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-sm font-semibold text-danger">
            −{money(a.balance, a.currency)}
          </div>
          {a.currency !== base && (
            <div className="text-micro text-muted">≈ {money(a.balance_base, base)}</div>
          )}
        </div>
      </div>

      {avance !== null && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-micro text-muted">
            <span>
              Pagado {a.installments_paid}/{a.installments_total}
            </span>
            <span>{Math.round(avance * 100)}%</span>
          </div>
          <SegmentedBar total={a.installments_total ?? 0} paid={a.installments_paid ?? 0} />
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-micro text-muted">
        {proxima > 0 && (
          <span>
            Próxima mensualidad <span className="font-mono text-text">{mxn(proxima)}</span>
          </span>
        )}
        {a.next_due_date && <span>el {fechaMx(a.next_due_date)}</span>}
        {a.interest_rate_tia != null && <span>Tasa {a.interest_rate_tia}%</span>}
      </div>

      {diasSinCotejar != null && diasSinCotejar > DIAS_PARA_COTEJAR && (
        <div className="mt-2 flex items-start gap-1.5 text-micro leading-snug text-warning">
          <TriangleAlert size={12} className="mt-0.5 shrink-0" />
          <span>Llevas {diasSinCotejar} días sin cotejar con tu banco.</span>
        </div>
      )}
    </Link>
  );
}
