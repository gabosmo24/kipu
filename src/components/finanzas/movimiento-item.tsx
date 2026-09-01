"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowRightLeft, ArrowUpRight, Pencil, Trash2, Users } from "lucide-react";
import type { Movimiento, FinancialAccount, Subcategory } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { useCategorias, useCategoriaMap } from "./categorias-context";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";
import {
  deleteMovimientoAction,
  createMovimientoAction,
  updateTraspasoAction,
} from "@/app/finanzas/actions";
import { esActivo } from "@/lib/finanzas/dominio";
import Modal from "@/components/ui/modal";
import EnlazarCobro, { type CobroSuelto } from "./enlazar-cobro";
import SubcategoriaSelect from "./subcategoria-select";
import { useConfirm } from "@/components/ui/confirm";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoClsSm } from "@/components/ui/campo";
import { fechaMx } from "@/lib/fechas";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { Chip } from "@/components/ui/chip";
import { MensajeError } from "@/components/ui/paneles";
import type { EstadoForm } from "@/lib/validacion";

export default function MovimientoItem({
  mov,
  accounts = [],
  subcats = [],
  cobrosSueltos = [],
  cobrosAbiertos = [],
}: {
  mov: Movimiento;
  accounts?: FinancialAccount[];
  /** Catálogo de subcategorías, para desglosar la categoría desde aquí. */
  subcats?: Subcategory[];
  /** Por-cobrar abiertos sin egreso detrás, para enlazar este con uno. */
  cobrosSueltos?: CobroSuelto[];
  /** Por-cobrar abiertos, para colgarle a uno este ingreso como abono. */
  cobrosAbiertos?: CobroSuelto[];
}) {
  const [pending, startTransition] = useTransition();
  const [editando, setEditando] = useState(false);
  const [tipo, setTipo] = useState<"inflow" | "outflow">(mov.event_type);
  // La categoría se lleva en estado porque de ella cuelga la subcategoría: al
  // cambiarla, el desglose de la anterior deja de aplicar.
  const [categoria, setCategoria] = useState(mov.category ?? "");
  // Aquí no se usa `useActionState`: el guardado pasa por una confirmación, así
  // que la acción se llama a mano. Pero lo que devuelve es el mismo estado, y
  // se guarda entero para poder pintar el error donde va. La ventaja de este
  // camino es que React no resetea nada —no hay `action` en el `<form>`—, así
  // que no hacen falta ni `valores` ni `intento`.
  const [fallo, setFallo] = useState<EstadoForm | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmar = useConfirm();
  const inflow = mov.event_type === "inflow";
  // Traspaso entre cuentas propias: ni ingreso ni egreso, se edita distinto.
  const esTraspaso = mov.category === "traspaso" && !!mov.pair_id;
  // Ingreso que abona un por-cobrar. El egreso que la originó también lleva
  // `receivable_id`, pero borrarlo no devuelve nada: lo que baja la deuda es el
  // cobro, no el gasto.
  const esCobro = inflow && !!mov.receivable_id;
  // Las deudas que salieron de este gasto. Lo más común es una; con varias,
  // ninguna cabe en un solo chip ni se puede editar el deudor desde aquí.
  const deudas = mov.deudas ?? [];
  const unaDeuda = deudas.length === 1 ? deudas[0] : null;
  const repartido = deudas.length > 1;
  const propias = accounts.filter((a) => esActivo(a.kind));
  const catMap = useCategoriaMap();
  const catalogo = useCategorias();
  const proyectos = useProyectosAgenda();
  const cat = mov.category ? catMap.get(mov.category) : null;
  const puedeEditar = accounts.length >= 0; // edición disponible siempre

  const cats = catalogo.filter(
    (c) => c.tone === (tipo === "inflow" ? "in" : "out") && c.key !== "traspaso"
  );

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData(formRef.current!);
    confirmar({
      titulo: "Guardar cambios",
      mensaje: esTraspaso
        ? "¿Guardar los cambios de este traspaso? Se actualizan sus dos patas."
        : "¿Guardar los cambios de este movimiento?",
      confirmLabel: "Guardar",
      onConfirm: () =>
        startTransition(async () => {
          const res = esTraspaso
            ? await updateTraspasoAction({ ok: false, errors: [] }, fd)
            : await createMovimientoAction({ ok: false, errors: [] }, fd);
          if (res.ok) {
            setEditando(false);
            setFallo(null);
          } else setFallo(res);
        }),
    });
  }

  // Los dos formularios de edición. Antes cada uno hacía `return` y sustituía
  // la fila entera: la lista brincaba, se perdía de vista dónde estabas y el
  // formulario quedaba apretado al ancho del renglón. Ahora van en un modal,
  // como el resto de la app.
  // En la pata de entrada la cuenta propia es el destino; en la de salida, el
  // origen. La contraparte viene resuelta por el par.
  const origen = (inflow ? mov.pair_account_id : mov.account_id) ?? "";
  const destino = (inflow ? mov.account_id : mov.pair_account_id) ?? "";

  const formularioTraspaso = (
        <form ref={formRef} onSubmit={guardar}>
          <input type="hidden" name="pair_id" value={mov.pair_id ?? ""} />
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-warning">
            <ArrowRightLeft size={14} /> Traspaso entre cuentas
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Campo label="Cuenta origen">
              <select name="from_account_id" required defaultValue={origen} className={campoClsSm}>
                <option value="" disabled>
                  Desde…
                </option>
                {propias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Cuenta destino">
              <select name="to_account_id" required defaultValue={destino} className={campoClsSm}>
                <option value="" disabled>
                  Hacia…
                </option>
                {propias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Cantidad">
              <CampoMonto
                name="amount"
                defaultValue={(mov.amount ?? 0).toFixed(2)}
                className={campoClsSm}
              />
            </Campo>
            <Campo label="Fecha">
              <input name="event_date" type="date" defaultValue={mov.event_date} className={campoClsSm} />
            </Campo>
          </div>
          <MensajeError errores={fallo?.errors ?? null} />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditando(false)}
              className="rounded-app px-3 py-1.5 text-xs text-muted hover:bg-surface-2"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pending}
              className={clasesBoton("primario", "accent", "sm")}
            >
              Guardar
            </button>
          </div>
        </form>
  );

  const formularioMovimiento = (
        <form ref={formRef} onSubmit={guardar}>
          <input type="hidden" name="id" value={mov.id} />
          <input type="hidden" name="event_type" value={tipo} />
          <Segmentado className="mb-2">
            {(["outflow", "inflow"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipo(t)}
                className={clasesSegmento(tipo === t, { tamano: "sm", lleno: true })}
              >
                {t === "outflow" ? "Egreso" : "Ingreso"}
              </button>
            ))}
          </Segmentado>
          <div className="grid grid-cols-2 gap-2">
            <Campo label="Concepto" className="col-span-2" error={fallo?.campos?.name}>
              <input
                maxLength={60}
                name="name"
                defaultValue={mov.name}
                required
                className={campoClsSm}
              />
            </Campo>
            <Campo label="Monto" error={fallo?.campos?.amount}>
              <CampoMonto
                name="amount"
                defaultValue={(mov.amount ?? 0).toFixed(2)}
                className={campoClsSm}
              />
            </Campo>
            <Campo label="Fecha" error={fallo?.campos?.event_date}>
              <input
                name="event_date"
                type="date"
                defaultValue={mov.event_date}
                className={campoClsSm}
              />
            </Campo>
            <Campo
              label={inflow ? "Cuenta destino" : "Cuenta / forma de pago"}
              error={fallo?.campos?.account_id}
            >
              <select name="account_id" defaultValue={mov.account_id ?? ""} className={campoClsSm}>
                <option value="">Sin cuenta</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Categoría">
              <select
                name="category"
                defaultValue={mov.category ?? ""}
                onChange={(e) => setCategoria(e.target.value)}
                className={campoClsSm}
              >
                <option value="">Categoría (auto)</option>
                {cats.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Campo>
            {/* El desglose vive bajo una categoría, así que sin categoría
                elegida no hay nada que ofrecer. El `key` lo remonta al cambiar
                de categoría: la subcategoría anterior no aplica a la nueva, y
                dejarla puesta guardaría un desglose que no es de ahí. */}
            {categoria && (
              <SubcategoriaSelect
                key={categoria}
                category={categoria}
                subcats={subcats}
                defaultValue={categoria === mov.category ? mov.subcategory ?? "" : ""}
              />
            )}
            {proyectos.length > 0 && (
              <Campo label="Proyecto (opcional)" className="col-span-2">
                <select
                  name="proyecto_id"
                  defaultValue={mov.proyecto_id ?? ""}
                  className={campoClsSm}
                >
                  <option value="">Sin proyecto</option>
                  {proyectos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
            )}
            {/* Quién te lo debe, editable desde aquí. Antes solo se podía
                cambiar desde Por cobrar, y quien estaba corrigiendo el egreso
                tenía que salirse a buscarlo. */}
            {unaDeuda && (
              <Campo
                label="Quién te lo debe"
                className="col-span-2"
                error={fallo?.campos?.espejo_deudor}
              >
                <input
                  name="espejo_deudor"
                  defaultValue={unaDeuda.deudor}
                  maxLength={60}
                  required
                  placeholder="¿Quién te debe?"
                  className={campoClsSm}
                />
              </Campo>
            )}
            {/* Con el gasto repartido no hay un solo nombre que editar, y
                cambiar los montos de cada quien es cosa de Por cobrar. */}
            {repartido && (
              <p className="col-span-2 rounded-app border border-line bg-surface-2 px-3 py-2 text-micro leading-snug text-muted">
                Este gasto está repartido entre {deudas.length} personas (
                {deudas.map((d) => d.deudor).join(", ")}). Para cambiar quién debe qué,
                ve a{" "}
                <Link href="/finanzas/cobrar" className="text-accent hover:underline">
                  Por cobrar
                </Link>
                .
              </p>
            )}
          </div>

          {/* El gasto ya estaba anotado y la deuda también, pero cada uno por su
              lado: aquí se juntan sin volver a capturar nada. */}
          {!inflow && cobrosSueltos.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              <EnlazarCobro
                cobros={cobrosSueltos}
                fijo={{ egresoId: mov.id }}
                onDone={() => setEditando(false)}
              />
            </div>
          )}
          {/* Un ingreso que llegó ANTES de que existiera la deuda: te
              adelantaron su parte del viaje. Se cuelga después, y ahí baja lo
              que esa persona te debe. */}
          {inflow && !mov.receivable_id && cobrosAbiertos.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              <EnlazarCobro
                cobros={cobrosAbiertos}
                fijo={{ ingresoId: mov.id }}
                onDone={() => setEditando(false)}
              />
            </div>
          )}
          <MensajeError errores={fallo?.errors ?? null} />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setEditando(false)} className="rounded-app px-3 py-1.5 text-xs text-muted hover:bg-surface-2">
              Cancelar
            </button>
            <button type="submit" disabled={pending} className={clasesBoton("primario", "accent", "sm")}>
              Guardar
            </button>
          </div>
        </form>
  );

  return (
    <>
    <li className={`group flex items-center gap-3 rounded-app border border-line bg-surface px-3 py-2.5 transition-opacity ${pending ? "opacity-50" : ""}`}>
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
          esTraspaso
            ? "bg-warning/10 text-warning"
            : inflow
              ? "bg-success/10 text-success"
              : "bg-danger/10 text-danger"
        }`}
      >
        {esTraspaso ? (
          <ArrowRightLeft size={16} />
        ) : inflow ? (
          <ArrowDownLeft size={16} />
        ) : (
          <ArrowUpRight size={16} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium">{mov.name}</span>
          {mov.proyecto_nombre && (
            <Chip tono="accent" className="shrink-0">
              {mov.proyecto_nombre}
            </Chip>
          )}
          {/* Espejo: este gasto se lo debe alguien. El enlace al por-cobrar ya
              estaba guardado desde que se creó; lo que faltaba era enseñarlo,
              porque en la lista un egreso espejo se veía como cualquier otro y
              había que acordarse de cuál era cuál. */}
          {unaDeuda && (
            <Link
              href="/finanzas/cobrar"
              title={
                unaDeuda.status === "collected"
                  ? `Ya lo cobraste a ${unaDeuda.deudor}`
                  : `Te lo debe ${unaDeuda.deudor}`
              }
              className="shrink-0"
            >
              <Chip
                tono={unaDeuda.status === "collected" ? "success" : "warning"}
                className="gap-1"
              >
                <Users size={11} />
                {unaDeuda.deudor}
                {unaDeuda.status === "collected" && " · cobrado"}
              </Chip>
            </Link>
          )}
          {/* Con varios deudores el chip lleva el conteo: caben cuatro nombres
              en la fila de una lista igual que ninguno. */}
          {repartido && (
            <Link
              href="/finanzas/cobrar"
              title={`Repartido entre ${deudas.map((d) => d.deudor).join(", ")}`}
              className="shrink-0"
            >
              <Chip tono="warning" className="gap-1">
                <Users size={11} />
                {deudas.length} personas
              </Chip>
            </Link>
          )}
        </div>
        <div className="truncate text-xs text-muted">
          {fechaMx(mov.event_date)}
          {cat ? ` · ${cat.label}` : ""}
          {mov.account_name ? ` · ${mov.account_name}` : ""}
          {/* Lo que falta por cobrar, cuando ya abonaron algo: el egreso sigue
              valiendo lo que costó, pero la deuda viva es otra cifra. */}
          {deudas.length > 0 &&
          deudas.some((d) => d.status !== "collected") &&
          deudas.reduce((t, d) => t + d.monto, 0) !== Math.abs(mov.amount ?? 0)
            ? ` · te deben ${mxn(deudas.reduce((t, d) => t + d.monto, 0))}`
            : ""}
        </div>
      </div>
      <div
        className={`shrink-0 font-mono text-sm font-semibold ${
          esTraspaso ? "text-warning" : inflow ? "text-success" : "text-danger"
        }`}
      >
        {esTraspaso ? "" : inflow ? "+" : "−"}
        {mxn(Math.abs(mov.amount ?? 0))}
      </div>
      {puedeEditar && (
        <button
          type="button"
          onClick={() => {
            setTipo(mov.event_type);
            setCategoria(mov.category ?? "");
            setEditando(true);
          }}
          className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-accent hover:opacity-100 group-hover:opacity-100"
          aria-label="Editar movimiento"
        >
          <Pencil size={15} />
        </button>
      )}
      <button
        type="button"
        onClick={() =>
          confirmar({
            // Borrar un cobro no es borrar un movimiento cualquiera: la deuda
            // vuelve a subir. Se dice antes, con el nombre y la cifra, porque
            // el efecto ocurre en otra pantalla y sin avisar parecería que
            // Kipu movió una cantidad por su cuenta.
            mensaje: esCobro
              ? `¿Borrar el cobro de ${mxn(mov.amount ?? 0)}? Lo que ${mov.receivable_debtor ?? "esa persona"} te debe volverá a subir esa cantidad.`
              : `¿Borrar el movimiento "${mov.name}"?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => deleteMovimientoAction(mov.id)),
          })
        }
        className="area-toque shrink-0 text-muted opacity-60 transition-opacity hover:text-danger hover:opacity-100 group-hover:opacity-100"
        aria-label="Borrar movimiento"
      >
        <Trash2 size={15} />
      </button>
    </li>

    {/* La edición va en modal y no sustituyendo la fila: así la lista no se
        mueve bajo el cursor y el formulario tiene ancho para respirar. */}
    <Modal
      open={editando}
      onClose={() => setEditando(false)}
      title={esTraspaso ? "Editar traspaso" : inflow ? "Editar ingreso" : "Editar egreso"}
      icon="editar"
      wide
    >
      {esTraspaso ? formularioTraspaso : formularioMovimiento}
    </Modal>
    </>
  );
}