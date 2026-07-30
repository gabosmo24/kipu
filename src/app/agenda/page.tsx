import { NotebookPen } from "lucide-react";
import { getProximosEventos, type AgendaEvento } from "@/lib/agenda";
import { todayMx } from "@/lib/finanzas/dominio";
import AgendarForm from "@/components/agenda/agendar-form";
import EventoItem from "@/components/agenda/evento-item";
import BotonModal from "@/components/ui/boton-modal";

export const dynamic = "force-dynamic";

function fechaLabel(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const d = new Date(`${iso}T00:00:00Z`);
  return `${dias[d.getUTCDay()]} ${d.getUTCDate()} de ${meses[d.getUTCMonth()]}`;
}

export default async function AgendaPage() {
  const eventos = await getProximosEventos();
  const today = todayMx();

  const groups: Array<{ date: string; items: AgendaEvento[] }> = [];
  for (const e of eventos) {
    const last = groups[groups.length - 1];
    if (last && last.date === e.fecha) last.items.push(e);
    else groups.push({ date: e.fecha, items: [e] });
  }

  return (
    <div className="w-full">
      <header className="mb-6 flex items-center justify-between gap-3 anim-in">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <NotebookPen size={24} className="text-accent" /> Agenda
          </h1>
          <p className="mt-1 text-sm text-muted">Tus eventos y recordatorios próximos.</p>
        </div>
        <BotonModal label="Agendar" title="Nuevo en tu agenda" icon="agenda" wide>
          <AgendarForm />
        </BotonModal>
      </header>

      {groups.length === 0 ? (
        <p className="rounded-app border border-dashed border-line px-4 py-12 text-center text-sm text-muted">
          Nada agendado. Crea tu primer evento o recordatorio con “Agendar”.
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.date}>
              <h2 className={`mb-2 text-xs font-semibold capitalize ${g.date === today ? "text-accent" : "text-muted"}`}>
                {fechaLabel(g.date, today)}
              </h2>
              <ul className="flex flex-col gap-2">
                {g.items.map((e) => (
                  <EventoItem key={`${e.id}-${e.fecha}`} evento={e} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
