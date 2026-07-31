"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Archive, Pencil } from "lucide-react";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { money, ENTITY_LABEL, esDeuda, esBien } from "@/lib/finanzas/dominio";
import { numeroTarjeta } from "@/lib/finanzas/tarjeta-estilos";
import { archiveAccountAction } from "@/app/finanzas/actions";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import EditarCuentaForm from "./editar-cuenta-form";
import EstiloTarjeta from "./estilo-tarjeta";
import TarjetaPlastico from "./tarjeta-plastico";
import type { Frente } from "./frente-select";

export default function CuentaCard({
  account,
  base,
  frentes = [],
  creditos = [],
}: {
  account: FinancialAccount;
  base: string;
  frentes?: Frente[];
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

  // Lo que en la vida real es un plástico se pinta como un plástico. El resto
  // (efectivo, inversión, créditos, bienes) se queda como tarjeta neutra.
  const esPlastico = account.kind === "debit" || account.kind === "credit_card";

  // Sobre el degradado el texto va siempre oscuro: los tonos son claros por
  // regla, así que no depende del tema.
  const cls = esPlastico
    ? {
        caja: "",
        titulo: "text-slate-900",
        sutil: "text-slate-600",
        monto: isDebt ? "text-rose-700" : "text-slate-900",
        pista: "bg-black/10",
        icono: "text-slate-600 hover:bg-white/70 hover:text-slate-900",
        iconoPeligro: "text-slate-600 hover:bg-white/70 hover:text-rose-700",
      }
    : {
        caja: "border border-line bg-surface hover:border-accent",
        titulo: "",
        sutil: "text-muted",
        monto: isDebt ? "text-danger" : "text-text",
        pista: "bg-surface-2",
        icono: "text-muted hover:bg-surface-2 hover:text-accent",
        iconoPeligro: "text-muted hover:bg-surface-2 hover:text-danger",
      };

  const acciones = (
    <div
      // `pointer-events-auto` es obligatorio: el encabezado va en
      // `pointer-events-none` para que el clic caiga en el enlace que cubre la
      // tarjeta, y sin esto los botones quedan inertes.
      className="pointer-events-auto flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
    >
      {esPlastico && (
        <span className="relative">
          <EstiloTarjeta
            accountId={account.id}
            kind={account.kind}
            colorA={account.color_a}
            colorB={account.color_b}
          />
        </span>
      )}
      <button
        type="button"
        onClick={() => setEditar(true)}
        className={`relative grid h-7 w-7 place-items-center rounded-full transition-colors ${cls.icono}`}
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
        className={`relative grid h-7 w-7 place-items-center rounded-full transition-colors ${cls.iconoPeligro}`}
        aria-label="Archivar cuenta"
      >
        <Archive size={15} />
      </button>
    </div>
  );

  const cuerpo = (
    <>
      {/* Toda la tarjeta lleva al detalle; los botones van por encima. */}
      <Link
        href={`/finanzas/cuenta/${account.id}`}
        aria-label={`Ver ${account.name}`}
        className="absolute inset-0 rounded-xl"
      />

      {/* Arriba: quién es la cuenta. En el plástico el saldo baja al pie, como
          en una tarjeta real; en las neutras se queda a la derecha. */}
      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className={`truncate font-medium ${cls.titulo}`}>{account.name}</span>
            {account.account_mask && !esPlastico && (
              <span className={`shrink-0 font-mono text-[11px] ${cls.sutil}`}>
                ····{account.account_mask}
              </span>
            )}
          </div>
          <div className={`mt-0.5 truncate text-xs ${cls.sutil}`}>
            {[account.institution, ENTITY_LABEL[account.entity]].filter(Boolean).join(" · ")}
          </div>
        </div>
        {esPlastico ? (
          acciones
        ) : (
          <div className="text-right">
            <div className={`font-mono text-sm font-semibold ${cls.monto}`}>
              {isDebt ? "−" : ""}
              {money(Math.abs(account.balance), account.currency)}
            </div>
            {foranea && (
              <div className={`text-[11px] ${cls.sutil}`}>
                ≈ {money(Math.abs(account.balance_base), base)} {base}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Centro del plástico: el número, como en la tarjeta física. El
          `mt-auto` de lo que sigue empuja todo lo demás al pie. */}
      {esPlastico && (
        <div className="pointer-events-none relative mt-4 font-mono text-base tracking-[0.18em] text-slate-700">
          {numeroTarjeta(account.account_mask)}
        </div>
      )}

      {usoPct !== null && (
        <div className={`pointer-events-none relative ${esPlastico ? "mt-auto" : "mt-3"}`}>
          {/* En el plástico el ancho es fijo, así que va la versión corta: el
              saldo ya se ve abajo y el detalle largo se cortaría. */}
          <div className={`mb-1 flex items-baseline justify-between gap-2 text-[11px] ${cls.sutil}`}>
            {esPlastico ? (
              <>
                <span className="shrink-0">Uso {Math.round(usoPct * 100)}%</span>
                <span className="truncate">
                  Disponible{" "}
                  <span className="font-mono">
                    {money((account.credit_limit ?? 0) - account.balance, account.currency)}
                  </span>
                </span>
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
          <div className={`h-1.5 overflow-hidden rounded-full ${cls.pista}`}>
            <div
              className={`h-full rounded-full ${
                esPlastico
                  ? usoPct > 0.8
                    ? "bg-rose-700"
                    : usoPct > 0.5
                      ? "bg-amber-600"
                      : "bg-slate-700"
                  : usoPct > 0.8
                    ? "bg-danger"
                    : usoPct > 0.5
                      ? "bg-warning"
                      : "bg-accent"
              }`}
              style={{ width: `${usoPct * 100}%` }}
            />
          </div>
        </div>
      )}

      <div
        className={`relative flex items-center gap-2 ${
          esPlastico && usoPct === null ? "mt-auto" : "mt-3"
        }`}
      >
        <span className={`pointer-events-none flex-1 truncate text-[11px] ${cls.sutil}`}>
          {esBien(account.kind)
            ? "Valor capturado"
            : account.derived
              ? "Saldo derivado"
              : "Saldo capturado"}
        </span>
        {esPlastico ? (
          <span className={`pointer-events-none shrink-0 font-mono text-sm font-semibold ${cls.monto}`}>
            {isDebt ? "−" : ""}
            {money(Math.abs(account.balance), account.currency)}
          </span>
        ) : (
          acciones
        )}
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
    </>
  );

  const apagado = pending ? "opacity-50" : "";
  return esPlastico ? (
    <TarjetaPlastico
      kind={account.kind}
      colorA={account.color_a}
      colorB={account.color_b}
      className={apagado}
    >
      {cuerpo}
    </TarjetaPlastico>
  ) : (
    <div
      className={`group relative overflow-hidden rounded-xl p-4 transition-all duration-300 ease-[var(--ease-out)] ${cls.caja} ${apagado}`}
    >
      {cuerpo}
    </div>
  );
}
