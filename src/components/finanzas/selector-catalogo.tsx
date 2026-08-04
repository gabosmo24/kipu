"use client";

import { useId, useState, useTransition } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm";
import { campoCls, etiquetaCls } from "@/components/ui/campo";

export type OpcionCatalogo = { key: string; label: string; propia?: boolean };

/**
 * Un `<select>` cuyo catálogo el usuario puede ampliar sin salir del
 * formulario: "Personalizar…" abre un campo, y lo que uno mismo creó se puede
 * renombrar o borrar.
 *
 * Categorías y frentes eran este mismo componente escrito dos veces —el mismo
 * cuádruple de estado (valor / modo / texto / error), el mismo campo en línea,
 * los mismos botones de confirmar y cancelar—, 347 líneas para un solo widget.
 * Lo que de verdad cambiaba era el catálogo y a qué acción llamar.
 */
export default function SelectorCatalogo({
  opciones,
  valor,
  onValor,
  name,
  label,
  placeholder,
  nombreCosa,
  onGuardar,
  borrar,
}: {
  opciones: OpcionCatalogo[];
  valor: string;
  onValor: (key: string) => void;
  /** Campo oculto que viaja en el formulario. */
  name: string;
  /** Etiqueta visible. Sin ella el selector va suelto, dentro de una fila. */
  label?: string;
  /** Primera opción, cuando se permite no elegir nada. */
  placeholder?: string;
  /** Cómo se llama esto en los textos: "la categoría", "el frente". */
  nombreCosa: string;
  /** Crea o renombra. Devuelve la clave elegida si aplica. */
  onGuardar: (
    texto: string,
    modo: "nueva" | "editar",
    actual: OpcionCatalogo | undefined
  ) => Promise<{ ok: boolean; errors: string[]; key?: string }>;
  /** Qué decir y qué hacer al borrar una propia. */
  borrar: (actual: OpcionCatalogo) => {
    mensaje: string;
    confirmLabel: string;
    ejecutar: () => Promise<void>;
  };
}) {
  const [modo, setModo] = useState<"none" | "nueva" | "editar">("none");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmar = useConfirm();
  const idCampo = useId();
  const errorId = useId();

  const actual = opciones.find((o) => o.key === valor);

  function guardar() {
    const limpio = texto.trim();
    if (!limpio || modo === "none") return;
    startTransition(async () => {
      const res = await onGuardar(limpio, modo, actual);
      if (res.ok) {
        if (res.key) onValor(res.key);
        setTexto("");
        setModo("none");
        setError(null);
      } else setError(res.errors.join("; "));
    });
  }

  const enEdicion = (
    <div className="flex items-center gap-1.5">
      <input
        id={idCampo}
        aria-describedby={error ? errorId : undefined}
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
        placeholder={modo === "editar" ? "Nuevo nombre" : `Nombre de ${nombreCosa}`}
        className={campoCls}
      />
      <button
        type="button"
        onClick={guardar}
        disabled={pending}
        className="area-toque shrink-0 text-accent transition-opacity hover:opacity-80 disabled:opacity-50"
        aria-label={`Guardar ${nombreCosa}`}
      >
        <Check size={16} />
      </button>
      <button
        type="button"
        onClick={() => {
          setModo("none");
          setError(null);
        }}
        className="area-toque shrink-0 text-muted transition-colors hover:text-text"
        aria-label="Cancelar"
      >
        <X size={16} />
      </button>
    </div>
  );

  const enSeleccion = (
    <div className="flex items-center gap-1.5">
      {/* `defaultValue` + `key`, no `value`. Un `<select>` controlado **no
          sobrevive** al reseteo que React 19 hace al terminar una acción: React
          le fija la propiedad pero no el atributo `selected`, así que `reset()`
          lo manda a su primera opción. Quedaba enseñando "Categoría (auto)"
          mientras el campo oculto de al lado —que es el que viaja al
          servidor— seguía con la categoría elegida: lo que se veía y lo que se
          mandaba dejaban de ser lo mismo, sin aviso.

          Con `defaultValue` el atributo sí queda escrito y el reseteo devuelve
          la opción correcta; el `key` lo remonta cuando el valor cambia desde
          fuera (al crear una categoría nueva se preselecciona sola). El
          `<input>` oculto no necesita nada: ahí React sí sincroniza el
          atributo, y por eso los campos de texto controlados sí aguantan. */}
      <select
        key={valor}
        id={idCampo}
        aria-describedby={error ? errorId : undefined}
        defaultValue={valor}
        onChange={(e) => {
          if (e.target.value === "__nueva") {
            setTexto("");
            setModo("nueva");
            return;
          }
          onValor(e.target.value);
        }}
        className={campoCls}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {opciones.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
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
            onClick={() => {
              const plan = borrar(actual);
              confirmar({
                mensaje: plan.mensaje,
                peligro: true,
                confirmLabel: plan.confirmLabel,
                onConfirm: () => startTransition(() => plan.ejecutar()),
              });
            }}
            className="area-toque shrink-0 text-muted transition-colors hover:text-danger"
            aria-label={`Borrar ${actual.label}`}
          >
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
  );

  return (
    <div>
      {/* `<label htmlFor>` y no un `<span>`: sin la asociación el selector no
          tiene nombre y un lector de pantalla lo anuncia como "cuadro
          combinado" a secas, sin decir de qué. Solo se pinta uno de los dos
          controles a la vez, así que los dos pueden llevar el mismo id. */}
      {label && (
        <label htmlFor={idCampo} className={etiquetaCls}>
          {label}
        </label>
      )}
      <input type="hidden" name={name} value={valor} />
      {modo === "none" ? enSeleccion : enEdicion}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-micro text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
