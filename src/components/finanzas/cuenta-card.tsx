"use client";

import Link from "next/link";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { money, ENTITY_LABEL, esDeuda, esBien } from "@/lib/finanzas/dominio";
import AccionesTarjeta from "./acciones-tarjeta";
import Plastico from "./plastico";
import type { Frente } from "./frente-select";

export default function CuentaCard({
  account,
  base,
  msi,
  frentes = [],
  creditos = [],
}: {
  account: FinancialAccount;
  base: string;
  /** Cuántos MSI activos trae la tarjeta; solo aplica al plástico. */
  msi?: number;
  frentes?: Frente[];
  creditos?: Array<{ id: string; name: string }>;
}) {
  // Lo que en la vida real es un plástico se pinta como un plástico, y con el
  // mismo componente que la pantalla de Tarjetas: tener dos versiones es cómo
  // se despegaron.
  if (account.kind === "debit" || account.kind === "credit_card") {
    return (
      <Plastico
        account={account}
        base={base}
        msi={msi}
        frentes={frentes}
        creditos={creditos}
      />
    );
  }

  const isDebt = esDeuda(account.kind);
  const foranea = account.currency !== base;

  // Aquí solo llegan las neutras: efectivo, inversión, créditos, préstamos y
  // bienes. Ninguna tiene línea de crédito, así que tampoco barra de uso.
  return (
    <div className="group relative overflow-hidden rounded-panel border border-line bg-surface p-4 transition-colors hover:border-accent">
      {/* Toda la tarjeta lleva al detalle; los botones van por encima. */}
      <Link
        href={`/finanzas/cuenta/${account.id}`}
        aria-label={`Ver ${account.name}`}
        // Un enlace es arrastrable por defecto y se llevaría la URL.
        draggable={false}
        className="absolute inset-0 rounded-panel"
      />

      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate font-medium">{account.name}</span>
            {account.account_mask && (
              <span className="shrink-0 font-mono text-micro text-muted">
                ····{account.account_mask}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted">
            {[account.institution, ENTITY_LABEL[account.entity]].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="text-right">
          <div className={`font-mono text-sm font-semibold ${isDebt ? "text-danger" : "text-text"}`}>
            {isDebt ? "−" : ""}
            {money(Math.abs(account.balance), account.currency)}
          </div>
          {foranea && (
            <div className="text-micro text-muted">
              ≈ {money(Math.abs(account.balance_base), base)} {base}
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-3 flex items-center gap-2">
        <span className="pointer-events-none flex-1 truncate text-micro text-muted">
          {esBien(account.kind)
            ? "Valor capturado"
            : account.derived
              ? "Saldo derivado"
              : "Saldo capturado"}
        </span>
        <AccionesTarjeta
          account={account}
          frentes={frentes}
          creditos={creditos}
          plastico={false}
        />
      </div>
    </div>
  );
}
