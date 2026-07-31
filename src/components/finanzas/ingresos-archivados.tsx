"use client";

import { restoreIncomeAction, deleteIncomeAction } from "@/app/finanzas/ingresos/actions";
import { mxn, INCOME_TYPE_LABEL } from "@/lib/finanzas/dominio";
import { fechaMx } from "@/lib/fechas";
import ListaArchivados from "./lista-archivados";

export type IngresoArchivado = {
  id: string;
  name: string;
  income_type: string;
  source: string | null;
  amount_monthly: number | null;
  archived_at: string;
};

export default function IngresosArchivados({ ingresos }: { ingresos: IngresoArchivado[] }) {
  return (
    <ListaArchivados
      titulo="Fuentes archivadas"
      ayuda="No cuentan en tu ingreso mensual"
      items={ingresos.map((i) => ({
        id: i.id,
        titulo: i.name,
        detalle: `${[INCOME_TYPE_LABEL[i.income_type] ?? i.income_type, i.source].filter(Boolean).join(" · ")} · archivada ${fechaMx(i.archived_at)}`,
        monto: i.amount_monthly != null ? `${mxn(i.amount_monthly)}/mes` : undefined,
      }))}
      onRestaurar={restoreIncomeAction}
      onBorrar={deleteIncomeAction}
      mensajeBorrado={(it) => `¿Borrar la fuente "${it.titulo}" para siempre? Esto no se puede deshacer.`}
    />
  );
}
