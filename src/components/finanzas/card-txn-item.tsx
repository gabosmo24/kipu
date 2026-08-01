"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { CardTransaction } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { useCategoriaMap } from "./categorias-context";
import { deleteCardTxnAction } from "@/app/finanzas/cuenta/actions";
import { useConfirm } from "@/components/ui/confirm";
import { fechaMx } from "@/lib/fechas";

export default function CardTxnItem({ txn }: { txn: CardTransaction }) {
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();
  const isCharge = txn.kind === "charge";
  const catMap = useCategoriaMap();
  const cat = txn.category ? catMap.get(txn.category) : null;

  return (
    <li className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 ${pending ? "opacity-50" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{txn.merchant ?? (isCharge ? "Cargo" : "Pago")}</div>
        <div className="truncate text-xs text-muted">
          {fechaMx(txn.txn_date)}
          {cat ? ` · ${cat.label}` : ""}
        </div>
      </div>
      <div className={`shrink-0 font-mono text-sm font-semibold ${isCharge ? "text-danger" : "text-success"}`}>
        {isCharge ? "+" : "−"}
        {mxn(txn.amount)}
      </div>
      <button
        type="button"
        onClick={() =>
          confirmar({
            mensaje: `¿Borrar este ${isCharge ? "cargo" : "pago"} de la tarjeta?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => deleteCardTxnAction(txn.id, txn.account_id)),
          })
        }
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Borrar"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
