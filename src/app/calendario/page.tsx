import { CalendarDays } from "lucide-react";
import { getCalendarItemsAnio } from "@/lib/agenda";
import { todayMx } from "@/lib/finanzas/dominio";
import CalendarioCliente from "@/components/calendario/calendario-cliente";
import PageHead from "@/components/ui/page-head";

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
    <div className="w-full">
      <PageHead
        icon={CalendarDays}
        title="Calendario"
        sub="Agenda y movimientos, por día, mes o año."
      />
      <CalendarioCliente items={items} anio={anio} hoy={hoy} />
    </div>
  );
}
