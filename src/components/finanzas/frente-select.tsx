"use client";

import { useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import {
  guardarFrenteAction,
  eliminarFrenteAction,
  type FrenteState,
} from "@/app/finanzas/actions";
import { useConfirm } from "@/components/ui/confirm";

export type Frente = { key: string; label: string; propio?: boolean };

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

/** Selector de frente: Personal, Empresa, los propios y "Personalizar…" para
 *  crear uno nuevo. Los propios se pueden renombrar o borrar. */
export default function FrenteSelect({
  frentes,
  defaultValue = "personal",
  name = "entity",
  label = "Frente",
}: {
  frentes: Frente[];
  defaultValue?: string;
  name?: string;
  label?: string;
}) {
  const [valor, setValor] = useState(defaultValue);
  const [modo, setModo] = useState<"none" | "nuevo" | "editar">("none");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  const actual = frentes.find((f) => f.key === valor);
  const esPropio = !!actual?.propio;

  function guardar() {
    const nombre = texto.trim();
    if (!nombre) return;
    const fd = new FormData();
    fd.set("label", nombre);
    if (modo === "editar" && actual) fd.set("key", actual.key);
    startTransition(async () => {
      const res: FrenteState = await guardarFrenteAction({ ok: false, errors: [] }, fd);
      if (res.ok) {
        if (res.key) setValor(res.key);
        setTexto("");
        setModo("none");
        setError(null);
      } else setError(res.errors.join("; "));
    });
  }

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted">{label}</label>
      <input type="hidden" name={name} value={valor} />

      {modo === "none" ? (
        <div className="flex items-center gap-1.5">
          <select
            value={valor}
            onChange={(e) => {
              if (e.target.value === "__nuevo") {
                setTexto("");
                setModo("nuevo");
                return;
              }
              setValor(e.target.value);
            }}
            className={inputCls}
          >
            {frentes.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
            <option value="__nuevo">Personalizar…</option>
          </select>
          {esPropio && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTexto(actual!.label);
                  setModo("editar");
                }}
                className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
                aria-label={`Editar ${actual!.label}`}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmar({
                    mensaje: `¿Borrar el frente "${actual!.label}"? Las cuentas que lo usan pasan a Personal.`,
                    peligro: true,
                    confirmLabel: "Borrar",
                    onConfirm: () =>
                      startTransition(async () => {
                        await eliminarFrenteAction(actual!.key);
                        setValor("personal");
                      }),
                  })
                }
                className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
                aria-label={`Borrar ${actual!.label}`}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                guardar();
              }
              if (e.key === "Escape") setModo("none");
            }}
            placeholder={modo === "editar" ? "Nuevo nombre" : "Nombre del frente"}
            className={inputCls}
          />
          <button
            type="button"
            onClick={guardar}
            disabled={pending}
            className="shrink-0 text-accent transition-opacity hover:opacity-80 disabled:opacity-50"
            aria-label="Guardar frente"
          >
            <Check size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setModo("none");
              setError(null);
            }}
            className="shrink-0 text-muted transition-colors hover:text-text"
            aria-label="Cancelar"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-1 text-micro text-danger">{error}</p>}
    </div>
  );
}
