"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowRightLeft, ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import type { Movimiento, FinancialAccount } from "@/lib/finanzas/types";
import { mxn } from "@/lib/finanzas/dominio";
import { useCategorias, useCategoriaMap } from "./categorias-context";
import { useProyectosAgenda } from "@/components/agenda/proyectos-context";
import {
  deleteMovimientoAction,
  createMovimientoAction,
  updateTraspasoAction,
} from "@/app/finanzas/actions";
import { esActivo } from "@/lib/finanzas/dominio";
import { useConfirm } from "@/components/ui/confirm";
import CampoMonto from "@/components/ui/campo-monto";

const inputCls =
  "w-full rounded-app border border-line bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent";
const labelCls = "mb-1 block text-micro font-medium text-muted";

export default function MovimientoItem({
  mov,
  accounts = [],
}: {
  mov: Movimiento;
  accounts?: FinancialAccount[];
}) {
  const [pending, startTransition] = useTransition();
  const [editando, setEditando] = useState(false);
  const [tipo, setTipo] = useState<"inflow" | "outflow">(mov.event_type);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmar = useConfirm();
  const inflow = mov.event_type === "inflow";
  // Traspaso entre cuentas propias: ni ingreso ni egreso, se edita distinto.
  const esTraspaso = mov.category === "traspaso" && !!mov.pair_id;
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
            setError(null);
          } else setError(res.errors.join("; "));
        }),
    });
  }

  if (editando && esTraspaso) {
    // En la pata de entrada la cuenta propia es el destino; en la de salida,
    // el origen. La contraparte viene resuelta por el par.
    const origen = (inflow ? mov.pair_account_id : mov.account_id) ?? "";
    const destino = (inflow ? mov.account_id : mov.pair_account_id) ?? "";
    return (
      <li className="rounded-app border border-warning/50 bg-surface p-3">
        <form ref={formRef} onSubmit={guardar}>
          <input type="hidden" name="pair_id" value={mov.pair_id ?? ""} />
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-warning">
            <ArrowRightLeft size={14} /> Traspaso entre cuentas
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Cuenta origen</label>
              <select name="from_account_id" required defaultValue={origen} className={inputCls}>
                <option value="" disabled>
                  Desde…
                </option>
                {propias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Cuenta destino</label>
              <select name="to_account_id" required defaultValue={destino} className={inputCls}>
                <option value="" disabled>
                  Hacia…
                </option>
                {propias.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Cantidad</label>
              <CampoMonto
                name="amount"
                defaultValue={(mov.amount ?? 0).toFixed(2)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fecha</label>
              <input name="event_date" type="date" defaultValue={mov.event_date} className={inputCls} />
            </div>
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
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
              className="rounded-app bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </form>
      </li>
    );
  }

  if (editando) {
    return (
      <li className="rounded-app border border-accent/50 bg-surface p-3">
        <form ref={formRef} onSubmit={guardar}>
          <input type="hidden" name="id" value={mov.id} />
          <input type="hidden" name="event_type" value={tipo} />
          <div className="mb-2 flex gap-1 rounded-app bg-surface-2 p-1">
            {(["outflow", "inflow"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipo(t)}
                className={`flex-1 rounded-chip px-2 py-1 text-xs font-medium ${
                  tipo === t ? "bg-surface text-text shadow-reposo" : "text-muted"
                }`}
              >
                {t === "outflow" ? "Egreso" : "Ingreso"}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input name="name" defaultValue={mov.name} required className={`${inputCls} col-span-2`} />
            <CampoMonto name="amount" defaultValue={(mov.amount ?? 0).toFixed(2)} className={inputCls} />
            <input name="event_date" type="date" defaultValue={mov.event_date} className={inputCls} />
            <select name="account_id" defaultValue={mov.account_id ?? ""} className={inputCls}>
              <option value="">Sin cuenta</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select name="category" defaultValue={mov.category ?? ""} className={inputCls}>
              <option value="">Categoría (auto)</option>
              {cats.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            {proyectos.length > 0 && (
              <select
                name="proyecto_id"
                defaultValue={mov.proyecto_id ?? ""}
                className={`${inputCls} col-span-2`}
              >
                <option value="">Sin proyecto</option>
                {proyectos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            )}
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setEditando(false)} className="rounded-app px-3 py-1.5 text-xs text-muted hover:bg-surface-2">
              Cancelar
            </button>
            <button type="submit" disabled={pending} className="rounded-app bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50">
              Guardar
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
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
            <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-0.5 text-micro font-medium text-accent">
              {mov.proyecto_nombre}
            </span>
          )}
        </div>
        <div className="truncate text-xs text-muted">
          {mov.event_date}
          {cat ? ` · ${cat.label}` : ""}
          {mov.account_name ? ` · ${mov.account_name}` : ""}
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
            setEditando(true);
          }}
          className="area-toque shrink-0 text-muted opacity-0 transition-opacity hover:text-accent group-hover:opacity-100"
          aria-label="Editar movimiento"
        >
          <Pencil size={15} />
        </button>
      )}
      <button
        type="button"
        onClick={() =>
          confirmar({
            mensaje: `¿Borrar el movimiento "${mov.name}"?`,
            peligro: true,
            confirmLabel: "Borrar",
            onConfirm: () => startTransition(() => deleteMovimientoAction(mov.id)),
          })
        }
        className="area-toque shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
        aria-label="Borrar movimiento"
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
