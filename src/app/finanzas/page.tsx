import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { CalendarClock, Wallet, Globe } from "lucide-react";
import {
  getFinancialAccounts,
  accountsOverview,
  getFinancialKpis,
  getMonedaBase,
  getPaymentsAgenda,
  getArchivedAccounts,
  getFrentes,
  getBudgetComparison,
} from "@/lib/finanzas/queries";
import {
  money,
  KIND_LABEL_PLURAL,
  esActivo,
  esDeuda,
  esCredito,
  esPrestamo,
  esBien,
  todayMx,
  finDeMes,
  nombreMes,
  diaYMes,
} from "@/lib/finanzas/dominio";
import type { FinancialAccount } from "@/lib/finanzas/types";
import CuentaCard from "@/components/finanzas/cuenta-card";
import NuevaCuentaForm from "@/components/finanzas/nueva-cuenta-form";
import CuentasArchivadas from "@/components/finanzas/cuentas-archivadas";
import GrupoColapsable from "@/components/finanzas/grupo-colapsable";
import { EstadoVacio } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

// Orden de despliegue de los grupos de cuentas.
const KIND_ORDER: FinancialAccount["kind"][] = [
  "debit",
  "cash",
  "investment",
  "credit_card",
  "credito",
  "prestamo",
  "bien",
];

/** Un bloque con su pregunta arriba: "Este mes", "Balance". */
function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-panel border border-line bg-surface p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{titulo}</h2>
      {children}
    </div>
  );
}

/** La cifra que contesta el bloque. Es la única grande: si hubiera dos, no
 *  habría ninguna. */
function Cifra({
  label,
  value,
  tone = "text",
  sub,
}: {
  label: string;
  value: string;
  tone?: "text" | "success" | "danger";
  sub?: string;
}) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  return (
    <div className="mt-2">
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-mono text-2xl font-semibold ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-micro text-muted">{sub}</div>}
    </div>
  );
}

function Renglones({ children }: { children: React.ReactNode }) {
  return <div className="mt-3 divide-y divide-line border-t border-line">{children}</div>;
}

/** Dato de apoyo: mismo bloque, jerarquía menor. Nombre a la izquierda, cifra a
 *  la derecha, como se lee un estado de cuenta. */
function Renglon({
  label,
  value,
  tone = "text",
  sub,
  barra,
}: {
  label: string;
  value: string;
  tone?: "text" | "success" | "danger";
  sub?: string;
  barra?: number;
}) {
  const toneCls =
    tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text";
  const pct = barra != null ? Math.min(1, Math.max(0, barra)) : null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {sub && <div className="text-micro leading-snug text-muted">{sub}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {pct !== null && (
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
            <div
              className={`h-full rounded-full ${
                pct > 0.8 ? "bg-danger" : pct > 0.5 ? "bg-warning" : "bg-accent"
              }`}
              style={{ width: `${pct * 100}%` }}
            />
          </div>
        )}
        <span className={`font-mono text-sm font-semibold ${toneCls}`}>{value}</span>
      </div>
    </div>
  );
}

/** Los que se pintan como plástico caben de a tres; el resto, de a dos. */
const esPlasticoKind = (k: string) => k === "debit" || k === "credit_card";

