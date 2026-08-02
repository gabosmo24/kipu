"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Wallet } from "lucide-react";
import type { FinancialAccount } from "@/lib/finanzas/types";
import { money, ENTITY_LABEL } from "@/lib/finanzas/dominio";
import { numeroTarjeta } from "@/lib/finanzas/tarjeta-estilos";
import TarjetaPlastico from "./tarjeta-plastico";
import AccionesTarjeta from "./acciones-tarjeta";
import type { Frente } from "./frente-select";
import { alClicDeFila } from "@/components/ui/desplegable";

/**
 * Una tarjeta —de crédito o de débito— pintada como el plástico que es.
 *
 * Vivía escrita dos veces: una dentro de la pantalla de Tarjetas y otra dentro
 * de `cuenta-card`, y se habían despegado. La de Cuentas no traía el ícono, ni
 * el corte y el pago, ni se podía arrastrar; la de Tarjetas no decía el frente.
 * Es exactamente el motivo por el que `AccionesTarjeta` ya vivía aparte.
 */
export default function Plastico({
  account,
  base,
  msi,
  frentes = [],
  creditos = [],
  de,
}: {
  account: FinancialAccount;
  base: string;
  /** Cuántos MSI activos trae la tarjeta. */
  msi?: number;
  frentes?: Frente[];
  creditos?: Array<{ id: string; name: string }>;
  /** De dónde se entró, para que el enlace de volver regrese al mismo sitio. */
  de?: "tarjetas";
}) {
  const router = useRouter();
  const href = `/finanzas/cuenta/${account.id}${de ? `?de=${de}` : ""}`;
  const esCredito = account.kind === "credit_card";
  const uso =
    esCredito && account.credit_limit
      ? Math.min(1, account.balance / account.credit_limit)
      : null;

  return (
    <TarjetaPlastico
      kind={account.kind}
      colorA={account.color_a}
      colorB={account.color_b}
      metalico={account.metalico}
      // Tocar la tarjeta la abre, pero con un manejador y no con un enlace que
      // la cubra: esa capa era la que hacía que el navegador enseñara la URL
      // encima y la que impedía arrastrarla desde el cuerpo. El nombre sí es un
      // enlace de verdad, para el teclado y para abrir en otra pestaña.
      onClick={alClicDeFila(() => router.push(href))}
      className="cursor-pointer"
    >
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {esCredito ? (
            <CreditCard size={18} className="shrink-0 text-slate-700" />
          ) : (
            <Wallet size={18} className="shrink-0 text-slate-700" />
          )}
          <div className="min-w-0">
            {/* Sin los últimos dígitos aquí: ya van al centro, en el número.
                Repetirlos le comía al nombre justo el ancho que le hacía falta
                en pantalla angosta, donde la tarjeta mide 302 px. */}
            <Link
              href={href}
              className="block truncate font-medium text-slate-900 hover:underline"
            >
              {account.name}
            </Link>
            {/* Con el frente: si agregas una cuenta de otro frente, se
                distingue de un vistazo sin tener que abrirla. */}
            <div className="truncate text-xs text-slate-600">
              {[account.institution, ENTITY_LABEL[account.entity]].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>
        <AccionesTarjeta account={account} frentes={frentes} creditos={creditos} />
      </div>

      {/* El número, como en la tarjeta física. */}
      <div className="pointer-events-none relative mt-4 font-mono text-base tracking-[0.18em] text-slate-700">
        {numeroTarjeta(account.account_mask)}
      </div>

      {uso !== null && (
        <div className="pointer-events-none relative mt-auto">
          {/* Versión corta: el ancho de la tarjeta es fijo y el saldo ya va
              abajo, así que el detalle largo solo se cortaría. */}
          <div className="mb-1 flex items-baseline justify-between gap-2 text-micro text-slate-600">
            <span className="shrink-0">Uso {Math.round(uso * 100)}%</span>
            <span className="truncate">
              Disponible{" "}
              <span className="font-mono">
                {money((account.credit_limit ?? 0) - account.balance, account.currency)}
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
            <div
              className={`h-full rounded-full ${
                uso > 0.8 ? "bg-rose-700" : uso > 0.5 ? "bg-amber-600" : "bg-slate-700"
              }`}
              style={{ width: `${uso * 100}%` }}
            />
          </div>
        </div>
      )}

      <div
        className={`pointer-events-none relative flex items-end justify-between gap-2 ${
          uso === null ? "mt-auto" : "mt-2"
        }`}
      >
        <div className="min-w-0 truncate text-micro text-slate-600">
          {[
            account.cut_day ? `Corte ${account.cut_day}` : null,
            account.due_day ? `Pago ${account.due_day}` : null,
            (msi ?? 0) > 0 ? `${msi} MSI` : null,
            !esCredito ? (account.derived ? "Saldo derivado" : "Saldo capturado") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-sm font-semibold ${
              esCredito ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {esCredito ? "−" : ""}
            {money(account.balance, account.currency)}
          </div>
          {account.currency !== base && (
            <div className="text-micro text-slate-600">≈ {money(account.balance_base, base)}</div>
          )}
        </div>
      </div>
    </TarjetaPlastico>
  );
}
