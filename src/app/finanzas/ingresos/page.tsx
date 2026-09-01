import {
  getArchivedIncomeStreams,
  getFinancialAccounts,
  getForecasts,
  getIncomeStreams,
  getMovements,
  getReceivables,
  getRecurringItems,
  getSubcategories,
  getUnlinkedMovements,
  getResumenPagos,
  getCobrosAbiertos,
} from "@/lib/finanzas/queries";
import { mxn, esLiquida } from "@/lib/finanzas/dominio";
import EnlacePago from "@/components/finanzas/enlace-pago";
import IngresoItem from "@/components/finanzas/ingreso-item";
import IngresosArchivados from "@/components/finanzas/ingresos-archivados";
import MovimientoForm from "@/components/finanzas/movimiento-form";
import MovimientoItem from "@/components/finanzas/movimiento-item";
import RecurrenteForm from "@/components/finanzas/recurrente-form";
import TraspasoForm from "@/components/finanzas/traspaso-form";
import RecurrenteItem from "@/components/finanzas/recurrente-item";
import PronosticoForm from "@/components/finanzas/pronostico-form";
import PronosticoItem from "@/components/finanzas/pronostico-item";
import BotonModal from "@/components/ui/boton-modal";
import PageHead from "@/components/ui/page-head";
import { ArrowDownLeft } from "lucide-react";
import { EstadoVacio } from "@/components/ui/paneles";

export const dynamic = "force-dynamic";

