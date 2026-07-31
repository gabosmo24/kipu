"use client";

import { useRef, useState, useTransition } from "react";
import { Palette, Plus, RotateCcw } from "lucide-react";
import { guardarEstiloTarjetaAction } from "@/app/finanzas/actions";
import {
  ESTILOS,
  esOscuro,
  aclarar,
  fondoTarjeta,
  resolverEstilo,
  type EstiloTarjeta,
} from "@/lib/finanzas/tarjeta-estilos";
import Modal from "@/components/ui/modal";

/**
 * Botón de paleta para cambiar el degradado de una tarjeta.
 *
 * Los cinco de fábrica más un personalizado de dos tonos. No se aceptan tonos
 * oscuros: el contenido va en oscuro encima del plástico, así que un fondo
 * oscuro lo dejaría ilegible. En vez de rechazarlos se aclaran, y se avisa.
 */
export default function EstiloTarjeta({
  accountId,
  kind,
  colorA,
  colorB,
}: {
  accountId: string;
  kind: string;
  colorA: string | null;
  colorB: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const actual = resolverEstilo(kind, colorA, colorB);
  const [propio, setPropio] = useState<EstiloTarjeta>(actual);
  const refA = useRef<HTMLInputElement>(null);
  const refB = useRef<HTMLInputElement>(null);

  const esPreset = (e: EstiloTarjeta) =>
    ESTILOS.some((p) => p.a === e.a && p.b === e.b);
  const personalizado = !esPreset(propio);
  const seAclaro = esOscuro(propio.a) || esOscuro(propio.b);
  const guardado = resolverEstilo(kind, colorA, colorB);
  const hayCambios = propio.a !== guardado.a || propio.b !== guardado.b;

  function aplicar(a: string | null, b: string | null) {
    startTransition(async () => {
      await guardarEstiloTarjetaAction(accountId, a, b);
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
          setOpen(true);
        }}
        aria-label="Cambiar color de la tarjeta"
        title="Cambiar color"
        className="pointer-events-auto grid h-7 w-7 place-items-center rounded-full text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900"
      >
        <Palette size={14} />
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Color de la tarjeta" icon="tarjeta">
        <div className="space-y-4">
          {/* Vista previa: lo que se va a ver. */}
          <div
            className="h-24 rounded-xl shadow-md ring-1 ring-black/5"
            style={{ background: fondoTarjeta(propio) }}
          />

          <div>
            <p className="mb-2 text-xs font-medium text-muted">De fábrica</p>
            <div className="flex flex-wrap items-center gap-2">
              {ESTILOS.map((e) => {
                // Se marca contra la vista previa, no contra lo guardado: así
                // se ve cuál está elegido antes de confirmar.
                const activo = propio.a === e.a && propio.b === e.b;
                return (
                  <button
                    key={e.key}
                    type="button"
                    onClick={() => setPropio({ a: e.a, b: e.b })}
                    disabled={pending}
                    title={e.label}
                    aria-label={e.label}
                    aria-pressed={activo}
                    style={{ background: fondoTarjeta(e) }}
                    className={`h-9 w-14 rounded-lg shadow-sm ring-1 ring-black/5 transition-transform hover:scale-105 disabled:opacity-50 ${
                      activo ? "outline outline-2 outline-offset-2 outline-accent" : ""
                    }`}
                  />
                );
              })}

              {/* El + abre los dos selectores del sistema. */}
              <button
                type="button"
                onClick={() => refA.current?.click()}
                disabled={pending}
                title="Personalizado"
                aria-label="Color personalizado"
                aria-pressed={personalizado}
                className={`grid h-9 w-14 place-items-center rounded-lg border border-dashed border-line text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50 ${
                  personalizado ? "outline outline-2 outline-offset-2 outline-accent" : ""
                }`}
              >
                <Plus size={15} />
              </button>
            </div>
          </div>

          {/* Los dos tonos del personalizado. */}
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Personalizado (dos tonos)</p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  ref={refA}
                  type="color"
                  value={propio.a}
                  onChange={(e) => setPropio((p) => ({ ...p, a: e.target.value }))}
                  className="h-8 w-12 cursor-pointer rounded border border-line bg-surface"
                />
                Desde
              </label>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  ref={refB}
                  type="color"
                  value={propio.b}
                  onChange={(e) => setPropio((p) => ({ ...p, b: e.target.value }))}
                  className="h-8 w-12 cursor-pointer rounded border border-line bg-surface"
                />
                Hasta
              </label>
            </div>
            {seAclaro && (
              <p className="mt-2 text-[11px] leading-snug text-warning">
                Los tonos oscuros se aclaran al guardar: el nombre y el saldo van encima
                de la tarjeta y tienen que leerse.
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => aplicar(null, null)}
              disabled={pending}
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
              onClick={() => aplicar(aclarar(propio.a), aclarar(propio.b))}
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
