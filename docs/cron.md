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
| `push` | A medias: el navegador avisa con Kipu abierto. Falta Web Push real (VAPID + service worker) |
| `email` | Declarado, sin transporte |
| `sms` | Declarado, sin transporte |

Los que no están configurados se registran como **omitidos con motivo**, no
fallan en silencio: en `alerta_envios` se ve exactamente qué faltó.

Para implementar uno, se escribe su `enviar()` y se pone la variable de entorno
que lo activa. Lo demás ya está: `usuario_canales` guarda a dónde mandarle a
cada quien (correo, teléfono o la suscripción de push) y `alerta_envios` lleva
una fila por (alerta, canal) con índice único, así que el cron puede correr de
más sin mandar nada dos veces.

Reintentos: lo que quede en `fallido` se vuelve a intentar en la siguiente
vuelta; lo `omitido` no, porque no era para ese canal. Si mañana conectas el
correo, **no** se manda el atraso: solo lo nuevo, que es lo que uno quiere.