export default async function IngresosPage() {
  const [
    incomes,
    recibidos,
    accounts,
    receivables,
    subcats,
    archivadas,
    recurrentes,
    forecasts,
    candidatos,
    resumenPagos,
    cobrosAbiertos,
  ] = await Promise.all([
    getIncomeStreams(),
    // Ingresos ya registrados: incluye los cobros hechos desde "Por cobrar".
    getMovements({ type: "inflow", fromDays: 120, toDays: 0 }),
    getFinancialAccounts(),
    getReceivables(),
    getSubcategories(),
    getArchivedIncomeStreams(),
    getRecurringItems(),
    getForecasts(),
    getUnlinkedMovements("inflow"),
    getResumenPagos(),
    // Para colgarle a una deuda un ingreso que ya estaba registrado.
    getCobrosAbiertos(),
  ]);
  // Origen posible de un pago: de aquí sí se puede disponer del dinero.
  const origenesPago = accounts
    .filter((a) => esLiquida(a.kind))
    .sort((x, y) => y.balance - x.balance)
    .map((a) => ({ id: a.id, name: a.name, balance: a.balance }));
  // Esta pantalla es solo del lado positivo.
  const recurrentesIn = recurrentes.filter((r) => r.flow === "inflow");
  const pronosticosIn = forecasts.filter((f) => f.event_type === "inflow");
  const totalRecurrente = recurrentesIn.reduce((s, r) => s + r.amount, 0);
  const totalPronostico = pronosticosIn.reduce((s, f) => s + f.forecast_amount, 0);
  const totalPronosticoReal = pronosticosIn.reduce((s, f) => s + (f.actual_amount ?? 0), 0);
  const totalMensual = incomes.reduce((s, i) => s + (i.amount_monthly ?? 0), 0);
  // Los traspasos entre cuentas propias van aparte: no son ingreso.
  const ingresos = recibidos.filter((m) => m.category !== "traspaso");
  const traspasos = recibidos.filter((m) => m.category === "traspaso");
  const totalRecibido = ingresos.reduce((s, m) => s + (m.amount ?? 0), 0);

  return (
    <div className="w-full">
      <PageHead
        icon={ArrowDownLeft}
        title="Ingresos"
        sub={
          incomes.length > 0
            ? `Ingreso mensual estimado: ${mxn(totalMensual)}`
            : "Lo que entra: cobros y fuentes."
        }
      >
        <BotonModal
          label="Registrar ingreso"
          title="Registrar ingreso"
          icon="in"
          tone="success"
          variant="outline"
          wide
        >
          <MovimientoForm
            accounts={accounts}
            subcats={subcats}
            receivables={receivables}
            tipoFijo="inflow"
          />
          {/* Hermano del formulario, no hijo: un <form> dentro de otro es HTML
              inválido y rompe la hidratación. */}
          <EnlacePago destinos={resumenPagos} origenes={origenesPago} />
        </BotonModal>
        <BotonModal label="Traspaso" title="Traspaso entre cuentas" icon="cuenta" variant="outline">
          <TraspasoForm accounts={accounts} />
        </BotonModal>
      </PageHead>

      <section className="mb-8">
        <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
          Ingresos recibidos
          {totalRecibido > 0 && (
            <span className="font-mono text-xs font-medium text-success">
              +{mxn(totalRecibido)}
            </span>
          )}
        </h2>
        {ingresos.length === 0 ? (
          <EstadoVacio>
            Aún no hay ingresos registrados. Usa “Registrar ingreso”; si es el pago de algo
            que te deben, márcalo como cobro y se descuenta de Por cobrar.
          </EstadoVacio>
        ) : (
          <ul className="flex flex-col gap-2 stagger">
            {ingresos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} subcats={subcats} cobrosAbiertos={cobrosAbiertos} />
            ))}
          </ul>
        )}
      </section>

      {traspasos.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
            Traspasos
            <span className="text-micro font-normal text-muted">
              Dinero movido entre tus cuentas: no cuenta como ingreso.
            </span>
          </h2>
          <ul className="flex flex-col gap-2">
            {traspasos.map((m) => (
              <MovimientoItem key={m.id} mov={m} accounts={accounts} subcats={subcats} cobrosAbiertos={cobrosAbiertos} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-2 flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">Fuentes de ingreso</h2>
          {totalRecurrente > 0 && (
            <span className="font-mono text-xs font-medium text-success">
              +{mxn(totalRecurrente)} recurrente
            </span>
          )}
          <span className="ml-auto">
            <BotonModal
              label="Nuevo recurrente"
              title="Nuevo ingreso recurrente"
              icon="recurrente"
              variant="outline"
              wide
            >
              <RecurrenteForm flowFijo="inflow" accounts={accounts} />
            </BotonModal>
          </span>
        </div>
        {/* El vacío solo cuando no hay ni fuentes ni recurrentes positivos. */}
        {incomes.length === 0 && recurrentesIn.length === 0 ? (
          <EstadoVacio>
            Sin ingresos recurrentes. Agrega el primero con “Nuevo recurrente”.
          </EstadoVacio>
        ) : (
          <ul className="flex flex-col gap-2">
            {incomes.map((i) => (
              <IngresoItem key={i.id} income={i} />
            ))}
            {recurrentesIn.map((r) => (
              <RecurrenteItem key={r.id} item={r} accounts={accounts} />
            ))}
          </ul>
        )}
        {archivadas.length > 0 && (
          <div className="mt-4">
            <IngresosArchivados ingresos={archivadas} />
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-sm font-semibold">Pronóstico</h2>
          {totalPronostico > 0 && (
            <span className="font-mono text-xs font-medium text-muted">
              Pronóstico: +{mxn(totalPronostico)}
              {totalPronosticoReal > 0 && (
                <>
                  {" · "}
                  <span className="text-success">Real: +{mxn(totalPronosticoReal)}</span>
                </>
              )}
            </span>
          )}
          <span className="text-micro text-muted">
            El pronóstico es informativo: no suma a tus ingresos hasta que lo marques como
            recibido.
          </span>
          <span className="ml-auto">
            <BotonModal
              label="Nuevo pronóstico"
              title="Nuevo ingreso pronosticado"
              icon="pronostico"
              variant="outline"
            >
              <PronosticoForm tipoFijo="inflow" />
            </BotonModal>
          </span>
        </div>
        {pronosticosIn.length === 0 ? (
          <EstadoVacio>
            Sin ingresos pronosticados. Estima lo que esperas recibir y el flujo lo usa
            hasta que registres el real.
          </EstadoVacio>
        ) : (
          <ul className="flex flex-col gap-2">
            {pronosticosIn.map((f) => (
              <PronosticoItem key={f.id} forecast={f} candidates={candidatos} accounts={accounts} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
