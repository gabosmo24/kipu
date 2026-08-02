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

  /**
   * La pantalla de Egresos vivía en `/finanzas/movimientos` mientras que en la
   * barra y en su propio título decía "Egresos". Se renombró la ruta para que
   * coincida, y esto deja viva la vieja: un marcador o un enlace guardado
   * seguiría apuntando ahí. Next arrastra solo la cadena de consulta, así que
   * `?proyecto=<id>` —el filtro por proyecto— llega completo.
   *
   * `permanent: false` (307) y no 308 a propósito: un permanente se queda
   * cacheado en el navegador para siempre, y si algún día la ruta vuelve a
   * cambiar habría que pelearse con esa caché. Aquí no hay SEO que ganar —la
   * app va detrás de login—, así que no compensa.
   */
  async redirects() {
    return [
      {
        source: "/finanzas/movimientos",
        destination: "/finanzas/egresos",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
