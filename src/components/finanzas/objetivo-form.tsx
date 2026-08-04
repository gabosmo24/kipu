"use client";

import { useActionState, useRef, useState } from "react";
import { saveGoalAction, type GoalState } from "@/app/finanzas/presupuesto/actions";
import { GOAL_TYPE_LABEL, esActivo, esDeuda } from "@/lib/finanzas/dominio";
import { useCategorias } from "./categorias-context";
import type { FinancialAccount, GoalProgress } from "@/lib/finanzas/types";
import { useModalClose } from "@/components/ui/modal";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: GoalState = { ok: false, errors: [] };
export default function ObjetivoForm({
  accounts,
  goal,
  onDone,
}: {
  accounts: FinancialAccount[];
  /** Si viene, el formulario edita ese objetivo. */
  goal?: GoalProgress;
  onDone?: () => void;
}) {
  const editar = !!goal;
  const [type, setType] = useState<string>(goal?.goal_type ?? "ahorro");
  const [state, formAction, pending] = useActionState(saveGoalAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const cerrarModal = useModalClose();

  useAlGuardar(state, () => {
    avisar.exito(editar ? "Objetivo actualizado" : "Objetivo creado");
    if (!editar) formRef.current?.reset();
    onDone?.();
    cerrarModal();
  });

  const isDebt = type === "pagar_deuda";
  const isReduce = type === "reducir_gasto";
  const outCats = useCategorias().filter((c) => c.tone === "out" && c.key !== "traspaso");

  return (
    <form ref={formRef} action={formAction}>
      {goal && <input type="hidden" name="id" value={goal.id} />}
      {/* `key` por intento: React 19 resetea el formulario al terminar la
          acción, también en error. El tipo de objetivo va en estado propio y no
          se pierde al remontar. */}
      <div className="grid grid-cols-2 gap-3" key={state.intento ?? 0}>
        <Campo label="Nombre" className="col-span-2" error={state.campos?.name}>
          <input
            maxLength={60}
            name="name"
            required
            defaultValue={state.valores?.name ?? goal?.name ?? ""}
            placeholder="Ej. Fondo de emergencia"
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
        <Campo label="Tipo de objetivo">
        {/* `defaultValue` y no `value`, aunque `type` sí viva en estado. React
            resetea el formulario al terminar la acción y un `<select>`
            controlado **no sobrevive**: React le fija la propiedad pero no el
            atributo `selected`, así que `reset()` lo manda a su primera opción
            mientras el estado sigue diciendo otra cosa. Quedaba enseñando
            "Ahorrar" con el campo de "Categoría a reducir" abajo, y el
            siguiente envío mandaba el tipo equivocado. Con `defaultValue` el
            atributo sí queda puesto y el reseteo lo devuelve a su sitio.
            Los `<input>` controlados no tienen este problema: ahí React sí
            sincroniza el atributo. */}
        <select
          name="goal_type"
          defaultValue={state.valores?.goal_type ?? type}
          onChange={(e) => setType(e.target.value)}
          className={campoCls}
        >
          {Object.entries(GOAL_TYPE_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        </Campo>
        <Campo
          label={isDebt ? "Meta (opcional)" : "Monto objetivo"}
          error={state.campos?.target}
        >
          <CampoMonto
            name="target"
            defaultValue={
              state.valores?.target ?? (goal && goal.target > 0 ? goal.target.toFixed(2) : "")
            }
            className={campoCls}
          />
        </Campo>

        {isReduce ? (
          <Campo
            label="Categoría a reducir"
            className="col-span-2"
            error={state.campos?.category}
          >
          <select
            name="category"
            defaultValue={state.valores?.category ?? goal?.category ?? ""}
            className={campoCls}
          >
            <option value="">Categoría a reducir</option>
            {outCats.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          </Campo>
        ) : (
          <Campo label="¿Sobre qué cuenta?" className="col-span-2">
          <select
            name="account_id"
            defaultValue={state.valores?.account_id ?? goal?.account_id ?? ""}
            className={campoCls}
          >
            <option value="">{isDebt ? "Toda la deuda" : "Todos los activos"}</option>
            {accounts
              .filter((a) => (isDebt ? esDeuda(a.kind) : esActivo(a.kind)))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          </Campo>
        )}
        <Campo
          label="Fecha objetivo (opcional)"
          className="col-span-2"
          error={state.campos?.target_date}
        >
          <input
            name="target_date"
            type="date"
            defaultValue={state.valores?.target_date ?? goal?.target_date ?? ""}
            className={campoCls}
          />
        </Campo>
      </div>

      {/* Aquí abajo ya solo cae lo que no es de ningún campo. */}
      <MensajeError errores={state.errors} />

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending ? "Guardando…" : editar ? "Guardar cambios" : "Crear objetivo"}
        </button>
      </div>
    </form>
  );
}
