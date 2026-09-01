"use client";

import { useModalClose } from "@/components/ui/modal";

import { useActionState, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Users } from "lucide-react";
import {
  createMovimientoAction,
  type MovimientoState,
} from "@/app/finanzas/actions";
import { mxn, todayMx, esBien, esCredito, esPrestamo, esActivo, recibeCobro } from "@/lib/finanzas/dominio";
import CategoriaSelect from "./categoria-select";
import SubcategoriaSelect from "./subcategoria-select";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";
import type { FinancialAccount, Receivable, Subcategory } from "@/lib/finanzas/types";
import PlanCobro from "./plan-cobro";
import RepartoDeudores, { type Parte } from "./reparto-deudores";
import DeudorInput from "./deudor-input";
import CampoMonto from "@/components/ui/campo-monto";
import Campo, { campoCls } from "@/components/ui/campo";
import { MensajeError } from "@/components/ui/paneles";
import { clasesBoton } from "@/components/ui/boton";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";
import { avisar } from "@/components/ui/avisar";
import { useAlGuardar } from "@/components/ui/al-guardar";

const initial: MovimientoState = { ok: false, errors: [] };
export default function MovimientoForm({
  accounts,
  subcats = [],
  receivables = [],
  deudores = [],
  tipoFijo,
  accountId,
  proyectoId,
  ligarACobro,
  onDone,
}: {
  accounts: FinancialAccount[];
  subcats?: Subcategory[];
  /** Por-cobrar abiertos, para marcar el ingreso como cobro. */
  receivables?: Receivable[];
  /** Catálogo de deudores para autocompletar el espejo. */
  deudores?: string[];
  /** Fija el tipo y oculta el selector (Egresos / Ingresos). */
  tipoFijo?: "outflow" | "inflow";
  /** Cuenta preseleccionada (al capturar desde el detalle de una cuenta). */
  accountId?: string;
  /** Proyecto preseleccionado (al capturar desde la tarjeta del proyecto). */
  proyectoId?: string;
  /**
   * Registrar el egreso de un por-cobrar que YA existe, en vez de crear uno
   * nuevo. Viene de la pantalla de Por cobrar, con el concepto y el monto ya
   * puestos: lo único que falta capturar es de dónde salió el dinero.
   */
  ligarACobro?: { id: string; concepto: string; monto: number };
  onDone?: () => void;
}) {
  const proyectos = useProyectosAgenda();
  const [tipo, setTipo] = useState<"outflow" | "inflow">(tipoFijo ?? "outflow");
  const [categoria, setCategoria] = useState("");
  const [monto, setMonto] = useState(
    ligarACobro ? ligarACobro.monto.toFixed(2) : ""
  );
  const [esCobro, setEsCobro] = useState(false);
  // Egreso que alguien te va a devolver. Antes se activaba eligiendo la
  // categoría "Espejo", que no le decía nada a nadie: había que saber de
  // antemano que ese nombre significaba "lo pago yo y me lo regresan".
  const [esPorCobrar, setEsPorCobrar] = useState(false);
  const [receivableId, setReceivableId] = useState("");
  // Repartir el gasto entre varias personas, con tu parte calculada.
  const [reparte, setReparte] = useState(false);
  const [partes, setPartes] = useState<Parte[]>([{ nombre: "", monto: "" }]);
  const [state, formAction, pending] = useActionState(
    createMovimientoAction,
    initial
  );
  const cerrarModal = useModalClose();
  const formRef = useRef<HTMLFormElement>(null);
  const intento = state.intento ?? 0;

  // Al guardar con éxito, limpiar el formulario.
  useAlGuardar(state, () => {
    avisar.exito("Movimiento registrado");
    formRef.current?.reset();
    setCategoria("");
    setMonto("");
    setEsCobro(false);
    setEsPorCobrar(false);
    setReceivableId("");
    setReparte(false);
    setPartes([{ nombre: "", monto: "" }]);
    onDone?.();
    cerrarModal();
  });

  const esEspejo = tipo === "outflow" && (esPorCobrar || !!ligarACobro);
  const puedeCobrar = tipo === "inflow" && receivables.length > 0;
  const cobro = receivables.find((r) => r.id === receivableId) ?? null;
  // Cualquier cuenta puede recibir el cobro (incluso una tarjeta: ahí baja la
  // deuda), pero un bien no maneja dinero y un crédito solo se mueve con sus
  // pagos registrados.
  const cuentasMovimiento = accounts.filter(
    (a) => !esBien(a.kind) && !esCredito(a.kind) && !esPrestamo(a.kind)
  );
  // Mismo criterio que en Por cobrar: las dos pantallas preguntan lo mismo
  // —a dónde entró el dinero— y ofrecían listas distintas.
  const cuentasCobro = accounts.filter((a) => recibeCobro(a.kind));
  // Un ingreso entra a una cuenta de la que puedes disponer. Meterlo directo a
  // una tarjeta sería contarlo dos veces: el dinero llega a algún lado y de ahí
  // se paga la tarjeta, que es un pago, no un ingreso.
  const cuentasIngreso = accounts.filter((a) => esActivo(a.kind));

  return (
    <form ref={formRef} action={formAction}>
      <input type="hidden" name="event_type" value={tipo} />

      {!tipoFijo && (
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setTipo("outflow")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
              tipo === "outflow"
                ? "border-danger bg-danger/10 text-danger"
                : "border-line text-muted hover:text-text"
            }`}
          >
            <ArrowUpRight size={16} /> Egreso
          </button>
          <button
            type="button"
            onClick={() => setTipo("inflow")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-app border px-3 py-2 text-sm font-medium transition-colors ${
              tipo === "inflow"
                ? "border-success bg-success/10 text-success"
                : "border-line text-muted hover:text-text"
            }`}
          >
            <ArrowDownLeft size={16} /> Ingreso
          </button>
        </div>
      )}

      {/* React 19 resetea el formulario al terminar la acción, también cuando
          terminó en error: sin remontar, señalar el campo malo vendría con
          borrar todo lo demás. El `key` va campo por campo y no en el
          contenedor —como en los otros formularios— porque aquí adentro viven
          `CategoriaSelect`, `DeudorInput` y `PlanCobro`, que guardan su valor
          en estado propio: remontarlos los vaciaría justo cuando no hace falta,
          porque el reseteo de React no los toca. */}
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Concepto" className="col-span-2" error={state.campos?.name}>
          <input
            key={`name-${intento}`}
            maxLength={60}
            name="name"
            required
            defaultValue={state.valores?.name ?? ligarACobro?.concepto ?? ""}
            placeholder={
              tipo === "inflow" ? "Ej. Nómina, Venta…" : "Ej. Súper, Renta…"
            }
            autoComplete="off"
            className={campoCls}
          />
        </Campo>
        <Campo label="Monto" error={state.campos?.amount}>
        <CampoMonto
          name="amount"
          max={cobro ? cobro.amount : undefined}
          placeholder="Monto (MXN)"
          value={monto}
          onValueChange={setMonto}
          className={campoCls}
        />
        </Campo>
        <Campo label="Fecha" error={state.campos?.event_date}>
          <input
            key={`fecha-${intento}`}
            name="event_date"
            type="date"
            defaultValue={state.valores?.event_date ?? todayMx()}
            className={campoCls}
          />
        </Campo>
        <Campo
          className={esCobro ? "col-span-2" : ""}
          error={state.campos?.account_id}
          label={
            esCobro
              ? "¿A qué cuenta entró?"
              : tipo === "inflow"
                ? "Cuenta destino"
                : "Cuenta / forma de pago"
          }
        >
          <select
            key={`cuenta-${intento}`}
            name="account_id"
            defaultValue={state.valores?.account_id ?? accountId ?? ""}
            required={esCobro}
            className={campoCls}
          >
            <option value="">{esCobro ? "¿A qué cuenta entró?" : "Sin cuenta"}</option>
            {(esCobro ? cuentasCobro : tipo === "inflow" ? cuentasIngreso : cuentasMovimiento).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        {esEspejo && <input type="hidden" name="category" value="espejo" />}
        {!esCobro && !esEspejo && (
          <div>
          <CategoriaSelect
            label="Categoría"
            key={tipo}
            tone={tipo === "inflow" ? "in" : "out"}
            onChange={setCategoria}
          />
          </div>
        )}
        {/* Sin categoría no hay de qué colgar el desglose. Antes el campo
            además se escondía cuando la categoría no tenía subcategorías, así
            que a una categoría recién creada no había forma de desglosarla sin
            irse a Presupuesto; ahora "Personalizar…" la crea aquí mismo. */}
        {!esCobro && !esEspejo && categoria && (
          <div className="col-span-2">
            <SubcategoriaSelect
              key={`sub-${categoria}-${intento}`}
              category={categoria}
              subcats={subcats}
              defaultValue={state.valores?.subcategory ?? ""}
            />
          </div>
        )}

        {/* A qué proyecto pertenece. Opcional: la mayoría del dinero no es de
            ningún proyecto en particular. */}
        {proyectos.length > 0 && !esCobro && (
          <Campo label="Proyecto (opcional)" className="col-span-2">
            <select
              key={`proyecto-${intento}`}
              name="proyecto_id"
              defaultValue={state.valores?.proyecto_id ?? proyectoId ?? ""}
              className={campoCls}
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

        {/* Egreso que te van a devolver: lo pagas tú y te lo deben. Crea el
            por-cobrar. Va por casilla y no por categoría porque "Espejo" no se
            entiende sin que alguien te lo explique. */}
        {tipo === "outflow" && !ligarACobro && (
          <div className="col-span-2 rounded-app border border-line bg-surface-2/50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={esPorCobrar}
                onChange={(e) => setEsPorCobrar(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Alguien me lo debe
            </label>
            <p className="mt-1 text-micro text-muted">
              Lo pagas tú ahora y te lo regresan después.
            </p>
          </div>
        )}
        {/* Viniendo de Por cobrar el deudor ya está decidido: aquí solo se
            registra el gasto y se cuelga del por-cobrar existente. Pedir el
            deudor otra vez abriría la puerta a crear uno duplicado. */}
        {ligarACobro && (
          <div className="col-span-2 flex items-center gap-1.5 rounded-app border border-line bg-surface-2/50 p-3 text-xs text-muted">
            <Users size={13} className="shrink-0 text-accent" />
            <span>
              Se enlaza con el por-cobrar de{" "}
              <span className="text-text">{ligarACobro.concepto}</span>. Si cambias el
              monto o el concepto, se actualiza también allá.
            </span>
            <input type="hidden" name="receivable_id" value={ligarACobro.id} />
          </div>
        )}
        {esEspejo && !ligarACobro && (
          <>
            {/* Uno o varios. Repartir es el caso del viaje entre amigos: el
                gasto es tuyo pero cada quien pone su parte. */}
            <div className="col-span-2">
              <Segmentado>
                {(
                  [
                    [false, "Es de una sola persona"],
                    [true, "Se reparte entre varios"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={String(k)}
                    type="button"
                    onClick={() => setReparte(k)}
                    className={clasesSegmento(reparte === k, { tamano: "sm", lleno: true })}
                  >
                    {label}
                  </button>
                ))}
              </Segmentado>
            </div>

            {reparte ? (
              <RepartoDeudores
                total={Number(monto) || 0}
                deudores={deudores}
                partes={partes}
                onPartes={setPartes}
              />
            ) : (
              <div className="col-span-2 grid grid-cols-2 gap-3 rounded-app border border-line bg-surface-2/50 p-3">
                <div className="col-span-2 flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Users size={13} className="text-accent" /> Se creará un por-cobrar
                </div>
                <div className="col-span-2">
                  <Campo label="¿Quién te lo debe?" error={state.campos?.espejo_deudor}>
                    <DeudorInput
                      name="espejo_deudor"
                      required
                      deudores={deudores}
                      className={campoCls}
                    />
                  </Campo>
                </div>
                <PlanCobro
                  montoTotal={Number(monto) || null}
                  error={state.campos?.installments_total}
                />
                <p className="col-span-2 text-micro text-muted">
                  Aparecerá en <span className="text-text">Por cobrar</span> a nombre de esa persona.
                </p>
              </div>
            )}
          </>
        )}

        {/* Ingreso que salda un por-cobrar */}
        {puedeCobrar && (
          <div className="col-span-2 rounded-app border border-line bg-surface-2/50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={esCobro}
                onChange={(e) => {
                  setEsCobro(e.target.checked);
                  if (!e.target.checked) setReceivableId("");
                }}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Es el pago de un por cobrar
            </label>
            {esCobro && (
              <div className="mt-3">
                {/* `defaultValue` + `key`, no `value`: un `<select>`
                    controlado no sobrevive al reseteo de React 19 al terminar
                    la acción —le fija la propiedad pero no el atributo
                    `selected`— y quedaba en la opción de arriba mientras el
                    estado seguía apuntando al por-cobrar elegido. */}
                <select
                  name="receivable_id"
                  required
                  key={`recv-${intento}`}
                  defaultValue={receivableId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setReceivableId(id);
                    const r = receivables.find((x) => x.id === id);
                    if (r) {
                      const pend = r.installments_total
                        ? Math.max(1, r.installments_total - r.installments_paid)
                        : 1;
                      setMonto((r.amount / pend).toFixed(2));
                    }
                  }}
                  className={campoCls}
                >
                  <option value="" disabled>
                    ¿Cuál por cobrar?
                  </option>
                  {receivables.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.debtor_name} · {r.concept} — resta {mxn(r.amount)}
                    </option>
                  ))}
                </select>
                {cobro && (
                  <p className="mt-1.5 text-micro text-muted">
                    Máximo {mxn(cobro.amount)}
                    {cobro.installments_total
                      ? ` · mensualidad de ${mxn(
                          cobro.amount /
                            Math.max(1, cobro.installments_total - cobro.installments_paid)
                        )}`
                      : ""}
                    . Si cobras menos, queda como parcial.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Aquí abajo ya solo cae lo que no es de ningún campo: "el cobro excede
          el restante", "este por cobrar ya está cerrado". Lo que sí tiene
          control se pinta junto a él. */}
      <MensajeError errores={state.errors} />

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className={clasesBoton()}
        >
          {pending
            ? "Guardando…"
            : esCobro
              ? "Registrar cobro"
              : tipo === "inflow"
                ? "Registrar ingreso"
                : "Registrar movimiento"}
        </button>
      </div>
    </form>
  );
}
