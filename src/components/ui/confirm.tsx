"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { clasesBoton } from "./boton";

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

/**
 * El "¿seguro?" de toda la app. `useConfirm()` no cambió.
 *
 * El manejo del foco lo pone Base UI. Antes estaba escrito aquí a mano y era
 * **una copia** de la trampa de foco de `modal.tsx`, ya divergida: allá buscaba
 * enlaces, inputs y `[tabindex]`, y aquí solo `button:not([disabled])`. Dos
 * copias de lo más delicado de la app, con reglas distintas.
 *
 * Sigue arrancando en Cancelar y no en el botón que ejecuta —un Enter de más no
 * debe borrar nada—, ahora sin pedirlo: Cancelar es el primer enfocable del
 * diálogo y Base UI entra por ahí.
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null);
  const pedir = useCallback((o: Opts) => setOpts(o), []);
  const cerrar = useCallback(() => setOpts(null), []);

  return (
    <Ctx.Provider value={pedir}>
      {children}
      <AlertDialog
        open={opts !== null}
        onOpenChange={(abierto) => {
          if (!abierto) cerrar();
        }}
      >
        {opts && (
          <AlertDialogContent>
            <AlertDialogHeader>
              {opts.peligro && (
                <AlertDialogMedia className="bg-danger/10 text-danger">
                  <TriangleAlert size={16} />
                </AlertDialogMedia>
              )}
              <div>
                <AlertDialogTitle>{opts.titulo ?? "Confirmar"}</AlertDialogTitle>
                <AlertDialogDescription>{opts.mensaje}</AlertDialogDescription>
              </div>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              {opts.alterno && (
                <button
                  type="button"
                  onClick={() => {
                    opts.alterno?.onClick();
                    cerrar();
                  }}
                  className={clasesBoton("contorno")}
                >
                  {opts.alterno.label}
                </button>
              )}
              <AlertDialogAction
                tono={opts.peligro ? "danger" : "accent"}
                onClick={() => {
                  opts.onConfirm();
                  cerrar();
                }}
              >
                {opts.confirmLabel ?? "Confirmar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </Ctx.Provider>
  );
}
