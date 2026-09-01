"use client";

import { useState } from "react";
import {
  saveSubcategoryAction,
  renombrarSubcategoriaAction,
  deleteSubcategoryAction,
} from "@/app/finanzas/presupuesto/actions";
import { mensajesDe } from "@/lib/validacion";
import type { Subcategory } from "@/lib/finanzas/types";
import SelectorCatalogo from "./selector-catalogo";

/**
 * Selector de subcategoría con "Personalizar…" para crear una al vuelo, igual
 * que el de categorías. Antes el desglose solo se podía armar en Presupuesto:
 * si al capturar —o al corregir— un gasto faltaba la subcategoría, había que
 * salirse de la pantalla, crearla allá y volver.
 *
 * Las subcategorías cuelgan de una categoría, así que el catálogo cambia
 * cuando cambia la de arriba. Quien lo monta le pasa `key={categoria}` para
 * que se remonte limpio: una subcategoría de Comida no significa nada bajo
 * Transporte.
 */
export default function SubcategoriaSelect({
  category,
  subcats,
  defaultValue = "",
  name = "subcategory",
  label = "Subcategoría",
}: {
  /** Categoría elegida arriba; sin ella no hay de qué colgar la subcategoría. */
  category: string;
  subcats: Subcategory[];
  defaultValue?: string;
  name?: string;
  label?: string;
}) {
  const [valor, setValor] = useState(defaultValue);
  const opciones = subcats
    .filter((s) => s.category === category)
    // Todas son del usuario: no hay catálogo base de subcategorías, así que
    // todas se pueden renombrar y quitar.
    .map((s) => ({ key: s.id, label: s.label, propia: true }));

  return (
    <SelectorCatalogo
      opciones={opciones}
      valor={valor}
      onValor={setValor}
      name={name}
      label={label}
      placeholder="Sin subcategoría"
      nombreCosa="la subcategoría"
      onGuardar={async (texto, modo, actual) => {
        if (modo === "editar" && actual) {
          const res = await renombrarSubcategoriaAction(actual.key, texto);
          return { ok: res.ok, errors: res.ok ? [] : [res.error ?? "error"] };
        }
        const fd = new FormData();
        fd.set("category", category);
        fd.set("label", texto);
        const res = await saveSubcategoryAction({ ok: false, errors: [] }, fd);
        // El id lo arma la acción con su propio slug y lo devuelve, para dejar
        // preseleccionada la que se acaba de crear sin repetir aquí esa receta.
        return {
          ok: res.ok,
          errors: res.ok ? [] : [mensajesDe(res)],
          key: res.ok ? res.id : undefined,
        };
      }}
      borrar={(actual) => ({
        mensaje: `¿Quitar la subcategoría "${actual.label}"? Los movimientos que ya la usan la conservan.`,
        confirmLabel: "Quitar",
        ejecutar: async () => {
          await deleteSubcategoryAction(actual.key);
          setValor("");
        },
      })}
    />
  );
}
