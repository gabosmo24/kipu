import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NAV_LINKS } from "@/lib/nav";

export default function Home() {
  const modules = NAV_LINKS.filter((l) => l.href !== "/");

  return (
    <div className="max-w-3xl">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">Inicio</h1>
        <p className="mt-1 text-sm text-muted">
          Tu centro de control personal.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {modules.map(({ href, label, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-app border border-line bg-surface p-5 transition-colors hover:border-accent"
          >
            <div className="mb-3 flex items-center justify-between">
              <Icon size={22} className="text-accent" />
              <ArrowRight
                size={16}
                className="text-muted transition-transform group-hover:translate-x-0.5"
              />
            </div>
            <div className="font-medium">{label}</div>
            <div className="text-sm text-muted">{description}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