export default async function FinanzasPage() {
  const [accounts, kpis, base, agenda, archivadas, frentes, cmp] = await Promise.all([
    getFinancialAccounts(),
    getFinancialKpis(),
    getMonedaBase(),
    getPaymentsAgenda(30),
    getArchivedAccounts(),
    getFrentes(),
    getBudgetComparison(todayMx().slice(0, 7)),
  ]);
  // "Por pagar" va por mes calendario: si fuera una ventana de 30 días nunca
  // llegaría a cero, porque siempre entran compromisos nuevos por delante.
  const hoy = todayMx();
  const cierreMes = finDeMes(hoy);
  const delMes = agenda.items.filter((i) => i.date <= cierreMes);
  const porPagarMes = delMes.reduce((t, i) => t + i.amount, 0);
  const vencidos = delMes.filter((i) => i.date < hoy).length;
  const proximos = agenda.items.slice(0, 4);
  const ov = accountsOverview(accounts);
  const porCobrar = kpis.por_cobrar_liquido + kpis.por_cobrar_espejo;
  const fmt = (v: number) => money(v, base);

  // Las cuentas en otra divisa van en su propia sección, para no mezclarlas
  // con las de la moneda base.
  const enBase = accounts.filter((a) => a.currency === base);
  const extranjeras = accounts.filter((a) => a.currency !== base);

  // De qué está hecho el total de activos, para decirlo debajo de la cifra.
  const hayBienes = accounts.some((a) => esBien(a.kind));
  const hayInversion = accounts.some((a) => a.kind === "investment");
  const componentesActivos = [
    "Cuentas",
    hayInversion ? "Inversiones" : null,
    hayBienes ? "Bienes" : null,
    porCobrar > 0 ? "Por cobrar" : null,
  ].filter(Boolean) as string[];

  // Y de qué está hecha la deuda.
  const componentesPasivos = [
    accounts.some((a) => a.kind === "credit_card") ? "Tarjetas" : null,
    accounts.some((a) => esCredito(a.kind)) ? "Créditos" : null,
    accounts.some((a) => esPrestamo(a.kind)) ? "Préstamos" : null,
  ].filter(Boolean) as string[];

  const creditosOpc = accounts
    .filter((a) => esCredito(a.kind))
    .map((a) => ({ id: a.id, name: a.name }));

  const grouped = KIND_ORDER.map((kind) => ({
    kind,
    items: enBase.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  const groupedFx = KIND_ORDER.map((kind) => ({
    kind,
    items: extranjeras.filter((a) => a.kind === kind),
  })).filter((g) => g.items.length > 0);

  // Flujo por divisa: solo el dinero que traes en cuentas e inversiones. Los
  // bienes no son liquidez y las deudas no viven aquí.
  const porDivisa = new Map<string, { nativo: number; base: number }>();
  for (const a of accounts) {
    if (!esActivo(a.kind)) continue;
    const e = porDivisa.get(a.currency) ?? { nativo: 0, base: 0 };
    e.nativo += a.balance;
    e.base += a.balance_base;
    porDivisa.set(a.currency, e);
  }
  const divisas = [...porDivisa.entries()];
  const multiDivisa = divisas.length > 1;

  return (
    <div>
      <PageHead icon={Wallet} title="Cuentas" sub={ov.cuentas_count === 0 ? "Aún no tienes cuentas." : `${ov.cuentas_count} cuenta${ov.cuentas_count === 1 ? "" : "s"}.`}>
        <NuevaCuentaForm
          frentes={frentes}
          creditos={creditosOpc}
        />
      </PageHead>

      {ov.cuentas_count > 0 && (
        /* Dos preguntas distintas, dos bloques. Antes eran ocho tarjetas con el
           mismo peso visual: "Patrimonio neto" al lado de "Activos" y "Pasivos",
           que son sus dos sumandos, y el flujo del mes revuelto con el balance.
           Cuando todo grita igual, no hay por dónde empezar a leer. */
        <section className="mb-6 grid grid-cols-1 gap-3 stagger lg:grid-cols-2">
          <Bloque titulo="Este mes">
            <Cifra
              label="Disponible"
              value={fmt(agenda.saldo_hoy)}
              tone="success"
              sub="Débito y efectivo en MXN"
            />
            <Renglones>
              <Renglon
                label={`Por pagar en ${nombreMes(hoy)}`}
                value={fmt(porPagarMes)}
                tone="danger"
                sub={
                  delMes.length === 0
                    ? "Nada más este mes"
                    : `${delMes.length} compromiso${delMes.length === 1 ? "" : "s"} hasta el ${diaYMes(cierreMes)}` +
                      (vencidos > 0 ? ` · ${vencidos} vencido${vencidos === 1 ? "" : "s"}` : "")
                }
              />
              <Renglon
                label="Por cobrar"
                value={fmt(porCobrar)}
                tone={porCobrar > 0 ? "success" : "text"}
                sub="Lo que te deben"
              />
              <Renglon
                label="Capacidad de ahorro"
                value={fmt(cmp.income.cap_ahorro)}
                tone={cmp.income.cap_ahorro >= 0 ? "success" : "danger"}
                sub="Ingreso menos egresos del mes"
              />
            </Renglones>
          </Bloque>

          <Bloque titulo="Balance">
            <Cifra
              label={`Patrimonio neto (${base})`}
              value={fmt(kpis.neto_economico)}
              tone={kpis.neto_economico >= 0 ? "success" : "danger"}
              sub="Lo que tienes menos lo que debes"
            />
            <Renglones>
              {/* Activos y Pasivos son el desglose del patrimonio, no sus
                  iguales: por eso van como renglón y no como tarjeta aparte. */}
              <Renglon
                label="Activos"
                value={fmt(kpis.activos_economicos)}
                tone="success"
                sub={componentesActivos.join(" + ")}
              />
              <Renglon
                label="Pasivos"
                value={fmt(kpis.pasivos_economicos)}
                tone="danger"
                sub={
                  kpis.deuda_espejo > 0
                    ? `Sin contar ${fmt(kpis.deuda_espejo)} que paga alguien más`
                    : componentesPasivos.join(" + ") || "Tarjetas y créditos"
                }
              />
              <Renglon
                label="Uso de crédito"
                value={`${Math.round(kpis.ldc_pct_uso)}%`}
                barra={kpis.ldc_pct_uso / 100}
                sub={`${fmt(kpis.ldc_usada)} de ${fmt(kpis.ldc_total)}`}
              />
            </Renglones>
          </Bloque>
        </section>
      )}

      {multiDivisa && (
        <section className="mb-8">
          <h2 className="mb-2 text-sm font-semibold text-muted">Flujo por divisa</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {divisas.map(([cur, v]) => (
              <div key={cur} className="rounded-panel border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">{cur}</span>
                  {cur !== base && (
                    <span className="text-micro text-muted">
                      ≈ {fmt(v.base)} {base}
                    </span>
                  )}
                </div>
                <div className={`mt-1 font-mono text-lg font-semibold ${v.nativo >= 0 ? "text-text" : "text-danger"}`}>
                  {money(v.nativo, cur)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {proximos.length > 0 && (
        <section className="mb-8 rounded-panel border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock size={16} className="text-accent" /> Próximos pagos (30 días)
            </h2>
            <Link href="/finanzas/pagos" className="text-xs text-accent">
              Ver agenda →
            </Link>
          </div>
          <ul className="flex flex-col gap-1.5">
            {proximos.map((it) => {
              const vencido = it.date < agenda.today;
              return (
                <li key={it.id} className="flex items-center gap-2 text-sm">
                  <span className={`w-16 shrink-0 text-xs ${vencido ? "text-danger" : "text-muted"}`}>
                    {it.date === agenda.today ? "Hoy" : it.date.slice(5)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  <span className="shrink-0 font-mono text-xs font-medium">{money(it.amount, base)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {accounts.length === 0 ? (
        <EstadoVacio>
          Agrega tu primera cuenta para empezar a llevar el control.
        </EstadoVacio>
      ) : (
        <div className="space-y-6">
          {grouped.map((g) => (
            <GrupoColapsable
              key={g.kind}
              id={g.kind}
              titulo={KIND_LABEL_PLURAL[g.kind] ?? g.kind}
              cantidad={g.items.length}
              total={fmt(g.items.reduce((s, a) => s + a.balance_base, 0))}
              tono={esDeuda(g.kind) ? "negativo" : "positivo"}
            >
              <div
                className={
                  esPlasticoKind(g.kind)
                    ? "rejilla-tarjetas stagger"
                    : "grid grid-cols-1 gap-3 stagger sm:grid-cols-2"
                }
              >
                {g.items.map((a) => (
                  <CuentaCard key={a.id} account={a} base={base} frentes={frentes} creditos={creditosOpc} />
                ))}
              </div>
            </GrupoColapsable>
          ))}

          {/* Cuentas en otra divisa, aparte para no mezclarlas con las de {base} */}
          {groupedFx.length > 0 && (
            <div className="space-y-4 rounded-panel border border-line bg-surface-2/40 p-4">
              <div className="flex items-center gap-2">
                <Globe size={16} className="text-accent" />
                <h2 className="text-sm font-semibold">Divisas extranjeras</h2>
                <span className="text-xs text-muted">
                  {[...new Set(extranjeras.map((a) => a.currency))].join(" · ")}
                </span>
              </div>
              {groupedFx.map((g) => (
                <GrupoColapsable
                  key={g.kind}
                  id={`fx-${g.kind}`}
                  titulo={KIND_LABEL_PLURAL[g.kind] ?? g.kind}
                  cantidad={g.items.length}
                  total={fmt(g.items.reduce((s, a) => s + a.balance_base, 0))}
                  tono={esDeuda(g.kind) ? "negativo" : "positivo"}
                  sangria={false}
                >
                  <div
                    className={
                      esPlasticoKind(g.kind)
                        ? "rejilla-tarjetas"
                        : "grid grid-cols-1 gap-3 sm:grid-cols-2"
                    }
                  >
                    {g.items.map((a) => (
                      <CuentaCard key={a.id} account={a} base={base} frentes={frentes} creditos={creditosOpc} />
                    ))}
                  </div>
                </GrupoColapsable>
              ))}
            </div>
          )}
        </div>
      )}

      {archivadas.length > 0 && (
        <div className="mt-6">
          <CuentasArchivadas cuentas={archivadas} />
        </div>
      )}
    </div>
  );
}
