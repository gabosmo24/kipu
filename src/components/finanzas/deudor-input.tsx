"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";

const PAGINA = 4;

/** Puntaje simple tipo fuzzy: prefijo > palabra > substring > subsecuencia.
 *  Devuelve -1 si no hay coincidencia. */
function puntaje(nombre: string, q: string): number {
  if (!q) return 0;
  const n = norm(nombre);
  const s = norm(q);
  if (n.startsWith(s)) return 100 - n.length;
  if (n.split(/\s+/).some((w) => w.startsWith(s))) return 80 - n.length;
  const idx = n.indexOf(s);
  if (idx !== -1) return 60 - idx;
  // Subsecuencia: "gbl" coincide con "Gabriel".
  let i = 0;
  for (const ch of n) if (ch === s[i]) i++;
  return i === s.length ? 30 - n.length : -1;
}

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Input con autocompletado de deudores: primero los que coinciden, luego el
 *  resto en páginas de 4 con scroll infinito. */
export default function DeudorInput({
  name,
  deudores,
  defaultValue = "",
  placeholder = "¿Quién te debe?",
  required,
  className,
}: {
  name: string;
  deudores: string[];
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [valor, setValor] = useState(defaultValue);
  const [abierto, setAbierto] = useState(false);
  const [visibles, setVisibles] = useState(PAGINA);
  const [activo, setActivo] = useState(0);
  const sentinela = useRef<HTMLLIElement>(null);
  const caja = useRef<HTMLDivElement>(null);

  const ordenados = useMemo(() => {
    const q = valor.trim();
    if (!q) return deudores;
    const conPuntaje = deudores.map((d) => ({ d, p: puntaje(d, q) }));
    const coinciden = conPuntaje.filter((x) => x.p >= 0).sort((a, b) => b.p - a.p);
    const resto = conPuntaje.filter((x) => x.p < 0);
    return [...coinciden, ...resto].map((x) => x.d);
  }, [deudores, valor]);

  const lista = ordenados.slice(0, visibles);
  const hayMas = ordenados.length > lista.length;

  // Scroll infinito: al ver el centinela, se cargan 4 más.
  useEffect(() => {
    if (!abierto || !hayMas) return;
    const el = sentinela.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisibles((v) => v + PAGINA);
      },
      { root: caja.current, threshold: 1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [abierto, hayMas, lista.length]);

  function elegir(nombre: string) {
    setValor(nombre);
    setAbierto(false);
  }

  return (
    <div className="relative">
      <input
        name={name}
        required={required}
        autoComplete="off"
        value={valor}
        placeholder={placeholder}
        onChange={(e) => {
          setValor(e.target.value);
          setVisibles(PAGINA);
          setActivo(0);
          setAbierto(true);
        }}
        onFocus={() => deudores.length > 0 && setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 120)}
        onKeyDown={(e) => {
          if (!abierto || lista.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActivo((i) => Math.min(i + 1, lista.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActivo((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && lista[activo]) {
            e.preventDefault();
            elegir(lista[activo]);
          } else if (e.key === "Escape") {
            setAbierto(false);
          }
        }}
        className={className}
      />
      {abierto && lista.length > 0 && (
        <div
          ref={caja}
          className="menu-abajo absolute left-0 right-0 top-[calc(100%+2px)] z-30 scroll-estable max-h-[8.75rem] overflow-y-auto rounded-app border border-line bg-surface p-1 shadow-flotante"
        >
          <ul>
            {lista.map((d, i) => (
              <li key={d}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => elegir(d)}
                  onMouseEnter={() => setActivo(i)}
                  className={`flex w-full items-center gap-2 rounded-chip px-2 py-1.5 text-left text-sm transition-colors ${
                    i === activo ? "bg-surface-2 text-text" : "text-muted"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{d}</span>
                  {norm(d) === norm(valor) && <Check size={13} className="text-accent" />}
                </button>
              </li>
            ))}
            {hayMas && (
              <li ref={sentinela} className="px-2 py-1 text-center text-micro text-muted">
                …
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
