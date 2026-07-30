import Link from "next/link";
import { Bell } from "lucide-react";
import {
  getAlertas,
  conteoPorTipo,
  generarAlertas,
  TIPOS_ALERTA,
  ES_TIPO,
  type TipoAlerta,
} from "@/lib/alertas";
import { getCurrentUserId } from "@/lib/session";
import { todayMx } from "@/lib/finanzas/dominio";
import AlertaItem from "@/components/alertas/alerta-item";
import MarcarTodas from "@/components/alertas/marcar-todas";

export const dynamic = "force-dynamic";

// Recientes = hoy y ayer. Se separan del resto porque es lo que uno viene a
// ver al entrar; lo demás queda abajo pero sigue estando.
function masDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function AlertasPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const sp = await searchParams;
  const tipo = ES_TIPO.has(sp.tipo ?? "") ? (sp.tipo as TipoAlerta) : undefined;

  const uid = await getCurrentUserId();
  if (uid) await generarAlertas(uid);

  const [alertas, conteos] = await Promise.all([getAlertas(tipo), conteoPorTipo()]);
  const hoy = todayMx();

  const ayer = masDias(hoy, -1);
  const recientes = alertas.filter((a) => a.ocurre_en.slice(0, 10) >= ayer);
  const antiguas = alertas.filter((a) => a.ocurre_en.slice(0, 10) < ayer);
  const sinLeer = alertas.filter((a) => !a.leida).length;

  const total = [...conteos.values()].reduce((s, c) => s + c.total, 0);
  const href = (t?: string) => (t ? `/alertas?tipo=${t}` : "/alertas");

  return (
    <div className="w-full">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 anim-in">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Bell size={24} className="text-accent" /> Alertas
          </h1>
          <p className="mt-1 text-sm text-muted">
            {sinLeer === 0
              ? "Todo al día, nada sin leer."
              : `${sinLeer} sin leer de ${alertas.length}.`}
          </p>
        </div>
        {sinLeer > 0 && <MarcarTodas tipo={tipo} />}
      </header>

      {/* Filtro por tipo */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href={href()}
          className={`rounded-full border px-3 py-1 text-sm transition-colors ${
            !tipo ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
          }`}
        >
          Todas {total > 0 && <span className="text-xs opacity-70">{total}</span>}
        </Link>
        {TIPOS_ALERTA.map((t) => {
          const c = conteos.get(t.key);
          if (!c) return null;
          const activo = tipo === t.key;
          return (
            <Link
              key={t.key}
              href={href(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
                activo ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-text"
              }`}
            >
              {t.label}
              <span className="text-xs opacity-70">{c.total}</span>
              {c.noLeidas > 0 && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
            </Link>
          );
        })}
      </div>

      {alertas.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          {tipo
            ? "Nada de este tipo por ahora."
            : "Sin alertas todavía. Aquí van a aparecer los avisos de tu agenda, tus pagos y lo que venza."}
        </p>
      ) : (
        <div className="space-y-6">
          {recientes.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Recientes
              </h2>
              <ul className="flex flex-col gap-2">
                {recientes.map((a) => (
                  <AlertaItem key={a.id} alerta={a} hoy={hoy} ayer={ayer} />
                ))}
              </ul>
            </section>
          )}
          {antiguas.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Antes
              </h2>
              <ul className="flex flex-col gap-2">
                {antiguas.map((a) => (
                  <AlertaItem key={a.id} alerta={a} hoy={hoy} ayer={ayer} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
