import { redirect } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { cambiarPlanAction } from "./actions";

export const dynamic = "force-dynamic";

const PLANES = [
  {
    id: "free",
    nombre: "Free",
    precio: "$0",
    periodo: "para siempre",
    features: [
      "Finanzas, agenda, pendientes y calendario",
      "Hasta 3 cuentas",
      "Una divisa",
      "Presupuesto y flujo básicos",
    ],
  },
  {
    id: "pro",
    nombre: "Pro",
    precio: "$99",
    periodo: "al mes",
    destacado: true,
    features: [
      "Todo lo de Free, sin límites",
      "Cuentas ilimitadas",
      "Carteras multi-divisa (tipo de cambio en vivo)",
      "Pronósticos y presupuesto avanzado",
      "Objetivos y análisis histórico",
    ],
  },
  {
    id: "elite",
    nombre: "Elite",
    precio: "$149",
    periodo: "al mes",
    features: [
      "Todo lo de Pro",
      "Perfiles compartidos (pareja / familia)",
      "Automatizaciones y reglas de categorización",
      "Respaldos y exportación a Excel",
      "Soporte prioritario",
    ],
  },
];

export default async function PlanesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div>
      <header className="mb-6 anim-in">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Sparkles size={24} className="text-accent" /> Planes
        </h1>
        <p className="mt-1 text-sm text-muted">
          Elige el plan que se ajuste a ti. El cobro se activará pronto — por ahora puedes
          probar Pro y Elite.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PLANES.map((p) => {
          const actual = user.plan === p.id;
          return (
            <div
              key={p.id}
              className={`flex h-full flex-col rounded-grande border bg-surface p-6 ${
                p.destacado ? "border-accent shadow-reposo" : "border-line"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{p.nombre}</h2>
                {p.destacado && (
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-micro font-medium text-accent">
                    Recomendado
                  </span>
                )}
              </div>
              <div className="mt-2">
                <span className="font-mono text-2xl font-semibold">{p.precio}</span>
                <span className="ml-1 text-sm text-muted">{p.periodo}</span>
              </div>

              <ul className="mt-4 flex flex-col gap-2">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check size={15} className="mt-0.5 shrink-0 text-accent" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-5">
                {actual ? (
                  <div className="rounded-app border border-line px-4 py-2 text-center text-sm font-medium text-muted">
                    Tu plan actual
                  </div>
                ) : (
                  <form action={cambiarPlanAction}>
                    <input type="hidden" name="plan" value={p.id} />
                    <button
                      type="submit"
                      className={`w-full rounded-app px-4 py-2 text-sm font-medium transition-colors active:scale-[0.98] ${
                        p.destacado
                          ? "bg-accent text-accent-fg hover:bg-accent-hover"
                          : "border border-line text-text hover:bg-surface-2"
                      }`}
                    >
                      {p.id === "free" ? "Volver a Free" : `Cambiar a ${p.nombre}`}
                    </button>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
