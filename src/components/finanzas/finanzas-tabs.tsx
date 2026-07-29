"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Sub-navegación de Finanzas. Crece conforme portamos módulos de hermes.
const TABS = [
  { href: "/finanzas", label: "Resumen" },
  { href: "/finanzas/movimientos", label: "Movimientos" },
  { href: "/finanzas/tarjetas", label: "Tarjetas" },
  { href: "/finanzas/creditos", label: "Créditos" },
  { href: "/finanzas/msi", label: "MSI" },
  { href: "/finanzas/flujo", label: "Flujo" },
  { href: "/finanzas/presupuesto", label: "Presupuesto" },
  { href: "/finanzas/analisis", label: "Análisis" },
  { href: "/finanzas/pronosticos", label: "Pronósticos" },
  { href: "/finanzas/pagos", label: "Pagos" },
  { href: "/finanzas/cobrar", label: "Por cobrar" },
  { href: "/finanzas/ingresos", label: "Ingresos" },
  { href: "/finanzas/recurrentes", label: "Recurrentes" },
  { href: "/finanzas/saldos", label: "Saldos" },
];

export default function FinanzasTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line whitespace-nowrap">
      {TABS.map(({ href, label }) => {
        const active =
          href === "/finanzas" ? pathname === "/finanzas" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${
              active
                ? "border-accent text-accent font-medium"
                : "border-transparent text-muted hover:text-text"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
