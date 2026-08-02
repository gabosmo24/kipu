"use client";

import { ThemeProvider } from "next-themes";

/**
 * El tema, con sus tres estados: claro, oscuro y el del sistema.
 *
 * No pinta nada por su cuenta: escribe `data-theme` en el `<html>` y de ahí lo
 * recogen los bloques `[data-theme="light"]` / `[data-theme="dark"]` que ya
 * estaban en globals.css desde que se escribió la paleta.
 *
 * `attribute="data-theme"` y no la clase `.dark` que trae shadcn por defecto:
 * el atributo ya existía en Kipu, y `@custom-variant dark` en globals.css
 * apunta al mismo sitio, así que un solo interruptor mueve a los dos.
 *
 * `disableTransitionOnChange` apaga las transiciones durante el cambio. Sin
 * eso, al cambiar de tema solo se difuminan los elementos que traen
 * `transition-colors` puesto y el resto salta de golpe: la pantalla se
 * recolorea a dos tiempos. Cortando todas, cambia entera de una vez.
 */
export default function TemaProvider({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="data-theme"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}
