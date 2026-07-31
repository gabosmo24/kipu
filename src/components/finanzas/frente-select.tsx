"use client";

import { useState } from "react";
import {
  guardarFrenteAction,
  eliminarFrenteAction,
  type FrenteState,
} from "@/app/finanzas/actions";
import SelectorCatalogo from "./selector-catalogo";

export type Frente = { key: string; label: string; propio?: boolean };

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

  return (
    <SelectorCatalogo
      opciones={frentes.map((f) => ({ key: f.key, label: f.label, propia: f.propio }))}
      valor={valor}
      onValor={setValor}
      name={name}
      label={label}
      nombreCosa="el frente"
      onGuardar={async (texto, modo, actual) => {
        const fd = new FormData();
        fd.set("label", texto);
        if (modo === "editar" && actual) fd.set("key", actual.key);
        const res: FrenteState = await guardarFrenteAction({ ok: false, errors: [] }, fd);
        return { ok: res.ok, errors: res.errors, key: res.key };
      }}
      borrar={(actual) => ({
        mensaje: `¿Borrar el frente "${actual.label}"? Las cuentas que lo usan pasan a Personal.`,
        confirmLabel: "Borrar",
        ejecutar: async () => {
          await eliminarFrenteAction(actual.key);
          setValor("personal");
        },
      })}
    />
  );
}
