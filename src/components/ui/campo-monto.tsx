"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Campo de dinero: se ve con comas de miles mientras se escribe ("10,000.50")
 * y manda al servidor el número limpio ("10000.50") por un input oculto, para
 * que las acciones sigan leyendo `Number(fd.get(name))` sin cambios.
 */

const SIGNIFICATIVO = /[\d.-]/;

/** Deja solo dígitos, un punto decimal y un menos al inicio. Máx. 2 decimales. */
function limpiar(texto: string): string {
  const negativo = texto.trimStart().startsWith("-");
  const s = texto.replace(/[^\d.]/g, "");
  const [entero, ...resto] = s.split(".");
  let out = entero;
  if (resto.length > 0) out += `.${resto.join("").slice(0, 2)}`;
  if (out === "" || out === ".") return negativo ? "-" : out;
  return (negativo ? "-" : "") + out;
}

/** "1234567.5" → "1,234,567.5" (respeta lo que se va escribiendo). */
function formatear(crudo: string): string {
  if (crudo === "" || crudo === "-") return crudo;
  const negativo = crudo.startsWith("-");
  const cuerpo = negativo ? crudo.slice(1) : crudo;
  const [entero, decimales] = cuerpo.split(".");
  let out = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (cuerpo.includes(".")) out += `.${decimales ?? ""}`;
  return (negativo ? "-" : "") + out;
}

function contarSignificativos(s: string): number {
  return (s.match(/[\d.-]/g) ?? []).length;
}

/** Posición del cursor justo después del n-ésimo carácter significativo. */
function posicionTras(fmt: string, n: number): number {
  if (n <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < fmt.length; i++) {
    if (SIGNIFICATIVO.test(fmt[i])) vistos++;
    if (vistos === n) return i + 1;
  }
  return fmt.length;
}

export default function CampoMonto({
  name,
  value,
  onValueChange,
  defaultValue,
  placeholder = "0.00",
  className,
  required,
  disabled,
  max,
  id,
  autoFocus,
  // `Campo` le cuelga estos dos al primer elemento de sus hijos, y hasta hoy
  // aquí se perdían: el mensaje de error se pintaba, pero el campo no lo
  // señalaba ni se anunciaba como error. Como el componente saca dos inputs
  // —el visible y el oculto que viaja al servidor— tienen que ir al visible,
  // que es el que se enfoca.
  "aria-describedby": describedby,
  "aria-invalid": invalido,
}: {
  name: string;
  /** Modo controlado: número crudo ("1234.5"). */
  value?: string;
  /** Devuelve el número crudo, sin comas. */
  onValueChange?: (crudo: string) => void;
  defaultValue?: string | number;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  /** Tope permitido; bloquea el envío con el aviso del navegador. */
  max?: number;
  id?: string;
  autoFocus?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  // Si viene `value`, el monto lo manda el padre; si no, lo guarda el campo.
  const [interno, setInterno] = useState(() =>
    limpiar(defaultValue == null ? "" : String(defaultValue))
  );
  const crudo = value === undefined ? interno : limpiar(value);
  const texto = formatear(crudo);

  const ref = useRef<HTMLInputElement>(null);
  const cursor = useRef<number | null>(null);

  // Reponer el cursor: al reformatear, el navegador lo manda al final.
  useEffect(() => {
    if (cursor.current != null && ref.current) {
      ref.current.setSelectionRange(cursor.current, cursor.current);
      cursor.current = null;
    }
  }, [texto]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const n = Number(crudo);
    const excede = max != null && crudo !== "" && Number.isFinite(n) && n > max;
    el.setCustomValidity(excede ? `El máximo es ${formatear(String(max))}` : "");
  }, [crudo, max]);

  function guardar(limpio: string) {
    setInterno(limpio);
    onValueChange?.(limpio);
  }

  function aplicar(valorUsuario: string, posicion: number) {
    const antes = contarSignificativos(valorUsuario.slice(0, posicion));
    const limpio = limpiar(valorUsuario);
    cursor.current = posicionTras(formatear(limpio), antes);
    guardar(limpio);
  }

  return (
    <>
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={texto}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-describedby={describedby}
        aria-invalid={invalido}
        className={className}
        onChange={(e) => aplicar(e.target.value, e.target.selectionStart ?? e.target.value.length)}
        onKeyDown={(e) => {
          // Borrar sobre una coma debe comerse el dígito de la izquierda.
          const el = e.currentTarget;
          const pos = el.selectionStart ?? 0;
          if (e.key !== "Backspace" || el.selectionStart !== el.selectionEnd) return;
          if (pos > 1 && el.value[pos - 1] === ",") {
            e.preventDefault();
            aplicar(el.value.slice(0, pos - 2) + el.value.slice(pos), pos - 2);
          }
        }}
        onBlur={() => {
          // "10." se queda en "10" al salir del campo.
          if (crudo.endsWith(".")) guardar(crudo.slice(0, -1));
        }}
      />
      <input type="hidden" name={name} value={crudo === "-" ? "" : crudo} />
    </>
  );
}
