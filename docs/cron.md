# Trabajos programados

Kipu genera y manda las alertas desde un endpoint que se dispara por HTTP. No es
un script suelto a propósito: así reusa tal cual el código de la app (mismo
TypeScript, mismos alias, mismo pool de Postgres) en vez de mantener una copia
aparte que se desincroniza.

```
GET|POST /api/cron/<tarea>
Authorization: Bearer $CRON_SECRET
```

Sin `CRON_SECRET` en el entorno el endpoint responde **503** y no hace nada:
apagado es mejor que abierto a cualquiera.

## Tareas

| Clave | Qué hace | Cada cuánto conviene |
|---|---|---|
| `alertas` | Genera las alertas que toquen para **todos** los usuarios y las manda por los canales prendidos | 15 minutos |

Para agregar una tarea: una entrada en `TAREAS` (`src/lib/cron/tareas.ts`). El
endpoint y la bitácora no se tocan.

## Cómo programarlo

**Linux / WSL** (`crontab -e`):

```cron
*/15 * * * * curl -fsS -H "Authorization: Bearer EL_SECRETO" http://localhost:3000/api/cron/alertas >/dev/null
```

**Windows** (Programador de tareas), acción → iniciar un programa:

```
powershell -NoProfile -Command "Invoke-RestMethod -Uri http://localhost:3000/api/cron/alertas -Headers @{Authorization='Bearer EL_SECRETO'}"
```

**En la nube** (Vercel Cron, GitHub Actions, cron-job.org): apuntar a la misma
URL con el header. Vercel manda el header solo si `CRON_SECRET` está en las
variables del proyecto.

## Cómo saber si está vivo

Cada corrida deja una fila en `cron_corridas` con el resumen y cuánto tardó. Un
cron que dejó de correr no avisa; esa tabla es la única forma de notarlo.

```sql
SELECT tarea, inicio, ok, resumen, error
  FROM cron_corridas ORDER BY inicio DESC LIMIT 20;
```

## Canales de envío

`src/lib/notificaciones/canales.ts` tiene el registro. Cada canal dice si está
configurado (por variables de entorno) y cómo manda. Hoy:

| Canal | Estado |
|---|---|
| `app` | Funciona: la alerta queda en el historial |
| `push` | Funciona: Web Push con VAPID, llega con Kipu cerrado (necesita HTTPS fuera de localhost) |
| `email` | Arma y manda el correo; falta la llave del servicio (`RESEND_API_KEY`) |
| `sms` | Declarado, sin transporte |

Los que no están configurados se registran como **omitidos con motivo**, no
fallan en silencio: en `alerta_envios` se ve exactamente qué faltó.

### Web Push

Ya está implementado: llaves VAPID + service worker (`public/sw.js`) + envío
desde el cron con `web-push`.

Lo que hay que saber:

- **Las tres piezas son gratuitas.** Las llaves VAPID se generan en local
  (`npx web-push generate-vapid-keys`), y el reparto lo hace el servicio de push
  del navegador —Google, Mozilla o Apple— sin cuenta ni cobro. Kipu **no le
  habla al dispositivo**: le habla a ese servicio, cuya URL viene en la
  suscripción.
- **Exige HTTPS**, salvo en `localhost`. Para que llegue a un teléfono, ese
  teléfono tiene que haber entrado al sitio por HTTPS con certificado válido.
- **En iPhone** funciona desde iOS 16.4, pero solo si el sitio se agrega a la
  pantalla de inicio. Desde Safari normal no llega.
- El servidor tiene que estar prendido cuando el cron dispara.

Variables: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y
`VAPID_SUBJECT` (un `mailto:` que identifica al responsable).

Se prende por dispositivo en **Perfil → Notificaciones**; ahí se pide el permiso
y se guarda la suscripción en `usuario_canales`. Si el servicio contesta 404 o
410 la suscripción caducó: se apaga el canal en vez de reintentar para siempre
contra un navegador que ya no existe.

### Correo

`src/lib/notificaciones/correo.ts` arma el mensaje (asunto, texto plano y HTML
con estilos en línea, que es lo único que respetan los clientes de correo) y lo
manda. Para prenderlo:

1. Verificar el dominio en el proveedor y crear el buzón, p. ej.
   `alerts.no-reply@zenso.mx`.
2. Poner en `.env.local`:
   ```
   RESEND_API_KEY=...
   ALERTAS_FROM=Kipu <alerts.no-reply@zenso.mx>
   APP_URL=https://kipu.tudominio.mx
   ```
3. En `usuario_canales`, prender `email` con el correo del usuario como
   `destino`.

`APP_URL` importa: de ahí salen los enlaces del correo, y con el valor por
defecto (`localhost`) no le sirven a nadie que lo abra en su teléfono.

El diseño vive en `armarCorreo()`; cambiarlo no toca el resto. El transporte se
elige por variables de entorno: hoy está implementado por HTTP (Resend, sin
dependencias); SMTP pediría instalar nodemailer.

### Agregar otro canal

Para implementar uno, se escribe su `enviar()` y se pone la variable de entorno
que lo activa. Lo demás ya está: `usuario_canales` guarda a dónde mandarle a
cada quien (correo, teléfono o la suscripción de push) y `alerta_envios` lleva
una fila por (alerta, canal) con índice único, así que el cron puede correr de
más sin mandar nada dos veces.

Reintentos: lo que quede en `fallido` se vuelve a intentar en la siguiente
vuelta; lo `omitido` no, porque no era para ese canal. Si mañana conectas el
correo, **no** se manda el atraso: solo lo nuevo, que es lo que uno quiere.
