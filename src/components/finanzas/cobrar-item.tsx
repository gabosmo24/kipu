"use client";

import { useActionState, useState, useTransition } from "react";
import { Archive, ArrowUpRight, Check, HandCoins, Link2, Pencil, Trash2 } from "lucide-react";
import type { CobroRegistrado, FinancialAccount, Receivable } from "@/lib/finanzas/types";
import { mxn, RECEIVABLE_TYPE_LABEL, todayMx } from "@/lib/finanzas/dominio";
import {
  archiveReceivableAction,
  collectAction,
  deleteReceivableAction,
  desenlazarEgresoAction,
  type ReceivableState,
} from "@/app/finanzas/cobrar/actions";
import { useConfirm } from "@/components/ui/confirm";
import SegmentedBar from "@/components/ui/segmented-bar";
import Modal from "@/components/ui/modal";
import CobrarForm from "./cobrar-form";
import MovimientoForm from "./movimiento-form";
import EnlazarCobro, { type EgresoSuelto } from "./enlazar-cobro";
import AbonosLista from "./abonos-lista";
import LineaEgreso from "./linea-egreso";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { fechaMx } from "@/lib/fechas";
import { clasesBoton } from "@/components/ui/boton";
import { useDesplegable, Flecha } from "@/components/ui/desplegable";
import { Chip } from "@/components/ui/chip";
import { Asa } from "@/components/ui/lista-ordenable";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: ReceivableState = { ok: false, errors: [] };
type Source = { id: string; name: string };

