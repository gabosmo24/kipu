"use client";

import { mxn, RECEIVABLE_TYPE_LABEL } from "@/lib/finanzas/dominio";
import type { Receivable } from "@/lib/finanzas/types";
import { restoreReceivableAction, deleteReceivableAction } from "@/app/finanzas/cobrar/actions";
import { fechaMx } from "@/lib/fechas";
import ListaArchivados from "./lista-archivados";

export type ReceivableArchivado = Receivable & { archived_at: string };

export default function CobrarArchivados({ items }: { items: ReceivableArchivado[] }) {
  return (
    <ListaArchivados
      titulo="Por cobrar archivados"
      ayuda="No cuentan en tu patrimonio"
      items={items.map((r) => ({
        id: r.id,
        titulo: r.debtor_name,
        detalle: `${r.concept} · ${RECEIVABLE_TYPE_LABEL[r.receivable_type]}${
          r.status === "collected" ? " · liquidado" : ""
        } · archivado ${fechaMx(r.archived_at)}`,
        monto: mxn(r.amount),
      }))}
      onRestaurar={restoreReceivableAction}
      onBorrar={deleteReceivableAction}
      mensajeBorrado={(it) =>
        `¿Eliminar el por-cobrar de "${it.titulo}"? Los cobros registrados se quedan en tus movimientos.`
      }
    />
  );
}
