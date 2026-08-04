"use client";

import { useState } from "react";
import {
  agregarCategoriaAction,
  eliminarCategoriaAction,
  renombrarCategoriaAction,
  type CategoriaState,
} from "@/app/finanzas/presupuesto/actions";
import { mensajesDe } from "@/lib/validacion";
import { useCategorias } from "./categorias-context";
import SelectorCatalogo from "./selector-catalogo";

/** Selector de categoría con "Personalizar…" para crear una nueva al vuelo.
 *  Las propias se pueden renombrar o borrar, igual que los frentes. */
export default function CategoriaSelect({
  tone,
  label,
  name = "category",
  defaultValue = "",
  grupoNuevas,
  placeholder = "Categoría (auto)",
  onChange,
}: {
  /** Etiqueta visible; va dentro para que quede asociada al control. */

  label?: string;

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
  // `traspaso` y `espejo` no se eligen a mano: el traspaso tiene su propio
  // formulario y el espejo lo activa la casilla "Alguien me lo debe", que
  // además pide el deudor. Elegirlos aquí dejaría el movimiento a medias.
  const OCULTAS = new Set(["traspaso", "espejo"]);
  const opciones = catalogo.filter((c) => c.tone === tone && !OCULTAS.has(c.key));
  const grupo = grupoNuevas ?? (tone === "in" ? "ingresos" : "variables");

  function elegir(key: string) {
    setValor(key);
    onChange?.(key);
  }

  return (
    <SelectorCatalogo
      opciones={opciones.map((c) => ({ key: c.key, label: c.label, propia: c.propia }))}
      valor={valor}
      onValor={elegir}
      name={name}
      placeholder={placeholder}
      label={label}
      nombreCosa="la categoría"
      onGuardar={async (texto, modo, actual) => {
        const fd = new FormData();
        fd.set("label", texto);
        let res: CategoriaState;
        if (modo === "editar" && actual) {
          fd.set("key", actual.key);
          res = await renombrarCategoriaAction({ ok: false, errors: [] }, fd);
          // `mensajesDe` y no `res.errors`: el motivo puede venir pegado a un
          // campo, y aquí no hay campo donde pintarlo —es un renglón que se
          // edita al vuelo—, así que se aplana a una línea.
          return { ok: res.ok, errors: res.ok ? [] : [mensajesDe(res)] };
        }
        fd.set("grupo", grupo);
        fd.set("tone", tone);
        res = await agregarCategoriaAction({ ok: false, errors: [] }, fd);
        // La acción arma la clave con este mismo slug; se devuelve para dejar
        // preseleccionada la que se acaba de crear.
        return {
          ok: res.ok,
          errors: res.ok ? [] : [mensajesDe(res)],
          key: res.ok ? slug(texto) : undefined,
        };
      }}
      borrar={(actual) => ({
        mensaje: `¿Quitar la categoría "${actual.label}"? Los movimientos que ya la usan la conservan.`,
        confirmLabel: "Quitar",
        ejecutar: async () => {
          await eliminarCategoriaAction(actual.key);
          elegir("");
        },
      })}
    />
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
