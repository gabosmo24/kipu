"use client";

import { useActionState, useState } from "react";
import { CalendarClock, Info, Scissors } from "lucide-react";
import { payAction, type PayState } from "@/app/finanzas/pagos/actions";
import { mxn, todayMx, diaYMes } from "@/lib/finanzas/dominio";
import type { ResumenPago } from "@/lib/finanzas/queries";
import CampoMonto from "@/components/ui/campo-monto";
import { useModalClose } from "@/components/ui/modal";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { clasesChip } from "@/components/ui/chip";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: PayState = { ok: false, errors: [] };
type Origen = { id: string; name: string; balance: number };

/**
 * Pago de una tarjeta, crédito o préstamo desde cualquier pantalla. Antes había
 * que entrar a la ficha de cada cuenta para poder pagarla.
 */
export default function PagoGeneralForm({
  destinos,
  origenes,
  destinoInicial,
}: {
  destinos: ResumenPago[];
  origenes: Origen[];
  destinoInicial?: string;
}) {
  const [state, formAction, pending] = useActionState(payAction, initial);
  const [destinoId, setDestinoId] = useState(destinoInicial ?? destinos[0]?.id ?? "");
  const [monto, setMonto] = useState("");
  const cerrarModal = useModalClose();

  // Cerrar al terminar la Server Action: reacción a algo asíncrono, no a un
  // render. Va keyeado por identidad de `state` para no cerrarse solo si se
  // vuelve a abrir.
  useAlGuardar(state, () => {
    cerrarModal();
    avisar.exito("Pago registrado");
  });

  const destino = destinos.find((d) => d.id === destinoId);
  const esTarjeta = destino?.kind === "credit_card";

  // Atajos: llenan el monto sin obligar a nada.
  const sugerencias = destino
    ? ([
        esTarjeta && destino.pago_sin_intereses
          ? { label: "Para no generar intereses", valor: destino.pago_sin_intereses }
          : null,
        !esTarjeta && destino.mensualidad
          ? { label: "Mensualidad", valor: destino.mensualidad }
          : null,
        destino.saldo > 0 ? { label: "Todo el saldo", valor: destino.saldo } : null,
      ].filter(Boolean) as Array<{ label: string; valor: number }>)
    : [];

  if (destinos.length === 0) {
    return (
      <p className="text-sm text-muted">
        No tienes tarjetas ni créditos registrados todavía.
      </p>
    );
  }

  return (
    <form action={formAction}>
      <div className="space-y-3">
        <Campo label="¿Qué vas a pagar?">
          {/* `defaultValue` + `key`, no `value`: un `<select>` controlado no
              sobrevive al reseteo que React 19 hace al terminar la acción, y
              quedaba enseñando otra cuenta de la que el formulario iba a
              pagar. */}
          <select
            name="target_id"
            key={`destino-${state.intento ?? 0}`}
            defaultValue={destinoId}
            onChange={(e) => setDestinoId(e.target.value)}
            className={campoCls}
          >
            {destinos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.account_mask ? ` ····${d.account_mask}` : ""} · debes {mxn(d.saldo)}
              </option>
            ))}
          </select>
        </Campo>

        {/* Informativo: lo que necesitas saber para decidir cuánto pagar. */}
        {destino && (
          <div className="rounded-app border border-line bg-surface-2/50 p-3 text-xs">
            {esTarjeta ? (
              destino.corte ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-muted">Para no generar intereses</span>
                    <span className="font-mono font-semibold">
                      {mxn(destino.pago_sin_intereses ?? 0)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted">
                    <span className="flex items-center gap-1">
                      <Scissors size={11} /> Cortó el {diaYMes(destino.corte)}
                    </span>
                    {destino.limite_pago && (
                      <span className="flex items-center gap-1">
                        <CalendarClock size={11} /> Pagas a más tardar el{" "}
                        {diaYMes(destino.limite_pago)}
                      </span>
                    )}
                    {destino.proximo_corte && (
                      <span>Siguiente corte: {diaYMes(destino.proximo_corte)}</span>
                    )}
                  </div>
                  <p className="mt-2 flex items-start gap-1.5 leading-snug text-muted">
                    <Info size={11} className="mt-0.5 shrink-0" />
                    <span>
                      Es el saldo con que cerró el corte ({mxn(destino.saldo_al_corte ?? 0)})
                      {(destino.msi_del_periodo ?? 0) > 0 && (
                        <>
                          , que ya incluye {mxn(destino.msi_del_periodo ?? 0)} de MSI de este
                          periodo
                        </>
                      )}
                      . Sale de lo que tienes capturado en Kipu: si falta algún cargo, no va a
                      cuadrar con tu estado de cuenta.
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-muted">
                  Esta tarjeta no tiene día de corte capturado, así que no se puede calcular el
                  pago sin intereses. Se pone en Editar cuenta.
                </p>
              )
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
                {destino.mensualidad ? (
                  <span>
                    Mensualidad:{" "}
                    <span className="font-mono text-text">{mxn(destino.mensualidad)}</span>
                  </span>
                ) : (
                  <span>Sin mensualidad capturada.</span>
                )}
                {destino.proximo_pago && (
                  <span className="flex items-center gap-1">
                    <CalendarClock size={11} /> Vence el {diaYMes(destino.proximo_pago)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Campo label="Sale de" error={state.campos?.source_id}>
            <select
              name="source_id"
              key={`origen-${state.intento ?? 0}`}
              defaultValue={state.valores?.source_id ?? origenes[0]?.id ?? ""}
              className={campoCls}
            >
              {origenes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {mxn(o.balance)}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Fecha">
            <input
              name="date"
              type="date"
              key={`fecha-${state.intento ?? 0}`}
              defaultValue={state.valores?.date ?? todayMx()}
              className={campoCls}
            />
          </Campo>
          {/* Los atajos de monto van FUERA del `Campo`: dentro quedarían
              dentro del `<label>`, y un botón ahí adentro hace que tocarlo
              cuente también como tocar la etiqueta. */}
          <div className="col-span-2">
            <Campo label="Monto" error={state.campos?.amount}>
              <CampoMonto name="amount" value={monto} onValueChange={setMonto} className={campoCls} />
            </Campo>
            {sugerencias.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Montos sugeridos">
                {sugerencias.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setMonto(s.valor.toFixed(2))}
                    className={`${clasesChip()} border border-line transition-colors hover:border-accent hover:text-accent`}
                  >
                    {s.label} · {mxn(s.valor)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Aquí abajo ya solo cae lo que no es de ningún campo: "saldo
          insuficiente en X", "el destino debe ser tarjeta o crédito". Son
          reglas de negocio, no campos mal escritos. */}
      <MensajeError errores={state.errors} />

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={cerrarModal}
          className="rounded-app px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending || origenes.length === 0}
          className={clasesBoton()}
        >
          {pending ? "Registrando…" : "Registrar pago"}
        </button>
      </div>
    </form>
  );
}
