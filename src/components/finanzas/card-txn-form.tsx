"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveCardTxnAction, type CardTxnState } from "@/app/finanzas/cuenta/actions";
import { todayMx } from "@/lib/finanzas/dominio";
import CampoMonto from "@/components/ui/campo-monto";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError, clasesTarjeta } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { avisar } from "@/components/ui/avisar";

const initial: CardTxnState = { ok: false, errors: [] };
export default function CardTxnForm({ accountId }: { accountId: string }) {
  const proyectos = useProyectosAgenda();
  const [kind, setKind] = useState<"charge" | "payment">("charge");
  const [state, formAction, pending] = useActionState(saveCardTxnAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      avisar.exito("Cargo registrado");
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className={clasesTarjeta()}>
      <input type="hidden" name="account_id" value={accountId} />
      <input type="hidden" name="kind" value={kind} />
      <Segmentado className="mb-3">
        {(["charge", "payment"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={clasesSegmento(kind === k, { tamano: "sm", lleno: true })}
          >
            {k === "charge" ? "Cargo" : "Pago"}
          </button>
        ))}
      </Segmentado>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Comercio / concepto" className="col-span-2">
          <input
            name="merchant"
            defaultValue={state.valores?.merchant ?? ""}
            placeholder="Ej. Amazon"
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
        <Campo label="Monto" error={state.campos?.amount}>
          <CampoMonto
            name="amount"
            defaultValue={state.valores?.amount ?? ""}
            className={campoCls}
          />
        </Campo>
        <Campo label="Fecha" error={state.campos?.txn_date}>
          <input
            name="txn_date"
            type="date"
            defaultValue={state.valores?.txn_date ?? todayMx()}
            className={campoCls}
          />
        </Campo>
        {/* Un cargo puede ser gasto de un proyecto; un pago de la tarjeta no. */}
        {kind === "charge" && proyectos.length > 0 && (
          <Campo label="Proyecto (opcional)" className="col-span-2">
            <select name="proyecto_id" defaultValue="" className={campoCls}>
              <option value="">Sin proyecto</option>
              {proyectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </div>
      <MensajeError errores={state.errors} />
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : "Registrar"}
        </button>
      </div>
    </form>
  );
}
