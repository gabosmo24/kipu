"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import type { CobroRegistrado } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { actualizarCobroAction, type ReceivableState } from "@/app/finanzas/cobrar/actions";
import { deleteMovimientoAction } from "@/app/finanzas/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { fechaMxLetraAno } from "@/lib/fechas";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: ReceivableState = { ok: false, errors: [] };

/**
 * Los abonos que ya entraron de un por-cobrar: qué día, a qué cuenta y cuánto,
 * con la opción de corregir o quitar cada uno.
 *
 * Antes solo se veían, y para tocarlos había que irse a Ingresos y adivinar
 * cuál de los "Cobro Fulano · …" era. Se corrige donde se ve el problema.
 *
 * **Un abono no se puede editar a mano en la base ni con un `UPDATE` suelto**:
 * el monto de un por-cobrar es lo que FALTA, así que cambiar el abono obliga a
 * mover también la deuda. Eso lo resuelve `actualizarCobro`, que lo deshace y
 * lo vuelve a aplicar entero.
 */
export default function AbonosLista({
  cobros,
  cuentas,
  /** Cómo llamarle a esto en el mensaje de "todavía no hay": adeudo, préstamo… */
  queEs,
}: {
  cobros: CobroRegistrado[];
  cuentas: Array<{ id: string; name: string }>;
  queEs: string;
}) {
  const [editando, setEditando] = useState<CobroRegistrado | null>(null);
  const [pending, startTransition] = useTransition();
  const [state, formAction, guardando] = useActionState(actualizarCobroAction, initial);
  const confirmar = useConfirm();

  useAlGuardar(state, () => {
    setEditando(null);
    avisar.exito("Abono corregido");
  });

  if (cobros.length === 0) {
    return (
      <p className="mt-2 border-t border-line pt-2 text-micro text-muted">
        Aún no se han registrado abonos de este {queEs}.
      </p>
    );
  }

  return (
    <div className={`mt-2 border-t border-line pt-2 ${pending ? "opacity-50" : ""}`}>
      <p className="mb-1 text-micro font-medium text-muted">
        {cobros.length === 1 ? "1 abono recibido" : `${cobros.length} abonos recibidos`}
      </p>
      <ul className="flex flex-col gap-0.5">
        {cobros.map((c) => (
          <li key={c.id} className="group/abono flex items-center gap-2 text-micro text-muted">
            <Check size={11} className="shrink-0 text-success" />
            {/* Ancho fijo para que la columna de montos quede alineada, y
                `nowrap` porque la fecha larga se partía en dos renglones. */}
            <span className="w-[4.5rem] shrink-0 whitespace-nowrap">
              {fechaMxLetraAno(c.date)}
            </span>
            <span className="min-w-0 flex-1 truncate">{c.account_name ?? "Sin cuenta"}</span>
            <span className="shrink-0 font-mono font-medium text-success">
              +{mxn(c.amount)}
            </span>
            <button
              type="button"
              onClick={() => setEditando(c)}
              className="shrink-0 p-0.5 text-muted opacity-0 transition-opacity hover:text-accent focus-visible:opacity-100 group-hover/abono:opacity-100"
              aria-label={`Corregir el abono del ${fechaMxLetraAno(c.date)}`}
            >
              <Pencil size={12} />
            </button>
            <button
              type="button"
              onClick={() =>
                confirmar({
                  mensaje: `¿Quitar el abono de ${mxn(c.amount)}? Se borra el ingreso y lo que te deben vuelve a subir esa cantidad.`,
                  peligro: true,
                  confirmLabel: "Quitar",
                  onConfirm: () =>
                    startTransition(async () => {
                      await deleteMovimientoAction(c.id);
                      avisar.exito("Abono quitado");
                    }),
                })
              }
              className="shrink-0 p-0.5 text-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover/abono:opacity-100"
              aria-label={`Quitar el abono del ${fechaMxLetraAno(c.date)}`}
            >
              <Trash2 size={12} />
            </button>
          </li>
        ))}
      </ul>

      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        title="Corregir el abono"
        icon="editar"
      >
        {editando && (
          <form action={formAction}>
            <input type="hidden" name="event_id" value={editando.id} />
            <div className="grid grid-cols-2 gap-3">
              <Campo label="¿A qué cuenta entró?" className="col-span-2">
                <select
                  name="account_id"
                  required
                  defaultValue={editando.account_id ?? ""}
                  className={campoCls}
                >
                  <option value="" disabled>
                    Elige…
                  </option>
                  {cuentas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo label="Cantidad">
                <CampoMonto
                  name="amount"
                  defaultValue={editando.amount.toFixed(2)}
                  className={campoCls}
                />
              </Campo>
              <Campo label="Fecha">
                <input
                  name="date"
                  type="date"
                  defaultValue={editando.date.slice(0, 10)}
                  className={campoCls}
                />
              </Campo>
            </div>
            {/* Aquí cae el aviso de que la suma de abonos pasaría de la deuda:
                es una regla del conjunto, no de este campo. */}
            <MensajeError errores={state.errors} />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="rounded-app px-3 py-1.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                Cancelar
              </button>
              <button type="submit" disabled={guardando} className={clasesBoton()}>
                {guardando ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
