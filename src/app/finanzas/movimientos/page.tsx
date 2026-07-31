import {
  getDeudores,
  getFinancialAccounts,
  getForecasts,
  getMovements,
  getRecurringItems,
  getSubcategories,
  getUnlinkedMovements,
} from "@/lib/finanzas/queries";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import TraspasoForm from "@/components/finanzas/traspaso-form";
import RecurrenteForm from "@/components/finanzas/recurrente-form";
import RecurrenteItem from "@/components/finanzas/recurrente-item";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";
import { mxn } from "@/lib/finanzas/dominio";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<{ proyecto?: string }>;
}) {
  const sp = await searchParams;
  const proyectoId = sp.proyecto?.trim() || undefined;

  // Solo egresos: los ingresos viven en su propia sección.
  const [accounts, movimientos, subcats, deudores, recurrentes, forecasts, candidatos] =
    await Promise.all([
      getFinancialAccounts(),
      getMovements({ type: "outflow", proyectoId }),
      getSubcategories(),
      getDeudores(),
      getRecurringItems(),
      getForecasts(),
      getUnlinkedMovements("outflow"),
    ]);
  // Esta pantalla es solo del lado negativo.
  const recurrentesOut = recurrentes.filter((r) => r.flow === "outflow");
  const pronosticosOut = forecasts.filter((f) => f.event_type === "outflow");
  // Los traspasos son dinero que se mueve entre cuentas propias: van aparte y
  // no suman al total de egresos.
  const egresos = movimientos.filter((m) => m.category !== "traspaso");
  const traspasos = movimientos.filter((m) => m.category === "traspaso");
  const totalEgresos = egresos.reduce((s, m) => s + (m.amount ?? 0), 0);
  const totalRecurrente = recurrentesOut.reduce((s, r) => s + r.amount, 0);
  const totalPronostico = pronosticosOut.reduce((s, f) => s + f.forecast_amount, 0);
  const totalPronosticoReal = pronosticosOut.reduce((s, f) => s + (f.actual_amount ?? 0), 0);
  // El nombre sale de los propios movimientos: no hace falta otra consulta.
  const proyectoFiltrado = proyectoId
    ? (movimientos.find((m) => m.proyecto_nombre)?.proyecto_nombre ?? "este proyecto")
    : null;

  return (
    <div className="w-full">
      <PageHead
        icon={ArrowUpRight}
        title="Egresos"
        sub={
          proyectoFiltrado
            ? `Del proyecto ${proyectoFiltrado}. ${egresos.length} movimiento(s).`
            : "Gastos registrados."
        }
      >
        <BotonModal
          label="Nuevo egreso"
          title="Nuevo egreso"
          icon="out"
          tone="danger"
          variant="outline"
          wide
        >
          <MovimientoForm accounts={accounts} subcats={subcats} deudores={deudores} tipoFijo="outflow" />
        </BotonModal>
        {proyectoFiltrado && (
          <Link
            href="/finanzas/movimientos"
            className="inline-flex items-center gap-1.5 rounded-app border border-line px-3 py-2 text-sm text-muted transition-colors hover:border-accent hover:text-accent"
          >
            <X size={14} /> Quitar filtro
          </Link>
        )}
        <BotonModal label="Traspaso" title="Traspaso entre cuentas" icon="cuenta" variant="outline">
          <TraspasoForm accounts={accounts}/>
        </BotonModal>
      </PageHead>

      <section className="mb-8">
        <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
          Egresos registrados
          {totalEgresos > 0 && (
            <span className="font-mono text-xs font-medium text-danger">
              −{mxn(totalEgresos)}
            </span>
          )}
        </h2>
        {egresos.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
            Sin egresos todavía. Registra el primero con “Nuevo egreso”.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 stagger">
            {egresos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} />
            ))}
          </ul>
        )}
      </section>

      {traspasos.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
            Traspasos
            <span className="text-[11px] font-normal text-muted">
              Dinero movido entre tus cuentas: no cuenta como gasto.
            </span>
          </h2>
          <ul className="flex flex-col gap-2">
            {traspasos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} />
            ))}
          </ul>
        </section>
      )}

      <section className="mb-8">
        <div className="mb-2 flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">Gastos recurrentes</h2>
          {totalRecurrente > 0 && (
            <span className="font-mono text-xs font-medium text-danger">
              −{mxn(totalRecurrente)} al mes
            </span>
          )}
          <span className="ml-auto">
            <BotonModal
              label="Nuevo recurrente"
              title="Nuevo gasto recurrente"
              icon="recurrente"
              variant="outline"
              wide
            >
              <RecurrenteForm flowFijo="outflow" accounts={accounts} />
            </BotonModal>
          </span>
        </div>
        {recurrentesOut.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
            Sin gastos recurrentes. Agrega renta, internet, suscripciones… y el flujo los
            proyecta cada mes.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recurrentesOut.map((r) => (
              <RecurrenteItem key={r.id} item={r} accounts={accounts} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-sm font-semibold">Pronóstico</h2>
          {totalPronostico > 0 && (
            <span className="font-mono text-xs font-medium text-muted">
              Pronóstico: −{mxn(totalPronostico)}
              {totalPronosticoReal > 0 && (
                <>
                  {" · "}
                  <span className="text-danger">Real: −{mxn(totalPronosticoReal)}</span>
                </>
              )}
            </span>
          )}
          <span className="text-[11px] text-muted">
            El pronóstico es informativo: no suma a tus egresos hasta que lo marques como
            pagado.
          </span>
          <span className="ml-auto">
            <BotonModal
              label="Nuevo pronóstico"
              title="Nuevo egreso pronosticado"
              icon="pronostico"
              variant="outline"
            >
              <PronosticoForm tipoFijo="outflow" />
            </BotonModal>
          </span>
        </div>
        {pronosticosOut.length === 0 ? (
          <p className="rounded-app border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
            Sin egresos pronosticados. Estima lo que viene y el flujo lo usa hasta que
            registres el real.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pronosticosOut.map((f) => (
              <PronosticoItem key={f.id} forecast={f} candidates={candidatos} accounts={accounts} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
