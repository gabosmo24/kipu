"use client";

import { useState, useTransition } from "react";
import { Archive, Pencil } from "lucide-react";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { archiveAccountAction } from "@/app/finanzas/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import EditarCuentaForm from "./editar-cuenta-form";
import EstiloTarjeta from "./estilo-tarjeta";
import type { Frente } from "./frente-select";
import { AsaOrden } from "./rejilla-ordenable";

/**
 * Paleta, editar y archivar, arriba a la derecha de una tarjeta.
 *
 * Vive aparte porque lo usan Cuentas y Tarjetas: tener los mismos tres botones
 * escritos dos veces es cómo se despegan.
 *
 * **`pointer-events-auto` no es decorativo**: el encabezado de la tarjeta va en
 * `pointer-events-none` para que el clic caiga en el enlace que la cubre, y sin
 * esto los botones quedan inertes.
 */
export default function AccionesTarjeta({
  account,
  frentes = [],
  creditos = [],
  plastico = true,
}: {
  account: FinancialAccount;
  frentes?: Frente[];
  creditos?: Array<{ id: string; name: string }>;
  /** Sobre el degradado los íconos van oscuros; en la tarjeta neutra, con los
   *  tokens del tema. */
  plastico?: boolean;
}) {
  const [editar, setEditar] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  const base = "area-toque grid h-7 w-7 place-items-center rounded-full transition-colors";
  const icono = plastico
    ? "text-slate-600 hover:bg-white/70 hover:text-slate-900"
    : "text-muted hover:bg-surface-2 hover:text-accent";
  const peligro = plastico
    ? "text-slate-600 hover:bg-white/70 hover:text-rose-700"
    : "text-muted hover:bg-surface-2 hover:text-danger";

  return (
    <div
      className={`pointer-events-auto flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity hover:opacity-100 group-hover:opacity-100 ${
        pending ? "opacity-50" : ""
      }`}
    >
      {/* Solo aparece dentro de una rejilla ordenable; en el resto no se pinta. */}
      <AsaOrden id={account.id} oscuro={plastico} />
      {plastico && (
        <EstiloTarjeta
          accountId={account.id}
          kind={account.kind}
          colorA={account.color_a}
          colorB={account.color_b}
          metalico={account.metalico}
        />
      )}
      <button
        type="button"
        onClick={() => setEditar(true)}
        className={`${base} ${icono}`}
        aria-label="Editar cuenta"
        title="Editar"
      >
        <Pencil size={15} />
      </button>
      <button
        type="button"
        onClick={() =>
          confirmar({
            mensaje: `¿Archivar la cuenta "${account.name}"? Dejará de mostrarse en tus finanzas.`,
            peligro: true,
            confirmLabel: "Archivar",
            onConfirm: () => startTransition(() => archiveAccountAction(account.id)),
          })
        }
        className={`${base} ${peligro}`}
        aria-label="Archivar cuenta"
        title="Archivar"
      >
        <Archive size={15} />
      </button>

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={`Editar ${account.name}`}
        icon="editar"
        wide
      >
        <EditarCuentaForm
          account={account}
          frentes={frentes}
          creditos={creditos}
          onDone={() => setEditar(false)}
        />
      </Modal>
    </div>
  );
}
