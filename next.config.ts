import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * `next build` y `next dev` escriben en la misma carpeta, así que compilar
   * mientras el servidor de desarrollo corre le cambia los chunks bajo los pies
   * a la pestaña que ya está abierta: la página se sigue viendo —el HTML vino
   * del servidor— pero no hidrata, y todo lo interactivo queda muerto hasta
   * recargar. Con `NEXT_DIST_DIR=.next-build npm run build` la verificación usa
   * su propia carpeta y no toca lo que el navegador tiene cargado.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