export default function CobrarItem({
  receivable,
  sources,
  deudores = [],
  cobros = [],
  liquidado = false,
  accounts = [],
  egresosSueltos = [],
}: {
  receivable: Receivable;
  sources: Source[];
  deudores?: string[];
  /** Cobros ya registrados contra este por-cobrar. */
  cobros?: CobroRegistrado[];
  /** Ya se cobró completo: en vez de cobrar, se archiva o se borra. */
  liquidado?: boolean;
  /** Para registrar el egreso que le falta, sin salir de aquí. */
  accounts?: FinancialAccount[];
  /** Egresos ya registrados que todavía no cuelgan de ningún por-cobrar. */
  egresosSueltos?: EgresoSuelto[];
}) {
  const d = useDesplegable();
  const [editar, setEditar] = useState(false);
  const [registrarEgreso, setRegistrarEgreso] = useState(false);
  const [enlazar, setEnlazar] = useState(false);
  const [cobrar, setCobrar] = useState(false);
  const [desenlazar, setDesenlazar] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, formAction, collecting] = useActionState(collectAction, initial);
  const confirmar = useConfirm();

  // Cobro a meses: la mensualidad es lo que resta entre los meses pendientes.
  const mesesPendientes = receivable.installments_total
    ? Math.max(1, receivable.installments_total - receivable.installments_paid)
    : 0;
  const mensualidad = mesesPendientes > 1 ? receivable.amount / mesesPendientes : null;
  const aMeses = (receivable.installments_total ?? 0) > 1;
  // Cuánto llevas cobrado y de cuánto. El total original no está guardado —el
  // monto del por-cobrar baja con cada abono— así que se reconstruye: lo que
  // falta más lo ya cobrado. Mejor que una columna extra que habría que
  // mantener sincronizada a mano.
  const cobrado = cobros.reduce((s2, c) => s2 + c.amount, 0);
  const totalOriginal = receivable.amount + cobrado;
  const pctCobrado =
    totalOriginal > 0 ? Math.round((cobrado / totalOriginal) * 100) : 0;
  const siguiente = (receivable.installments_paid ?? 0) + 1;

  // Cerrar el modal al cobrar con éxito. Va por `useAlGuardar`, como el resto
  // de la app: un `useEffect` propio se vuelve a disparar cada vez que el padre
  // re-renderiza y el aviso salía por duplicado.
  useAlGuardar(state, () => {
    setCobrar(false);
    avisar.exito("Cobro registrado");
  });

  // Cómo llamarle a esto cuando todavía no hay abonos. La etiqueta del catálogo
  // ya dice "Adeudo" / "Préstamo" / "Proyecto / otro"; en minúscula encaja en la
  // frase sin tener que mantener una segunda lista de nombres.
  const queEs = (RECEIVABLE_TYPE_LABEL[receivable.receivable_type] ?? "cobro").toLowerCase();

  return (
    <div className={`rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div
        {...d.propsFila}
        className={`flex items-center gap-3 ${d.propsFila.className}`}
      >
        <Asa size={13} className="-ml-1.5 h-6 w-6" />
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success/10 text-success">
          <HandCoins size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{receivable.debtor_name}</div>
          <div className="truncate text-xs text-muted">
            {receivable.concept} · {RECEIVABLE_TYPE_LABEL[receivable.receivable_type]}
            {receivable.installments_total
              ? ` · ${receivable.installments_paid}/${receivable.installments_total} meses`
              : ""}
            {receivable.status === "partial" ? " · parcial" : ""}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-sm font-semibold ${
              liquidado ? "text-muted line-through" : "text-success"
            }`}
          >
            {mxn(liquidado ? cobros.reduce((s, c) => s + c.amount, 0) : receivable.amount)}
          </div>
          {mensualidad && (
            <div className="text-micro text-muted">{mxn(mensualidad)}/mes</div>
          )}
        </div>
        <button
          {...d.propsBoton}
          className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
          aria-label={d.abierto ? "Ocultar los abonos" : "Ver los abonos"}
        >
          <Flecha abierto={d.abierto} size={13} />
        </button>
        {liquidado ? (
          <>
            <Chip tono="success" className="shrink-0">
              <Check size={11} className="mr-0.5 inline" /> Liquidado
            </Chip>
            <button
              type="button"
              onClick={() => startTransition(() => archiveReceivableAction(receivable.id))}
              className={`shrink-0 ${clasesBoton("contorno", "accent", "sm")}`}
            >
              <Archive size={12} className="mr-1 inline" /> Archivar
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setCobrar(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-app border border-accent px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft"
            >
              {aMeses ? "Cobrar parcialidad" : "Cobrar"}
            </button>
            <button
              type="button"
              onClick={() => setEditar(true)}
              className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
              aria-label="Editar por cobrar"
            >
              <Pencil size={15} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            confirmar({
              mensaje: liquidado
                ? `¿Eliminar el por-cobrar de "${receivable.debtor_name}"? Los cobros registrados se quedan en tus movimientos.`
                : `¿Borrar el por-cobrar de "${receivable.debtor_name}"?`,
              peligro: true,
              confirmLabel: liquidado ? "Eliminar" : "Borrar",
              onConfirm: () => startTransition(() => deleteReceivableAction(receivable.id)),
            });
          }}
          className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
          aria-label="Borrar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* De qué gasto salió esta deuda. Lo pagaste tú y te lo deben: son la
          misma cosa vista de dos lados, y sin esto había que acordarse de cuál
          egreso correspondía a cuál cobro.

          Se muestra el monto del egreso cuando ya NO coincide con lo que falta
          por cobrar —porque ya abonaron algo—; si son iguales, repetirlo solo
          añadiría ruido. */}
      {/* Sin egreso detrás: se puede registrar aquí mismo. Pasa con los
          por-cobrar capturados a mano —"me debe 500"— donde el gasto existió
          pero nunca se anotó, y así el dinero que salió no aparecía en ningún
          lado. */}
      {!receivable.origen && !liquidado && accounts.length > 0 && (
        <button
          type="button"
          onClick={() => setRegistrarEgreso(true)}
          className="mt-2 flex items-center gap-1.5 text-micro text-muted transition-colors hover:text-accent"
        >
          <ArrowUpRight size={11} className="shrink-0" />
          Registrar el egreso de este cobro
        </button>
      )}
      {/* Y si el gasto ya estaba anotado, se enlaza en vez de duplicarlo. */}
      {!receivable.origen && !liquidado && egresosSueltos.length > 0 && (
        <button
          type="button"
          onClick={() => setEnlazar(true)}
          className="mt-1 flex items-center gap-1.5 text-micro text-muted transition-colors hover:text-accent"
        >
          <Link2 size={11} className="shrink-0" />
          Enlazar con un egreso que ya registré
        </button>
      )}

      {receivable.origen && (
        <LineaEgreso
          origen={receivable.origen}
          // Lo que se debía originalmente, no lo que falta: si no, la deuda
          // parecería cubrir cada vez menos del gasto conforme te van pagando.
          totalDeuda={receivable.amount + cobrado}
          onDesenlazar={liquidado ? undefined : () => setDesenlazar(true)}
          onCambiar={
            liquidado || egresosSueltos.length === 0 ? undefined : () => setEnlazar(true)
          }
        />
      )}

      {/* Cuánto llevas cobrado. Va con la misma forma que la barra de
          Objetivos —"X de Y", porcentaje y barra— para que se lea igual en
          toda la app.

          Solo cuando NO es a meses: ahí abajo ya hay una barra por
          parcialidades, y dos barras seguidas compiten en vez de informar. En
          ese caso el dinero se dice con texto, junto al conteo de meses. */}
      {cobrado > 0 && !liquidado && !aMeses && (
        <div className="mt-2.5">
          <div className="mb-1 flex justify-between text-micro">
            <span className="text-muted">
              Cobrado {mxn(cobrado)} de {mxn(totalOriginal)}
            </span>
            <span className="font-medium text-success">{pctCobrado}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-success transition-[width]"
              style={{ width: `${pctCobrado}%` }}
            />
          </div>
        </div>
      )}

      {/* Historial: cuándo y a dónde entró cada abono.
          Va guardado detrás del clic en la fila y no siempre a la vista: en una
          deuda con seis parcialidades la lista pesaba más que la deuda misma, y
          lo que uno busca de un vistazo es cuánto falta. El resumen —la barra o
          el conteo de meses— se queda fuera; el detalle, adentro. */}
      {d.abierto && (
        <div {...d.propsPanel}>
          <AbonosLista cobros={cobros} cuentas={sources} queEs={queEs} />
        </div>
      )}

      {/* A meses: avance por parcialidad, como en MSI */}
      {aMeses && !liquidado && (
        <div className="mt-2.5">
          <div className="mb-1 flex items-baseline justify-between text-micro text-muted">
            <span>
              {receivable.installments_paid}/{receivable.installments_total} pagadas
              {mensualidad ? ` · ${mxn(mensualidad)} c/u` : ""}
              {cobrado > 0 ? ` · llevas ${mxn(cobrado)} de ${mxn(totalOriginal)}` : ""}
            </span>
            <span>
              {receivable.due_date
                ? `Parcialidad ${siguiente} el ${fechaMx(receivable.due_date)}`
                : `Sigue la parcialidad ${siguiente}`}
            </span>
          </div>
          <SegmentedBar
            total={receivable.installments_total!}
            paid={receivable.installments_paid}
          />
        </div>
      )}

      <Modal
        open={cobrar}
        onClose={() => setCobrar(false)}
        title={`Cobrar a ${receivable.debtor_name}`}
        icon="cobrar"
      >
        <form action={formAction}>
          <input type="hidden" name="receivable_id" value={receivable.id} />
          <p className="mb-3 text-micro leading-snug text-muted">
            {receivable.concept} · falta{" "}
            <span className="font-mono text-text">{mxn(receivable.amount)}</span>
            {mensualidad ? ` · parcialidad de ${mxn(mensualidad)}` : ""}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Campo label="Cuenta destino" className="col-span-2">
              <select
                name="account_id"
                required
                defaultValue={sources[0]?.id ?? ""}
                className={campoCls}
              >
                <option value="" disabled>
                  Cobrar a…
                </option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Cantidad">
              <CampoMonto
                name="amount"
                max={receivable.amount}
                defaultValue={(mensualidad ?? receivable.amount).toFixed(2)}
                className={campoCls}
              />
            </Campo>
            <Campo label="Fecha de cobro">
              <input name="date" type="date" defaultValue={todayMx()} className={campoCls} />
            </Campo>
          </div>
          <MensajeError errores={state.errors} />
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCobrar(false)}
              className="rounded-app px-3 py-1.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              Cancelar
            </button>
            <button type="submit" disabled={collecting} className={clasesBoton()}>
              {collecting ? "Cobrando…" : "Confirmar cobro"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={enlazar}
        onClose={() => setEnlazar(false)}
        title={receivable.origen ? "Cambiar el egreso" : "Enlazar con un egreso"}
        icon="cobrar"
      >
        <EnlazarCobro
          egresos={egresosSueltos}
          fijo={{ cobroId: receivable.id }}
          actual={receivable.origen?.nombre ?? null}
          onDone={() => setEnlazar(false)}
        />
      </Modal>

      {/* Desvincular: como en pronósticos, se explica qué se queda y qué no
          antes de soltar nada. Aquí no hay opción de "borrar también" —el
          gasto salió de verdad de tu cuenta y borrarlo descuadraría el saldo—,
          así que es una confirmación y no un menú de dos caminos. */}
      <Modal
        open={desenlazar && !!receivable.origen}
        onClose={() => setDesenlazar(false)}
        title="Desvincular del egreso"
      >
        <p className="text-sm leading-relaxed text-muted">
          Esta deuda dejará de colgar de{" "}
          <span className="text-text">“{receivable.origen?.nombre}”</span>. Los dos se
          quedan como están: el gasto sigue registrado y la deuda sigue viva, solo dejan
          de ir juntos.
        </p>
        <p className="mt-2 text-micro leading-snug text-muted">
          Después puedes enlazarla con otro egreso, o dejarla suelta si se la
          prestaste sin que haya un gasto detrás.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDesenlazar(false)}
            className="rounded-app px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await desenlazarEgresoAction(receivable.id);
                setDesenlazar(false);
                if (res.ok) avisar.exito("Desvinculado del egreso");
                else avisar.error(res.errors.join("; "));
              })
            }
            className={clasesBoton("contorno", "danger")}
          >
            Desvincular
          </button>
        </div>
      </Modal>

      <Modal
        open={registrarEgreso}
        onClose={() => setRegistrarEgreso(false)}
        title="Registrar el egreso"
        icon="out"
        tone="danger"
        wide
      >
        <MovimientoForm
          accounts={accounts}
          tipoFijo="outflow"
          ligarACobro={{
            id: receivable.id,
            concepto: receivable.concept,
            monto: receivable.amount,
          }}
          onDone={() => setRegistrarEgreso(false)}
        />
      </Modal>

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={`Editar ${receivable.debtor_name}`}
        icon="editar"
      >
        <CobrarForm
          receivable={receivable}
          deudores={deudores}
          onDone={() => setEditar(false)}
        />
      </Modal>
    </div>
  );
}
