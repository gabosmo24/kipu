"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmentado, clasesSegmento } from "@/components/ui/segmentado";

/**
 * Claro, oscuro o el del sistema.
 *
 * Las tres a la vista y no un interruptor de dos estados: con un interruptor no
 * hay dónde poner "el que tenga el sistema", que es lo que trae de fábrica, y
 * quien lo dejó así no tendría cómo volver.
 *
 * Va como control segmentado —lo mismo que Lista/Tablero o 3m/6m/12m— porque es
 * exactamente ese caso: pocas opciones fijas que se excluyen entre sí.
 */
const OPCIONES = [
  { valor: "light", etiqueta: "Claro", Icono: Sun },
  { valor: "dark", etiqueta: "Oscuro", Icono: Moon },
  { valor: "system", etiqueta: "Sistema", Icono: Monitor },
] as const;

// Las tres piezas de `useSyncExternalStore`: nada a qué suscribirse, `true` en
// el navegador y `false` al renderizar en el servidor. Van aquí afuera para que
// sean las mismas en cada render y no reinicien la suscripción.
const nadaQueEscuchar = () => () => {};
const enElNavegador = () => true;
const enElServidor = () => false;

export default function SelectorTema() {
  const { theme, setTheme } = useTheme();

  // El tema vive en el navegador, así que en el servidor no se sabe cuál está
  // puesto. Hasta que monta no se marca ninguna opción: pintar una al azar y
  // corregirla después haría parpadear la marca.
  const montado = useSyncExternalStore(nadaQueEscuchar, enElNavegador, enElServidor);

  return (
    <div className="mt-1 border-t border-line px-1.5 pb-0.5 pt-2">
      <span className="mb-1 block text-micro text-muted">Tema</span>
      <Segmentado className="w-full">
        {OPCIONES.map(({ valor, etiqueta, Icono }) => (
          <button
            key={valor}
            type="button"
            onClick={() => setTheme(valor)}
            title={etiqueta}
            aria-label={etiqueta}
            aria-pressed={montado && theme === valor}
            className={clasesSegmento(montado && theme === valor, {
              tamano: "sm",
              lleno: true,
            })}
          >
            <Icono size={14} strokeWidth={2} />
          </button>
        ))}
      </Segmentado>
    </div>
  );
}
