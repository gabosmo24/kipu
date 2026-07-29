import { CalendarDays } from "lucide-react";
import { getCalendarItemsAnio } from "@/lib/agenda";
import { todayMx } from "@/lib/finanzas/dominio";
import CalendarioCliente from "@/components/calendario/calendario-cliente";

export const dynamic = "force-dynamic";

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string }>;
}) {
  const sp = await searchParams;
  const hoy = todayMx();
  const anio = /^\d{4}$/.test(sp.anio ?? "") ? Number(sp.anio) : Number(hoy.slice(0, 4));
  const items = await getCalendarItemsAnio(anio);

  return (
    <div className="max-w-5xl">
      <header className="mb-6 anim-in">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <CalendarDays size={24} className="text-accent" /> Calendario
        </h1>
        <p className="mt-1 text-sm text-muted">Agenda y movimientos, por día, mes o año.</p>
      </header>
      <CalendarioCliente items={items} anio={anio} hoy={hoy} />
    </div>
  );
}
