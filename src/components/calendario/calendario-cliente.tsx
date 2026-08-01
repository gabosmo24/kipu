"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  Bell,
  Timer,
} from "lucide-react";
import type { CalendarItem } from "@/lib/agenda";
import { mxn } from "@/lib/finanzas/dominio";
import { estiloChip } from "@/lib/agenda-ui";
import AgendarForm from "@/components/agenda/agendar-form";
import Modal from "@/components/ui/modal";
import { EstadoVacio, Tarjeta } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { Chip, clasesTonoChip, type ChipTono } from "@/components/ui/chip";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DOW = ["L", "M", "M", "J", "V", "S", "D"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

type Vista = "mes" | "dia" | "lista" | "anio";

const pad = (n: number) => String(n).padStart(2, "0");
// Movimientos: verde/rojo por clase. Agenda: el color que eligió el usuario,
// en línea (puede ser un hex arbitrario).
const tonoDe = (it: CalendarItem): ChipTono =>
  it.kind === "inflow" ? "success" : it.kind === "outflow" ? "danger" : "neutro";
// El color propio del evento; los movimientos van con el tono de la paleta.
const colorDe = (it: CalendarItem) => chipStyle(it)?.color;
// El círculo del ícono toma el mismo tono que el chip, salvo cuando el color lo
// pone el usuario: ahí lo pinta el `style` y no debe llevar clase que compita.
const claseCirculo = (it: CalendarItem) =>
  colorDe(it) ? "" : clasesTonoChip(tonoDe(it));

const chipStyle = (it: CalendarItem) =>
  it.kind === "inflow" || it.kind === "outflow" ? undefined : estiloChip(it.color);

// El tiempo apartado para un pendiente cuenta como agenda: ocupa el día igual
// que un evento.
const esAgendaKind = (k: CalendarItem["kind"]) =>
  k === "evento" || k === "recordatorio" || k === "bloque";

export default function CalendarioCliente({
  items,
  anio,
  hoy,
}: {
  items: CalendarItem[];
  anio: number;
  hoy: string;
}) {
  const router = useRouter();
  const hoyAnio = Number(hoy.slice(0, 4));
  const hoyMes = Number(hoy.slice(5, 7)) - 1;
  const [vista, setVista] = useState<Vista>("mes");
  const [mes, setMes] = useState<number>(anio === hoyAnio ? hoyMes : 0);
  const [diaSel, setDiaSel] = useState<string | null>(anio === hoyAnio ? hoy : null);
  const [agendar, setAgendar] = useState(false);
  const [fechaAgendar, setFechaAgendar] = useState<string | null>(null);

  // Doble clic en un día del mes: abre el pop-up ya con esa fecha.
  function abrirAgendar(fecha?: string) {
    setFechaAgendar(fecha ?? diaSel ?? hoy);
    setAgendar(true);
  }

  const byDay = useMemo(() => {
    const m = new Map<string, CalendarItem[]>();
    for (const it of items) {
      if (!m.has(it.date)) m.set(it.date, []);
      m.get(it.date)!.push(it);
    }
    // Orden del día: primero la agenda (todo el día y luego por hora) y al
    // final los movimientos.
    const esAgenda = esAgendaKind;
    for (const lista of m.values()) {
      lista.sort((a, b) => {
        const ga = esAgenda(a.kind) ? 0 : 1;
        const gb = esAgenda(b.kind) ? 0 : 1;
        if (ga !== gb) return ga - gb;
        return (a.hora ?? "").localeCompare(b.hora ?? "");
      });
    }
    return m;
  }, [items]);

  function irAnio(delta: number) {
    router.push(`/calendario?anio=${anio + delta}`);
  }
  function irHoy() {
    if (anio !== hoyAnio) {
      router.push(`/calendario?anio=${hoyAnio}`);
      return;
    }
    setMes(hoyMes);
    setDiaSel(hoy);
    setVista("mes");
  }

  return (
    <div>
      {/* Controles */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmentado>
          {(["dia", "mes", "anio", "lista"] as Vista[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVista(v)}
              className={`${clasesSegmento(vista === v)} capitalize`}
            >
              {v === "anio" ? "Año" : v}
            </button>
          ))}
        </Segmentado>

        {/* A mano y no con `clasesBoton`: su alto está atado al grupo de
            pestañas de al lado (px-3 py-1 dentro de un p-1), y el tamaño `md`
            del sistema lo dejaría más alto que sus vecinos. */}
        <button
          type="button"
          onClick={irHoy}
          className="rounded-app border border-line px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-accent"
        >
          Hoy
        </button>

        <button
          type="button"
          onClick={() => abrirAgendar()}
          className={clasesBoton()}
        >
          <CalendarPlus size={15} /> Agendar
        </button>

        <div className="ml-auto flex items-center gap-2">
          {vista !== "anio" && (
            <select
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
              className="rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
            >
              {MESES.map((m, i) => (
                <option key={i} value={i}>
                  {m}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => irAnio(-1)} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Año anterior">
              <ChevronLeft size={16} />
            </button>
            <span className="w-12 text-center text-sm font-semibold">{anio}</span>
            <button type="button" onClick={() => irAnio(1)} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Año siguiente">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={agendar}
        onClose={() => setAgendar(false)}
        title="Nuevo en tu agenda"
        icon="agenda"
        wide
      >
        <AgendarForm
          fechaInicial={fechaAgendar ?? diaSel ?? hoy}
          onDone={() => setAgendar(false)}
        />
      </Modal>

      {vista === "mes" && (
        <VistaMes
          anio={anio}
          mes={mes}
          byDay={byDay}
          hoy={hoy}
          diaSel={diaSel}
          onSelect={setDiaSel}
          onAgendar={abrirAgendar}
        />
      )}
      {vista === "dia" && (
        <VistaDia
          fecha={diaSel && diaSel.slice(0, 7) === `${anio}-${pad(mes + 1)}` ? diaSel : `${anio}-${pad(mes + 1)}-01`}
          byDay={byDay}
          hoy={hoy}
          onShift={(f) => {
            setDiaSel(f);
            setMes(Number(f.slice(5, 7)) - 1);
          }}
        />
      )}
      {vista === "lista" && <VistaLista anio={anio} mes={mes} items={items} hoy={hoy} />}
      {vista === "anio" && (
        <VistaAnio
          anio={anio}
          byDay={byDay}
          hoy={hoy}
          onPickDay={(f) => {
            setDiaSel(f);
            setMes(Number(f.slice(5, 7)) - 1);
            setVista("dia");
          }}
          onPickMonth={(mi) => {
            setMes(mi);
            setVista("mes");
          }}
        />
      )}

      <Leyenda />
    </div>
  );
}

function itemsOrdenados(list: CalendarItem[]): CalendarItem[] {
  const orden = (k: CalendarItem["kind"]) => (k === "evento" || k === "bloque" ? 0 : 1);
  return [...list].sort((a, b) => orden(a.kind) - orden(b.kind) || a.label.localeCompare(b.label));
}

function DiaEventos({ fecha, byDay, hoy }: { fecha: string; byDay: Map<string, CalendarItem[]>; hoy: string }) {
  const list = itemsOrdenados(byDay.get(fecha) ?? []);
  const d = new Date(`${fecha}T00:00:00Z`);
  const dia = DIAS[d.getUTCDay()];
  const titulo = `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()].toLowerCase()}`;
  return (
    <Tarjeta>
      <h3 className="mb-2 text-sm font-semibold">
        {fecha === hoy ? "Hoy · " : ""}
        {titulo}
      </h3>
      {list.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted">Nada este día.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {list.map((it, i) => (
            <li key={i} className="flex items-center gap-2 text-sm">
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${claseCirculo(it)}`}
                style={chipStyle(it)}
              >
                {it.kind === "recordatorio" ? (
                  <Bell size={13} />
                ) : it.kind === "bloque" ? (
                  <Timer size={13} />
                ) : it.kind === "evento" ? (
                  <CalendarClock size={13} />
                ) : it.kind === "inflow" ? (
                  <ArrowDownLeft size={13} />
                ) : (
                  <ArrowUpRight size={13} />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              {it.amount != null && (
                <span className={`shrink-0 font-mono text-xs ${it.kind === "inflow" ? "text-success" : "text-danger"}`}>
                  {it.kind === "inflow" ? "+" : "−"}
                  {mxn(it.amount)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}

function VistaMes({
  anio,
  mes,
  byDay,
  hoy,
  diaSel,
  onSelect,
  onAgendar,
}: {
  anio: number;
  mes: number;
  byDay: Map<string, CalendarItem[]>;
  hoy: string;
  diaSel: string | null;
  onSelect: (f: string) => void;
  /** Doble clic en el día: abrir el pop-up de agendar con esa fecha. */
  onAgendar: (f: string) => void;
}) {
  const firstWeekday = (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const celdas = Math.ceil((firstWeekday + dias) / 7) * 7;
  // La rejilla se completa con los días del mes anterior y del siguiente, en
  // gris, para que no se vea cortada.
  const fechaDeCelda = (dn: number) => {
    const d = new Date(Date.UTC(anio, mes, dn));
    return d.toISOString().slice(0, 10);
  };

  return (
    <div>
      <div className="grid grid-cols-7 gap-1">
        {DOW.map((d, i) => (
          <div key={i} className="pb-1 text-center text-micro font-medium text-muted">
            {d}
          </div>
        ))}
        {Array.from({ length: celdas }).map((_, idx) => {
          const dn = idx - firstWeekday + 1;
          const enMes = dn >= 1 && dn <= dias;
          const fecha = fechaDeCelda(dn);
          const numero = Number(fecha.slice(8, 10));
          const list = byDay.get(fecha) ?? [];
          const esHoy = fecha === hoy;
          const sel = fecha === diaSel;
          // Con algo registrado (evento, recordatorio o movimiento) el día se
          // marca con el color del botón de Agendar. Prioridad del borde:
          // seleccionado > con algo > hoy (gris más oscuro) > normal.
          const tiene = list.length > 0;
          // El borde marca el contenido: acento si hay algo, gris más oscuro si
          // es hoy y no hay nada. La selección se ve con el anillo, así el
          // borde no pierde su significado.
          const borde = tiene
            ? enMes
              ? "border-accent/60"
              : "border-accent/40"
            : esHoy
              ? "border-muted/60"
              : enMes
                ? "border-line"
                : "border-line/60";
          const anillo = sel ? "ring-1 ring-accent" : "";
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(fecha)}
              onDoubleClick={() => onAgendar(fecha)}
              title="Doble clic para agendar"
              className={`flex min-h-[100px] select-none flex-col rounded-app border p-1.5 text-left transition-colors ${
                enMes ? "bg-surface hover:border-accent" : "bg-surface-2/40 opacity-60 hover:opacity-100"
              } ${borde} ${anillo}`}
            >
              {/* El número queda fijo arriba; las pastillas viven abajo. */}
              <span
                className={`shrink-0 self-start text-micro leading-none ${
                  esHoy ? "font-semibold text-accent" : "text-muted"
                }`}
              >
                {numero}
              </span>
              <div className="mt-1.5 flex w-full min-h-0 flex-1 flex-col items-start gap-0.5 overflow-hidden">
                {list.slice(0, 2).map((it, i) => (
                  <Chip
                    key={i}
                    tono={tonoDe(it)}
                    color={colorDe(it)}
                    className={`max-w-full truncate ${enMes ? "" : "opacity-70"}`}
                  >
                    <span className="truncate" title={it.label}>
                      {it.label}
                    </span>
                  </Chip>
                ))}
                {list.length > 2 && (
                  <Chip>
                    +{list.length - 2}
                  </Chip>
                )}
              </div>
            </button>
          );
        })}
      </div>
      {/* El detalle del día va abajo, a todo lo ancho de la rejilla. */}
      {diaSel && (
        <div className="mt-4">
          <DiaEventos fecha={diaSel} byDay={byDay} hoy={hoy} />
        </div>
      )}
    </div>
  );
}

function VistaDia({
  fecha,
  byDay,
  hoy,
  onShift,
}: {
  fecha: string;
  byDay: Map<string, CalendarItem[]>;
  hoy: string;
  onShift: (f: string) => void;
}) {
  const shift = (delta: number) => {
    const d = new Date(`${fecha}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    onShift(d.toISOString().slice(0, 10));
  };
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Día anterior">
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-semibold">Día</span>
        <button type="button" onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded-app border border-line hover:bg-surface-2" aria-label="Día siguiente">
          <ChevronRight size={16} />
        </button>
      </div>
      <DiaEventos fecha={fecha} byDay={byDay} hoy={hoy} />
    </div>
  );
}

function VistaLista({ anio, mes, items, hoy }: { anio: number; mes: number; items: CalendarItem[]; hoy: string }) {
  const prefijo = `${anio}-${pad(mes + 1)}`;
  const delMes = items.filter((it) => it.date.slice(0, 7) === prefijo);
  const groups: Array<{ date: string; items: CalendarItem[] }> = [];
  for (const it of [...delMes].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = groups[groups.length - 1];
    if (last && last.date === it.date) last.items.push(it);
    else groups.push({ date: it.date, items: [it] });
  }
  if (groups.length === 0) {
    return <EstadoVacio>Sin nada este mes.</EstadoVacio>;
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {groups.map((g) => (
        <DiaEventos key={g.date} fecha={g.date} byDay={new Map([[g.date, g.items]])} hoy={hoy} />
      ))}
    </div>
  );
}

function VistaAnio({
  anio,
  byDay,
  hoy,
  onPickDay,
  onPickMonth,
}: {
  anio: number;
  byDay: Map<string, CalendarItem[]>;
  hoy: string;
  onPickDay: (f: string) => void;
  onPickMonth: (mi: number) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {MESES_C.map((mc, mi) => {
        const firstWeekday = (new Date(Date.UTC(anio, mi, 1)).getUTCDay() + 6) % 7;
        const dias = new Date(Date.UTC(anio, mi + 1, 0)).getUTCDate();
        const celdas = Math.ceil((firstWeekday + dias) / 7) * 7;
        return (
          <Tarjeta key={mi} padding="sm">
            <button type="button" onClick={() => onPickMonth(mi)} className="mb-2 text-sm font-semibold capitalize hover:text-accent">
              {MESES[mi]}
            </button>
            <div className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: celdas }).map((_, idx) => {
                const dn = idx - firstWeekday + 1;
                const enMes = dn >= 1 && dn <= dias;
                const fecha = `${anio}-${pad(mi + 1)}-${pad(dn)}`;
                const tiene = enMes && byDay.has(fecha);
                const esHoy = fecha === hoy;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!enMes}
                    onClick={() => enMes && onPickDay(fecha)}
                    className={`grid aspect-square place-items-center rounded-chip text-micro ${
                      esHoy ? "bg-accent font-semibold text-accent-fg" : tiene ? "bg-accent-soft text-accent" : enMes ? "text-muted hover:bg-surface-2" : ""
                    }`}
                  >
                    {enMes ? dn : ""}
                  </button>
                );
              })}
            </div>
          </Tarjeta>
        );
      })}
    </div>
  );
}

function Leyenda() {
  return (
    <div className="mt-4 flex gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> Eventos</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Recordatorios</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-success" /> Ingresos</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-danger" /> Egresos</span>
    </div>
  );
}
