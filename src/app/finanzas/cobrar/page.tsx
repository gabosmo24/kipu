import {
  getReceivables,
  getReceivablesLiquidados,
  getCobrosPorReceivable,
  getReceivablesArchivados,
  getFinancialAccounts,
  getDeudores,
  getOrdenDeudores,
  getEgresosSinCobro,
} from "@/lib/finanzas/queries";
import { mxn, KIND_LABEL, recibeCobro } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import CobrarForm from "@/components/finanzas/cobrar-form";
import CobrarItem from "@/components/finanzas/cobrar-item";
import CobrarGrupos from "@/components/finanzas/cobrar-grupos";
import CobrarArchivados from "@/components/finanzas/cobrar-archivados";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import ReglasForm from "@/components/alertas/reglas-form";
import { getReglas } from "@/lib/alertas";
import Link from "next/link";
import { HandCoins, Users, Briefcase, CheckCircle2, Layers } from "lucide-react";
import { resumenReglas } from "@/lib/alertas-ui";
import { EstadoVacio } from "@/components/ui/paneles";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";

export const dynamic = "force-dynamic";

// Orden y presentación de las secciones de Por cobrar.
const SECCIONES = [
  {
    tipo: "mirror_debt" as const,
    titulo: "Adeudos",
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
function porDeudor(
  items: Receivable[],
  ordenDeudores: Map<string, number>,
  seccion: string
) {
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
      const oa = ordenDeudores.get(`${seccion}|${a.deudor}`);
      const ob = ordenDeudores.get(`${seccion}|${b.deudor}`);
      if (oa != null && ob != null) return oa - ob;
      if (oa != null) return -1;
      if (ob != null) return 1;
      return b.total - a.total;
    });
}

export default async function CobrarPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  const sp = await searchParams;
  // Dos maneras de leer lo mismo: separado por tipo de deuda, o todo junto por
  // quién te debe. La segunda contesta "¿cuánto me debe fulano en total?", que
  // por tipo queda repartido en tres secciones.
  const porTipo = sp.vista !== "deudor";
  const [receivables, accounts, deudores, liquidados, cobros, archivados, reglasAlerta, ordenDeudores, egresosSueltos] =
    await Promise.all([
      getReceivables(),
      getFinancialAccounts(),
      getDeudores(),
      getReceivablesLiquidados(),
      getCobrosPorReceivable(),
      getReceivablesArchivados(),
      getReglas(["cobro_proximo"]),
      getOrdenDeudores(),
      // Para enlazar un por-cobrar con un gasto que ya estaba anotado.
      getEgresosSinCobro(),
    ]);
  // Dónde puede caer el dinero: débito, efectivo y tarjeta de crédito. Antes
  // se ofrecían TODAS —bienes, inversiones y créditos incluidos—, y cobrar a un
  // crédito se salta el registro de pago que lleva capital e intereses.
  const sources = accounts.filter((a) => recibeCobro(a.kind)).map((a) => ({
    id: a.id,
    name: `${a.name} · ${KIND_LABEL[a.kind] ?? a.kind}`,
  }));
  const total = receivables.reduce((s, r) => s + r.amount, 0);

  const secciones = porTipo
    ? SECCIONES.map((s) => {
        const items = receivables.filter((r) => r.receivable_type === s.tipo);
        return {
          ...s,
          grupos: porDeudor(items, ordenDeudores, s.tipo),
          total: items.reduce((a, r) => a + r.amount, 0),
        };
      }).filter((s) => s.grupos.length > 0)
    : [
        {
          tipo: "todos" as const,
          titulo: "Por deudor",
          icon: Users,
          nota: "Todo lo que te deben, junto por persona.",
          grupos: porDeudor(receivables, ordenDeudores, "todos"),
          total,
        },
      ].filter((s) => s.grupos.length > 0);

  return (
    <div className="w-full">
      <PageHead
        icon={HandCoins}
        title="Por cobrar"
        sub={receivables.length > 0 ? `Total por cobrar: ${mxn(total)}` : "Lo que te deben."}
      >
        {/* Dos vistas fijas que se excluyen: control segmentado, no chips de
            filtro. Los chips son para filtrar sobre un conjunto que crece con
            tus datos; esto son dos maneras de leer lo mismo. */}
        {receivables.length > 0 && (
          <Segmentado>
            <Link href="/finanzas/cobrar" className={clasesSegmento(porTipo)}>
              <Layers size={14} /> Por tipo
            </Link>
            <Link href="/finanzas/cobrar?vista=deudor" className={clasesSegmento(!porTipo)}>
              <Users size={14} /> Por deudor
            </Link>
          </Segmentado>
        )}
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
                seccion={s.tipo}
                grupos={s.grupos.map((g) => ({
                  deudor: g.deudor,
                  total: g.total,
                  items: g.lista.map((r) => ({
                    id: r.id,
                    nodo: (
                      <CobrarItem
                        receivable={r}
                        sources={sources}
                        accounts={accounts}
                        egresosSueltos={egresosSueltos}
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
                    accounts={accounts}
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
