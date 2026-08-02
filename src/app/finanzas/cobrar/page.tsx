import {
  getReceivables,
  getReceivablesLiquidados,
  getCobrosPorReceivable,
  getReceivablesArchivados,
  getFinancialAccounts,
  getDeudores,
  getOrdenDeudores,
} from "@/lib/finanzas/queries";
import { mxn, KIND_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";
import CobrarGrupos from "@/components/finanzas/cobrar-grupos";
import CobrarArchivados from "@/components/finanzas/cobrar-archivados";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import { HandCoins, Users, Briefcase, CheckCircle2 } from "lucide-react";
import { resumenReglas } from "@/lib/alertas-ui";
import { EstadoVacio } from "@/components/ui/paneles";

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

/**
 * Agrupa por deudor. Manda el orden que puso el usuario arrastrando; a quien
 * nunca acomodó se le sigue ordenando del que más te debe al que menos, y va
 * después de los acomodados.
 */
function porDeudor(items: Receivable[], ordenDeudores: Map<string, number>) {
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
    .sort((a, b) => {
      const oa = ordenDeudores.get(a.deudor);
      const ob = ordenDeudores.get(b.deudor);
      if (oa != null && ob != null) return oa - ob;
      if (oa != null) return -1;
      if (ob != null) return 1;
      return b.total - a.total;
    });
}

export default async function CobrarPage() {
  const [receivables, accounts, deudores, liquidados, cobros, archivados, reglasAlerta, ordenDeudores] =
    await Promise.all([
      getReceivables(),
      getFinancialAccounts(),
      getDeudores(),
      getReceivablesLiquidados(),
      getCobrosPorReceivable(),
      getReceivablesArchivados(),
      getReglas(["cobro_proximo"]),
      getOrdenDeudores(),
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
    return { ...s, grupos: porDeudor(items, ordenDeudores), total: items.reduce((a, r) => a + r.amount, 0) };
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
        <EstadoVacio>
          Nadie te debe (o ya cobraste todo). Agrega uno con “Nuevo por cobrar”.
        </EstadoVacio>
      ) : (
        <div className="space-y-7">
          {secciones.map((s) => (
            <section key={s.tipo}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <s.icon size={15} className="text-accent" /> {s.titulo}
                </h2>
                <span className="font-mono text-xs font-medium text-success">{mxn(s.total)}</span>
                <span className="hidden text-micro text-muted sm:inline">{s.nota}</span>
              </div>
              <CobrarGrupos
                grupos={s.grupos.map((g) => ({
                  deudor: g.deudor,
                  total: g.total,
                  items: g.lista.map((r) => ({
                    id: r.id,
                    nodo: (
                      <CobrarItem
                        receivable={r}
                        sources={sources}
                        deudores={deudores}
                        cobros={cobros.get(r.id) ?? []}
                      />
                    ),
                  })),
                }))}
              />
            </section>
          ))}

          {liquidados.length > 0 && (
            <section>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 size={15} className="text-success" /> Liquidados
                </h2>
                <span className="text-micro text-muted">
                  Ya te pagaron todo. Archívalos para guardarlos o elimínalos.
                </span>
              </div>
              <div className="flex flex-col gap-2">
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
              </div>
            </section>
          )}
          {archivados.length > 0 && <CobrarArchivados items={archivados} />}
        </div>
      )}
    </div>
  );
}
