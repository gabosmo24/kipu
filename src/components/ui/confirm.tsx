"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { TriangleAlert } from "lucide-react";

type Opts = {
  mensaje: string;
  titulo?: string;
  confirmLabel?: string;
  peligro?: boolean;
  onConfirm: () => void;
  /** Segunda salida, para cuando no es solo sí/no (ej. "solo este día"). */
  alterno?: { label: string; onClick: () => void };
};

const Ctx = createContext<(o: Opts) => void>(() => {});

export function useConfirm() {
  return useContext(Ctx);
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null);
  const pedir = useCallback((o: Opts) => setOpts(o), []);
  const cerrar = useCallback(() => setOpts(null), []);

  const caja = useRef<HTMLDivElement>(null);
  const tituloId = useId();

  useEffect(() => {
    if (!opts) return;
    // Este diálogo borra cosas: el foco tiene que estar dentro, no en el fondo,
    // y volver a su sitio al cerrar.
    const previo = document.activeElement as HTMLElement | null;
    const enfocables = () =>
      Array.from(caja.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
    // Arranca en Cancelar —el primero— y no en el botón destructivo: un Enter
    // de más no debe borrar nada.
    enfocables()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return cerrar();
      if (e.key !== "Tab") return;
      const items = enfocables();
      if (items.length === 0) return;
      const [ini, fin] = [items[0], items[items.length - 1]];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === ini || !caja.current?.contains(activo))) {
        e.preventDefault();
        fin.focus();
      } else if (!e.shiftKey && activo === fin) {
        e.preventDefault();
        ini.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previo?.focus?.();
    };
  }, [opts, cerrar]);

  return (
    <Ctx.Provider value={pedir}>
      {children}
      {opts && (
        // Por encima de modales (60) y avisos (70): confirmar siempre gana.
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/40" onClick={cerrar} aria-hidden />
          <div
            ref={caja}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={tituloId}
            className="modal-entra relative w-full max-w-sm rounded-grande border border-line bg-surface p-5 shadow-modal"
          >
            <div className="flex items-start gap-3">
              {opts.peligro && (
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-danger/10 text-danger">
                  <TriangleAlert size={16} />
                </span>
              )}
              <div>
                <h2 id={tituloId} className="text-sm font-semibold">{opts.titulo ?? "Confirmar"}</h2>
                <p className="mt-1 text-sm text-muted">{opts.mensaje}</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={cerrar}
                className="rounded-app px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2"
              >
                Cancelar
              </button>
              {opts.alterno && (
                <button
                  type="button"
                  onClick={() => {
                    opts.alterno?.onClick();
                    cerrar();
                  }}
                  className="rounded-app border border-line px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-2"
                >
                  {opts.alterno.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  opts.onConfirm();
                  cerrar();
                }}
                className={`rounded-app px-4 py-2 text-sm font-medium text-white transition-colors ${
                  opts.peligro ? "bg-danger hover:opacity-90" : "bg-accent text-accent-fg hover:bg-accent-hover"
                }`}
              >
                {opts.confirmLabel ?? "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
