"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Archive, Pencil } from "lucide-react";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { money, ENTITY_LABEL, esDeuda, esBien } from "@/lib/finanzas/dominio";
import { archiveAccountAction } from "@/app/finanzas/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import EditarCuentaForm from "./editar-cuenta-form";
import type { Frente } from "./frente-select";

export default function CuentaCard({
  account,
  base = "MXN",
  frentes = [],
  creditos = [],
}: {
  account: FinancialAccount;
  base?: string;
  frentes?: Frente[];
  /** Créditos, para ligar un bien al que lo financia. */
  creditos?: Array<{ id: string; name: string }>;
}) {
  const [pending, startTransition] = useTransition();
  const [editar, setEditar] = useState(false);
  const confirmar = useConfirm();
  const isDebt = esDeuda(account.kind);
  const foranea = account.currency !== base;
  const usoPct =
    account.kind === "credit_card" && account.credit_limit
      ? Math.min(1, account.balance / account.credit_limit)
      : null;

  return (
    <div
      className={`group relative rounded-xl border border-line bg-surface p-4 transition-[opacity,border-color] hover:border-accent ${
        pending ? "opacity-50" : ""
      }`}
    >
      {/* Toda la tarjeta lleva al detalle; los botones van por encima. */}
      <Link
        href={`/finanzas/cuenta/${account.id}`}
        aria-label={`Ver ${account.name}`}
        className="absolute inset-0 rounded-xl"
      />
      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate font-medium">{account.name}</span>
            {account.account_mask && (
              <span className="shrink-0 font-mono text-[11px] text-muted">
                ····{account.account_mask}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted">
            {[account.institution, ENTITY_LABEL[account.entity]].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="text-right">
          <div
            className={`font-mono text-sm font-semibold ${
              isDebt ? "text-danger" : "text-text"
            }`}
          >
            {isDebt ? "−" : ""}
            {money(Math.abs(account.balance), account.currency)}
          </div>
          {foranea && (
            <div className="text-[11px] text-muted">
              ≈ {money(Math.abs(account.balance_base), base)} {base}
            </div>
          )}
        </div>
      </div>

      {usoPct !== null && (
        <div className="pointer-events-none relative mt-3">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px] text-muted">
            <span className="shrink-0">
              Uso de línea{" "}
              <span className="font-mono">{money(account.balance, account.currency)}</span> (
              {Math.round(usoPct * 100)}%)
            </span>
            <span className="truncate">
              Disponible:{" "}
              <span className="font-mono">
                {money((account.credit_limit ?? 0) - account.balance, account.currency)} de{" "}
                {money(account.credit_limit ?? 0, account.currency)}
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className={`h-full rounded-full ${
                usoPct > 0.8 ? "bg-danger" : usoPct > 0.5 ? "bg-warning" : "bg-accent"
              }`}
              style={{ width: `${usoPct * 100}%` }}
            />
          </div>
        </div>
      )}

      <div className="relative mt-3 flex items-center gap-2">
        <span className="pointer-events-none flex-1 text-[11px] text-muted">
          {esBien(account.kind)
            ? "Valor capturado"
            : account.derived
              ? "Saldo derivado"
              : "Saldo capturado"}
        </span>
        <button
          type="button"
          onClick={() => setEditar(true)}
          className="text-muted opacity-0 transition-opacity hover:text-accent group-hover:opacity-100"
          aria-label="Editar cuenta"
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
          className="text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
          aria-label="Archivar cuenta"
        >
          <Archive size={15} />
        </button>
      </div>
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
