"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Sub-navegación de Finanzas. Crece conforme portamos módulos de hermes.
const TABS = [
  { href: "/finanzas", label: "Resumen" },
  { href: "/finanzas/movimientos", label: "Movimientos" },
];

export default function FinanzasTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-6 flex gap-1 border-b border-line">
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
