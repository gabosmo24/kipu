"use client";

import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { borrarPagoCreditoAction } from "@/app/finanzas/creditos/actions";
import { mxn } from "@/lib/finanzas/dominio";
import { useConfirm } from "@/components/ui/confirm";
import type { PagoCredito } from "@/lib/finanzas/types";
import { fechaMx } from "@/lib/fechas";
import Modal from "@/components/ui/modal";
import CreditoPagoForm, { type CuentaOrigen } from "./credito-pago-form";

/** Un pago del crédito con su desglose; se puede corregir o deshacer. */
export default function CreditoPagoItem({
  accountId,
  pago,
  saldo,
  origenes = [],
  modo = "credito",
}: {
  accountId: string;
  pago: PagoCredito;
  /** Saldo actual del crédito, para el formulario. */
  saldo?: number;
  origenes?: CuentaOrigen[];
  modo?: "credito" | "prestamo";
}) {
  const confirmar = useConfirm();
  const [editar, setEditar] = useState(false);
  const [pending, startTransition] = useTransition();
  const extra = pago.interes === 0 && pago.extras === 0;

  return (
    <li className="flex items-start justify-between gap-3 rounded-app border border-line bg-surface px-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-medium">
          {fechaMx(pago.paid_on)}
          {extra && <span className="ml-2 text-micro text-accent">pago a capital</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-micro text-muted">
          <span>
            Capital{" "}
            {/* Capital negativo = el pago no cubrió el interés y la deuda subió. */}
            <span className={`font-mono ${pago.capital >= 0 ? "text-success" : "text-warning"}`}>
              {mxn(pago.capital)}
            </span>
          </span>
          {pago.interes !== 0 && (
            <span>
              Interés <span className="font-mono text-danger">{mxn(pago.interes)}</span>
            </span>
          )}
          {pago.conceptos.length > 0
            ? pago.conceptos.map((c, i) => (
                <span key={`${c.label}-${i}`}>
                  {c.label} <span className="font-mono">{mxn(c.monto)}</span>
                </span>
              ))
            : pago.extras !== 0 && (
                <span>
                  Seguros <span className="font-mono">{mxn(pago.extras)}</span>
                </span>
              )}
          {pago.source_name && <span>desde {pago.source_name}</span>}
          {pago.nota && <span>· {pago.nota}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="font-mono text-sm font-semibold">{mxn(pago.amount)}</div>
        {saldo != null && (
          <button
            type="button"
            onClick={() => setEditar(true)}
            className="area-toque rounded-app p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-accent"
            aria-label={`Editar el pago del ${fechaMx(pago.paid_on)}`}
          >
            <Pencil size={14} />
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            confirmar({
              titulo: "Deshacer pago",
              mensaje: `¿Borrar el pago de ${mxn(pago.amount)} del ${fechaMx(pago.paid_on)}? El capital regresa al saldo.`,
              confirmLabel: "Deshacer",
              peligro: true,
              onConfirm: () =>
                startTransition(() => borrarPagoCreditoAction(accountId, pago.id)),
            })
          }
          className="area-toque rounded-app p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-50"
          aria-label="Deshacer pago"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {saldo != null && (
        <Modal
          open={editar}
          onClose={() => setEditar(false)}
          title={`Editar el pago del ${fechaMx(pago.paid_on)}`}
          icon="editar"
          wide
        >
          {/* El saldo que se le pasa es el de AHORA; al guardar, la acción
              deshace este pago primero y vuelve a leerlo ya corregido. */}
          <CreditoPagoForm
            accountId={accountId}
            saldo={saldo}
            mensualidad={null}
            origenes={origenes}
            modo={modo}
            pago={pago}
            onDone={() => setEditar(false)}
          />
        </Modal>
      )}
    </li>
  );
}
