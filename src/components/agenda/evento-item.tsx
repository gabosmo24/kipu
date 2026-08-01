"use client";

import { useState, useTransition } from "react";
import { Bell, Clock, MapPin, Pencil, Repeat, Trash2 } from "lucide-react";
import type { AgendaEvento } from "@/lib/agenda";
import { diaYMes } from "@/lib/finanzas/dominio";
import { borrarEventoAction, omitirOcurrenciaAction } from "@/app/agenda/actions";
import {
  estiloPunto,
  etiquetaAlerta,
  etiquetaColor,
  etiquetaRepeticion,
} from "@/lib/agenda-ui";
import { useConfirm } from "@/components/ui/confirm";
import Modal from "@/components/ui/modal";
import AgendarForm from "./agendar-form";

export default function EventoItem({ evento }: { evento: AgendaEvento }) {
  const [pending, startTransition] = useTransition();
  const [editar, setEditar] = useState(false);
  const confirmar = useConfirm();
  const esRecordatorio = evento.tipo === "recordatorio";

  const horario = evento.todo_el_dia
    ? "Todo el día"
    : evento.hora
      ? evento.hora_fin
        ? `${evento.hora}–${evento.hora_fin}`
        : evento.hora
      : null;
  const seRepite = evento.repetir_tipo !== "no";
  const repeticion = etiquetaRepeticion(
    evento.repetir_tipo,
    evento.repetir_cada,
    evento.repetir_dias,
    evento.repetir_hasta
  );

  // En una serie hay dos formas de borrar: este día o todos.
  function pedirBorrar() {
    confirmar({
      titulo: seRepite ? "Borrar repetición" : undefined,
      mensaje: seRepite
        ? `“${evento.titulo}” se repite. ¿Quitas solo el ${diaYMes(evento.fecha)} o toda la serie?`
        : `¿Borrar "${evento.titulo}" de tu agenda?`,
      peligro: true,
      confirmLabel: seRepite ? "Toda la serie" : "Borrar",
      alterno: seRepite
        ? {
            label: `Solo el ${diaYMes(evento.fecha)}`,
            onClick: () =>
              startTransition(() => omitirOcurrenciaAction(evento.id, evento.fecha)),
          }
        : undefined,
      onConfirm: () => startTransition(() => borrarEventoAction(evento.id)),
    });
  }

  return (
    <li
      className={`group flex items-start gap-3 rounded-app border border-line bg-surface px-3 py-2.5 ${
        pending ? "opacity-50" : ""
      }`}
    >
      <span
        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
        style={estiloPunto(evento.color)}
        title={etiquetaColor(evento.color)}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{evento.titulo}</span>
          {esRecordatorio && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-1.5 py-0.5 text-micro font-medium text-muted">
              <Bell size={10} /> Recordatorio
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
          {horario && (
            <span className="flex items-center gap-1">
              <Clock size={12} /> {horario}
            </span>
          )}
          {evento.proyecto_nombre && (
            <span className="flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: evento.proyecto_color ?? "var(--accent)" }}
              />
              {evento.proyecto_nombre}
            </span>
          )}
          {evento.lugar && (
            <span className="flex items-center gap-1">
              <MapPin size={12} /> {evento.lugar}
            </span>
          )}
          {evento.alerta_minutos != null && (
            <span className="flex items-center gap-1">
              <Bell size={12} /> {etiquetaAlerta(evento.alerta_minutos)}
            </span>
          )}
          {repeticion && (
            <span className="flex items-center gap-1">
              <Repeat size={12} /> {repeticion}
            </span>
          )}
        </div>
        {evento.notas && (
          <p className="mt-1 line-clamp-2 text-xs text-muted">{evento.notas}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setEditar(true)}
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-accent hover:opacity-100 group-hover:opacity-100"
        aria-label="Editar"
      >
        <Pencil size={15} />
      </button>
      <button
        type="button"
        onClick={pedirBorrar}
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Borrar"
      >
        <Trash2 size={15} />
      </button>

      <Modal
        open={editar}
        onClose={() => setEditar(false)}
        title={
          seRepite
            ? "Editar la serie"
            : esRecordatorio
              ? "Editar recordatorio"
              : "Editar evento"
        }
        icon="editar"
        wide
      >
        <AgendarForm evento={evento} onDone={() => setEditar(false)} />
      </Modal>
    </li>
  );
}
