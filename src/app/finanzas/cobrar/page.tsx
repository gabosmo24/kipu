import {
  getReceivables,
  getReceivablesLiquidados,
  getCobrosPorReceivable,
  getReceivablesArchivados,
  getFinancialAccounts,
  getDeudores,
} from "@/lib/finanzas/queries";
import { mxn, KIND_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";
import CobrarArchivados from "@/components/finanzas/cobrar-archivados";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import { HandCoins, Users, Briefcase, CheckCircle2 } from "lucide-react";
import { resumenReglas } from "@/lib/alertas-ui";

export const dynamic = "force-dynamic";

// Orden y presentación de las secciones de Por cobrar.
const SECCIONES = [
  {
    tipo: "mirror_debt" as const,
    titulo: "Espejo",
    icon: Users,
    nota: "Lo pagaste tú, pero es de alguien más.",
  },
  {
    tipo: "liquid" as const,
    titulo: "Préstamos",
    icon: HandCoins,
    nota: "Dinero que prestaste y te van a regresar.",
  },
  {
    tipo: "compensation" as const,
    titulo: "Proyectos y otros",
    icon: Briefcase,
    nota: "Facturas, proyectos y compensaciones pendientes.",
  },
];

/** Agrupa por deudor, del que más te debe al que menos. */
function porDeudor(items: Receivable[]) {
  const map = new Map<string, Receivable[]>();
  for (const r of items) {
    const k = r.debtor_name.trim();
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(r);
  }
  return [...map.entries()]
    .map(([deudor, lista]) => ({
      deudor,
      lista,
      total: lista.reduce((s, r) => s + r.amount, 0),
    }))
    .sort((a, b) => b.total - a.total);
}

export default async function CobrarPage() {
  const [receivables, accounts, deudores, liquidados, cobros, archivados, reglasAlerta] =
    await Promise.all([
      getReceivables(),
      getFinancialAccounts(),
      getDeudores(),
      getReceivablesLiquidados(),
      getCobrosPorReceivable(),
      getReceivablesArchivados(),
      getReglas(["cobro_proximo"]),
    ]);
  // Cualquier cuenta puede recibir el cobro: también te pueden pagar directo a
  // una tarjeta o a un crédito, y ahí baja la deuda.
  const sources = accounts.map((a) => ({
    id: a.id,
    name: `${a.name} · ${KIND_LABEL[a.kind] ?? a.kind}`,
  }));
  const total = receivables.reduce((s, r) => s + r.amount, 0);

  const secciones = SECCIONES.map((s) => {
    const items = receivables.filter((r) => r.receivable_type === s.tipo);
    return { ...s, grupos: porDeudor(items), total: items.reduce((a, r) => a + r.amount, 0) };
  }).filter((s) => s.grupos.length > 0);

  return (
    <div className="w-full">
      <PageHead
        icon={HandCoins}
        title="Por cobrar"
        sub={receivables.length > 0 ? `Total por cobrar: ${mxn(total)}` : "Lo que te deben."}
      >
        <BotonModal
          label="Alertas"
          title="Avisos de cobros"
          icon="recordatorio"
          variant="outline"
          activo={resumenReglas(reglasAlerta).activas > 0}
          activoTitulo={resumenReglas(reglasAlerta).titulo}
        >
          <ReglasForm
            clases={["cobro_proximo"]}
            reglas={reglasAlerta}
            nota="Aplica a todo lo que tengas por cobrar con fecha."
          />
        </BotonModal>
        <BotonModal label="Nuevo por cobrar" title="Nuevo por cobrar" icon="cobrar" tone="success">
          <CobrarForm deudores={deudores} />
        </BotonModal>
      </PageHead>

      {receivables.length === 0 && liquidados.length === 0 && archivados.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nadie te debe (o ya cobraste todo). Agrega uno con “Nuevo por cobrar”.
        </p>
      ) : (
        <div className="space-y-7">
          {secciones.map((s) => (
            <section key={s.tipo}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <s.icon size={15} className="text-accent" /> {s.titulo}
                </h2>
                <span className="font-mono text-xs font-medium text-success">{mxn(s.total)}</span>
                <span className="hidden text-[11px] text-muted sm:inline">{s.nota}</span>
              </div>
              <div className="space-y-4">
                {s.grupos.map((g) => (
                  <div key={g.deudor}>
                    <div className="mb-1.5 flex items-baseline gap-2 px-1">
                      <span className="text-xs font-medium text-muted">{g.deudor}</span>
                      <span className="h-px flex-1 bg-line" />
                      <span className="font-mono text-[11px] text-muted">{mxn(g.total)}</span>
                    </div>
                    <ul className="flex flex-col gap-2 stagger">
                      {g.lista.map((r) => (
                        <CobrarItem
                          key={r.id}
                          receivable={r}
                          sources={sources}
                          deudores={deudores}
                          cobros={cobros.get(r.id) ?? []}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {liquidados.length > 0 && (
            <section>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 size={15} className="text-success" /> Liquidados
                </h2>
                <span className="text-[11px] text-muted">
                  Ya te pagaron todo. Archívalos para guardarlos o elimínalos.
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {liquidados.map((r) => (
                  <CobrarItem
                    key={r.id}
                    receivable={r}
                    sources={sources}
                    deudores={deudores}
                    cobros={cobros.get(r.id) ?? []}
                    liquidado
                  />
                ))}
              </ul>
            </section>
          )}
          {archivados.length > 0 && <CobrarArchivados items={archivados} />}
        </div>
      )}
    </div>
  );
}
