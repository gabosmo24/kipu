"use client";

import { useState, useTransition } from "react";
import { Palette, RotateCcw } from "lucide-react";
import { guardarEstiloTarjetaAction } from "@/app/finanzas/actions";
import {
  ESTILOS,
  esOscuro,
  aclarar,
  fondoTarjeta,
  reflejoTarjeta,
  resolverEstilo,
  type EstiloTarjeta,
} from "@/lib/finanzas/tarjeta-estilos";
import Modal from "@/components/ui/modal";

/**
 * Botón de paleta para cambiar el aspecto de una tarjeta: los dos tonos del
 * degradado y si lleva acabado metálico.
 *
 * Nada se guarda mientras se elige —todo va a la vista previa— y "Guardar" es
 * lo único que escribe. No se aceptan tonos oscuros: el contenido va en oscuro
 * encima del plástico, así que un fondo oscuro lo dejaría ilegible. En vez de
 * rechazarlos se aclaran, y se avisa.
 */
export default function EstiloTarjeta({
  accountId,
  kind,
  colorA,
  colorB,
  metalico,
}: {
  accountId: string;
  kind: string;
  colorA: string | null;
  colorB: string | null;
  metalico: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const guardado = resolverEstilo(kind, colorA, colorB);
  const [propio, setPropio] = useState<EstiloTarjeta>(guardado);
  const [metal, setMetal] = useState(metalico);
  // "Color por defecto" también es una elección a confirmar: se marca aquí y
  // se escribe (como NULL) hasta Guardar, igual que cualquier otro color.
  const [porDefecto, setPorDefecto] = useState(colorA == null || colorB == null);

  const seAclaro = esOscuro(propio.a) || esOscuro(propio.b);
  const eraPorDefecto = colorA == null || colorB == null;
  const hayCambios =
    metal !== metalico ||
    porDefecto !== eraPorDefecto ||
    (!porDefecto && (propio.a !== guardado.a || propio.b !== guardado.b));

  function elegir(e: EstiloTarjeta) {
    setPropio(e);
    setPorDefecto(false);
  }

  function guardar() {
    const [a, b] = porDefecto ? [null, null] : [aclarar(propio.a), aclarar(propio.b)];
    startTransition(async () => {
      await guardarEstiloTarjetaAction(accountId, a, b, metal);
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          // Se arranca siempre desde lo guardado: si se canceló antes, no debe
          // reaparecer la elección a medias.
          setPropio(resolverEstilo(kind, colorA, colorB));
          setMetal(metalico);
          setPorDefecto(eraPorDefecto);
          setOpen(true);
        }}
        aria-label="Cambiar color de la tarjeta"
        title="Cambiar color"
        className="area-toque pointer-events-auto grid h-7 w-7 place-items-center rounded-full text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900"
      >
        <Palette size={14} />
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Color de la tarjeta" icon="tarjeta">
        <div className="space-y-4">
          {/* Vista previa: mismo degradado y mismos reflejos que la tarjeta, de
              modo que lo que se ve aquí es lo que va a quedar. */}
          <div
            className="relative h-24 overflow-hidden rounded-panel shadow-flotante ring-1 ring-black/5"
            style={{ background: fondoTarjeta(propio) }}
          >
            <span
              aria-hidden
              className="absolute inset-0"
              style={{ background: reflejoTarjeta(metal) }}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted">De fábrica</p>
            <div className="flex flex-wrap items-center gap-2">
              {ESTILOS.map((e) => {
                // Se marca contra la vista previa, no contra lo guardado: así
                // se ve cuál está elegido antes de confirmar.
                const activo = !porDefecto && propio.a === e.a && propio.b === e.b;
                return (
                  <button
                    key={e.key}
                    type="button"
                    onClick={() => elegir({ a: e.a, b: e.b })}
                    disabled={pending}
                    title={e.label}
                    aria-label={e.label}
                    aria-pressed={activo}
                    style={{ background: fondoTarjeta(e) }}
                    className={`h-9 w-14 rounded-app ring-1 ring-black/5 transition-transform hover:scale-105 disabled:opacity-50 ${
                      activo ? "outline outline-2 outline-offset-2 outline-accent" : ""
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Los dos tonos del personalizado. */}
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Personalizado (dos tonos)</p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="color"
                  value={propio.a}
                  onChange={(e) => elegir({ ...propio, a: e.target.value })}
                  className="h-8 w-12 cursor-pointer rounded-chip border border-line bg-surface"
                />
                Color 1
              </label>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="color"
                  value={propio.b}
                  onChange={(e) => elegir({ ...propio, b: e.target.value })}
                  className="h-8 w-12 cursor-pointer rounded-chip border border-line bg-surface"
                />
                Color 2
              </label>
            </div>
            {seAclaro && (
              <p className="mt-2 text-micro leading-snug text-warning">
                Los tonos oscuros se aclaran al guardar: el nombre y el saldo van encima
                de la tarjeta y tienen que leerse.
              </p>
            )}
          </div>

          <label className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              checked={metal}
              onChange={(e) => setMetal(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span>
              <span className="font-medium">Efecto metálico</span>
              <span className="block text-micro text-muted">
                La línea de luz que cruza la tarjeta y el destello al pasar el cursor.
                Sin él queda como plástico mate.
              </span>
            </span>
          </label>

          <div className="flex items-center gap-3 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => {
                setPorDefecto(true);
                setPropio(resolverEstilo(kind, null, null));
              }}
              disabled={pending || porDefecto}
              className="flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-text disabled:opacity-50"
            >
              <RotateCcw size={12} /> Color por defecto
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ml-auto rounded-app px-3 py-1.5 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={guardar}
              disabled={pending || !hayCambios}
              className="rounded-app bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {pending ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
