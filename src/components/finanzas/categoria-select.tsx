"use client";

import { useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import {
  agregarCategoriaAction,
  eliminarCategoriaAction,
  renombrarCategoriaAction,
  type CategoriaState,
} from "@/app/finanzas/presupuesto/actions";
import { useConfirm } from "@/components/ui/confirm";
import { useCategorias } from "./categorias-context";

const inputCls =
  "w-full rounded-app border border-line bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent";

/** Selector de categoría con "Personalizar…" para crear una nueva al vuelo.
 *  Las propias se pueden renombrar o borrar, igual que los frentes. */
export default function CategoriaSelect({
  tone,
  name = "category",
  defaultValue = "",
  grupoNuevas,
  placeholder = "Categoría (auto)",
  onChange,
}: {
  tone: "in" | "out";
  name?: string;
  defaultValue?: string;
  /** Grupo donde caen las categorías nuevas (ingresos / variables / …). */
  grupoNuevas?: string;
  placeholder?: string;
  onChange?: (key: string) => void;
}) {
  const catalogo = useCategorias();
  const [valor, setValor] = useState(defaultValue);
  const [modo, setModo] = useState<"none" | "nueva" | "editar">("none");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();

  const opciones = catalogo.filter((c) => c.tone === tone && c.key !== "traspaso");
  const actual = opciones.find((c) => c.key === valor);
  const grupo = grupoNuevas ?? (tone === "in" ? "ingresos" : "variables");

  function elegir(key: string) {
    setValor(key);
    onChange?.(key);
  }

  function guardar() {
    const label = texto.trim();
    if (!label) return;
    const fd = new FormData();
    fd.set("label", label);
    startTransition(async () => {
      let res: CategoriaState;
      if (modo === "editar" && actual) {
        fd.set("key", actual.key);
        res = await renombrarCategoriaAction({ ok: false, errors: [] }, fd);
      } else {
        fd.set("grupo", grupo);
        fd.set("tone", tone);
        res = await agregarCategoriaAction({ ok: false, errors: [] }, fd);
        if (res.ok) elegir(slug(label));
      }
      if (res.ok) {
        setTexto("");
        setModo("none");
        setError(null);
      } else setError(res.errors.join("; "));
    });
  }

  if (modo !== "none") {
    return (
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
          placeholder={modo === "editar" ? "Nuevo nombre" : "Nombre de la categoría"}
          className={inputCls}
        />
        <button
          type="button"
          onClick={guardar}
          disabled={pending}
          className="shrink-0 text-accent transition-opacity hover:opacity-80 disabled:opacity-50"
          aria-label="Guardar categoría"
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
        {error && <span role="alert" className="text-micro text-danger">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <input type="hidden" name={name} value={valor} />
      <select
        value={valor}
        onChange={(e) => {
          if (e.target.value === "__nueva") {
            setTexto("");
            setModo("nueva");
            return;
          }
          elegir(e.target.value);
        }}
        className={inputCls}
      >
        <option value="">{placeholder}</option>
        {opciones.map((c) => (
          <option key={c.key} value={c.key}>
            {c.label}
          </option>
        ))}
        <option value="__nueva">Personalizar…</option>
      </select>
      {actual?.propia && (
        <>
          <button
            type="button"
            onClick={() => {
              setTexto(actual.label);
              setModo("editar");
            }}
            className="area-toque shrink-0 text-muted transition-colors hover:text-accent"
            aria-label={`Editar ${actual.label}`}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() =>
              confirmar({
                mensaje: `¿Quitar la categoría "${actual.label}"? Los movimientos que ya la usan la conservan.`,
                peligro: true,
                confirmLabel: "Quitar",
                onConfirm: () =>
                  startTransition(async () => {
                    await eliminarCategoriaAction(actual.key);
                    elegir("");
                  }),
              })
            }
            className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
            aria-label={`Quitar ${actual.label}`}
          >
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
  );
}

/** Mismo slug que el server action, para preseleccionar la recién creada. */
function slug(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
