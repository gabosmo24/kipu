"use client";

import { restoreAccountAction, deleteAccountAction } from "@/app/finanzas/actions";
import { money, KIND_LABEL } from "@/lib/finanzas/dominio";
import { fechaMx } from "@/lib/fechas";
import ListaArchivados from "./lista-archivados";

export type CuentaArchivada = {
  id: string;
  name: string;
  kind: string;
  institution: string | null;
  currency: string;
  balance: number;
  archived_at: string;
};

export default function CuentasArchivadas({ cuentas }: { cuentas: CuentaArchivada[] }) {
  return (
    <ListaArchivados
      titulo="Cuentas archivadas"
      ayuda="No cuentan en tu patrimonio ni en el flujo"
      items={cuentas.map((c) => ({
        id: c.id,
        titulo: c.name,
        detalle: `${[KIND_LABEL[c.kind] ?? c.kind, c.institution].filter(Boolean).join(" · ")} · archivada ${fechaMx(c.archived_at)}`,
        monto: money(c.balance, c.currency),
      }))}
      onRestaurar={restoreAccountAction}
      onBorrar={deleteAccountAction}
      mensajeBorrado={(it) =>
        `¿Borrar "${it.titulo}" para siempre? Sus movimientos se conservan pero quedarán sin cuenta. Esto no se puede deshacer.`
      }
    />
  );
}
