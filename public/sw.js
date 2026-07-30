/* Service worker de Kipu: solo notificaciones.
 *
 * Corre en segundo plano, aunque Kipu esté cerrado, y es lo único que puede
 * recibir un push del navegador. A propósito NO cachea nada: meter caché aquí
 * es la forma más fácil de servir una versión vieja de la app sin darse cuenta.
 *
 * Se sirve desde /sw.js (raíz) para que su alcance cubra todo el sitio.
 */

// Tomar el control sin esperar a que se cierren las pestañas viejas: si no, un
// service worker recién instalado se queda inactivo hasta la siguiente visita.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    // Si el cuerpo no es JSON, al menos mostramos el texto.
    datos = { titulo: event.data ? event.data.text() : "Kipu" };
  }

  const titulo = datos.titulo || "Kipu";
  const opciones = {
    body: datos.detalle || "",
    icon: "/icon.svg",
    badge: "/icon.svg",
    // Con la misma etiqueta, un aviso repetido reemplaza al anterior en vez de
    // apilarse.
    tag: datos.tag || "kipu",
    data: { url: datos.url || "/alertas" },
  };

  event.waitUntil(self.registration.showNotification(titulo, opciones));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || "/alertas";

  // Si Kipu ya está abierto, se enfoca esa pestaña en vez de abrir otra.
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((ventanas) => {
        for (const v of ventanas) {
          if ("focus" in v) {
            v.navigate(destino);
            return v.focus();
          }
        }
        return self.clients.openWindow(destino);
      })
  );
});
