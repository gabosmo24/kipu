import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { Landmark, HandCoins, TriangleAlert } from "lucide-react";
import { getFinancialAccounts, getMonedaBase } from "@/lib/finanzas/queries";
import {
  money,
  mxn,
  todayMx,
  esCredito,
  esPrestamo,
  CREDIT_TYPE_LABEL,
  diffDiasIso,
} from "@/lib/finanzas/dominio";
import { desglosarPago, proyectar } from "@/lib/finanzas/amortizacion";
import SegmentedBar from "@/components/ui/segmented-bar";
import type { FinancialAccount } from "@/lib/finanzas/types";

export const dynamic = "force-dynamic";

/** Días sin cotejar con el banco a partir de los cuales conviene revisar. */
const DIAS_PARA_COTEJAR = 35;

export default async function CreditosPage() {
  const [accounts, base] = await Promise.all([getFinancialAccounts(), getMonedaBase()]);
  const creditos = accounts.filter((a) => esCredito(a.kind));
  const prestamos = accounts.filter((a) => esPrestamo(a.kind));
  const total = [...creditos, ...prestamos].reduce((s, a) => s + a.balance_base, 0);

  if (creditos.length === 0 && prestamos.length === 0) {
    return (
      <div className="w-full">
        <PageHead icon={Landmark} title="Créditos" sub="Créditos con tabla de pagos y préstamos." />
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          No tienes créditos ni préstamos. Agrega uno desde “Cuentas → Nueva cuenta”.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PageHead icon={Landmark} title="Créditos" sub="Créditos con tabla de pagos y préstamos." />

      <div className="mb-5 rounded-xl border border-line bg-surface p-4">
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
          <p className="mb-2 text-[11px] text-muted">
            Dinero que te prestaron: lo que abonas baja directo, sin tabla de amortización.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {prestamos.map((a) => (
              <Link
                key={a.id}
                href={`/finanzas/cuenta/${a.id}`}
                className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent"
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
                      <div className="text-[11px] text-muted">Próximo: {a.next_due_date}</div>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function CreditoCard({ a, base }: { a: FinancialAccount; base: string }) {
  const avance =
    a.installments_total && a.installments_paid != null
      ? a.installments_paid / a.installments_total
      : null;
  const seguros = a.payment_extras ?? 0;
  const mensualidad = a.installment_amount ?? 0;

  // Desglose del próximo pago: cuánto se va en interés y cuánto baja la deuda.
  const d =
    mensualidad > 0 && a.balance > 0
      ? desglosarPago({
          saldoCentavos: Math.round(a.balance * 100),
          montoCentavos: Math.round(mensualidad * 100),
          tasaAnual: a.interest_rate_tia,
          extrasCentavos: Math.round(seguros * 100),
        })
      : null;

  const proyeccion =
    mensualidad > 0 && a.balance > 0
      ? proyectar({
          saldo: a.balance,
          tasaAnual: a.interest_rate_tia,
          pago: mensualidad,
          extras: seguros,
          proximoPago: a.next_due_date,
          crecimientoAnual: a.payment_growth_pct ?? 0,
        })
      : null;

  const diasSinCotejar = a.balance_as_of
    ? diffDiasIso(a.balance_as_of.slice(0, 10), todayMx())
    : null;
  const faltanDatos = a.interest_rate_tia == null || !a.installments_total || mensualidad === 0;

  return (
    <Link
      href={`/finanzas/cuenta/${a.id}`}
      className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent"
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
            <div className="text-[11px] text-muted">≈ {money(a.balance_base, base)}</div>
          )}
        </div>
      </div>

      {avance !== null && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px] text-muted">
            <span>
              Pagado {a.installments_paid}/{a.installments_total}
            </span>
            <span>{Math.round(avance * 100)}%</span>
          </div>
          <SegmentedBar total={a.installments_total ?? 0} paid={a.installments_paid ?? 0} />
        </div>
      )}

      {d && (
        <div className="mt-3 rounded-app border border-line bg-surface-2 px-2.5 py-2 text-[11px] leading-snug text-muted">
          Del próximo pago de <span className="font-mono text-text">{mxn(mensualidad)}</span>:{" "}
          <span className="font-mono text-danger">{mxn(d.interes / 100)}</span> de interés y{" "}
          <span className="font-mono text-success">{mxn(d.capital / 100)}</span> a la deuda
          {seguros > 0 && (
            <>
              , más <span className="font-mono">{mxn(seguros)}</span> de seguros
            </>
          )}
          .
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {a.next_due_date && <span>Próximo: {a.next_due_date}</span>}
        {a.interest_rate_tia != null && (
          <span>
            Tasa {a.interest_rate_tia}%{a.rate_variable ? " variable" : ""}
          </span>
        )}
        {a.payment_growth_pct != null && a.payment_growth_pct > 0 && (
          <span>Pago +{a.payment_growth_pct}%/año</span>
        )}
        {proyeccion?.pagosRestantes != null && (
          <span>
            Faltan {proyeccion.pagosRestantes} pagos
            {proyeccion.fechaLiquidacion ? ` · liquida ${proyeccion.fechaLiquidacion}` : ""}
          </span>
        )}
      </div>

      {(faltanDatos || (diasSinCotejar != null && diasSinCotejar > DIAS_PARA_COTEJAR)) && (
        <div className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-warning">
          <TriangleAlert size={12} className="mt-0.5 shrink-0" />
          <span>
            {faltanDatos
              ? "Faltan datos del crédito (tasa, plazo o mensualidad) para calcular bien."
              : `Llevas ${diasSinCotejar} días sin cotejar con tu banco.`}
          </span>
        </div>
      )}
    </Link>
  );
}
