# Kipu

App para llevar **finanzas, agenda, pendientes y calendario**. Multiusuario
(cada quien ve solo lo suyo), pensada como producto de suscripción.

> **Nota Next.js 16:** esta versión trae cambios respecto a versiones previas.
> Ante la duda sobre una API, revisa `node_modules/next/dist/docs/` antes de
> escribir código (ver `AGENTS.md`).

## Stack
- **Next.js 16** (App Router, carpeta `src/`, Turbopack)
- **React 19** + **TypeScript**
- **Tailwind v4** — sin `tailwind.config`; los tokens viven en
  `src/app/globals.css` con `@theme inline`
- **lucide-react** para íconos
- **PostgreSQL** vía driver `pg` (SQL crudo, sin ORM)
- **shadcn** (Base UI) para componentes de catálogo — ver abajo
- **next-themes** para el selector claro/oscuro

Regla del proyecto: **no instalar dependencias hasta que se necesiten.**

### shadcn conviviendo con el sistema de Kipu
Los componentes se agregan con `npx shadcn@latest add <nombre>` y caen en
`src/components/ui/`. Kipu ya tenía su propia paleta y sus propios componentes,
así que shadcn **no manda**: se le puentea a lo que ya existe.
- Su `init` pisó `--accent`, `--muted` y `--border` con grises fijos, cambió la
  fuente por Geist y metió un `@layer base` que repintaba **todos** los bordes y
  el `body`. Está revertido. Si algún día se vuelve a correr `init`, hay que
  revisar el diff de `globals.css` y `layout.tsx` antes de darlo por bueno.
- Sus nombres de color (`--background`, `--primary`, `--card`…) apuntan a los
  tokens de Kipu, en el bloque "Puente hacia shadcn" de `globals.css`. Por eso
  sus componentes salen con los colores de Kipu y cambian de tema solos, sin
  bloque `.dark` aparte.
- **`bg-muted` hay que cambiarlo por `bg-surface-2`** al pegar un componente:
  en Kipu `muted` es color de texto gris y en shadcn es un fondo tenue, y como
  `bg-` y `text-` salen de la misma variable no hay mapeo que arregle eso. Lo
  mismo aplica a `accent`, que aquí es el índigo de marca y allá un resalte.
- `@custom-variant dark` apunta a `[data-theme="dark"]`, no a la clase `.dark`
  que trae shadcn de fábrica.

### Tema claro/oscuro
`TemaProvider` (`components/tema-provider.tsx`) escribe `data-theme` en el
`<html>` y de ahí lo recogen los bloques `[data-theme="light"]` / `["dark"]` que
ya vivían en `globals.css`. Tres estados: claro, oscuro y el del sistema (el de
fábrica). El control es `ui/selector-tema.tsx` y vive **dentro del menú de
perfil** de la barra lateral; tocarlo no cierra el menú.
- La preferencia se guarda en el navegador (`localStorage`), no en la BD: es de
  este dispositivo, no de la cuenta.
- El `<html>` lleva `suppressHydrationWarning` porque el tema se escribe antes
  de que React hidrate.
- `disableTransitionOnChange` apaga las transiciones mientras cambia: si no,
  solo se difuminan los elementos con `transition-colors` y el resto salta, y la
  pantalla se recolorea a dos tiempos.

## Cómo se corre
```bash
cp .env.example .env.local     # pon tu password de Postgres y un SESSION_SECRET
npm run db:setup               # crea la base "kipu" y las tablas (usa pg, no psql)
npm run db:auth                # crea usuarios + RLS y el usuario demo (gabo2495/12345)
npm run db:migrate             # migraciones incrementales (espejo, categorías, frentes, créditos…)

**Para verificar sin tumbar el `next dev` que esté corriendo**:
`NEXT_DIST_DIR=.next-build npm run build`. Compilar sobre `.next` mientras el
servidor de desarrollo corre le cambia los chunks bajo los pies a la pestaña
abierta: la página se sigue viendo, pero no hidrata y **todo lo interactivo
queda muerto hasta recargar**.
npm run db:seed                # datos demo (opcional)
npm run dev                    # http://localhost:3000
```

Respaldo de los datos, sin borrar nada:

```bash
npm run db:respaldo            # deja respaldos/kipu-<fecha>.json
```

`respaldos/` está en `.gitignore`: vive dentro del repo para tenerlo a la mano,
pero son datos reales (saldos, deudas, nombres de personas) y no van a GitHub.

Para dejar el sistema en blanco y capturar datos reales (deja respaldo JSON y
conserva la cuenta con sus preferencias):

```bash
node scripts/limpiar-datos.mjs --dry-run   # solo cuenta qué borraría
node scripts/limpiar-datos.mjs
```

## Autenticación y multiusuario
- Login en `/login`; sesión en cookie firmada HMAC (`src/lib/session.ts`),
  contraseñas con scrypt nativo (`src/lib/auth.ts`). Demo: `gabo2495` / `12345`.
- **Aislamiento por usuario vía Row-Level Security de Postgres**: cada tabla de
  datos tiene `usuario_id` + policy `aislamiento`. `db.ts` (`query`/`withTx`)
  fija `app.usuario_id` desde la sesión en cada llamada, así todas las queries
  quedan acotadas al usuario sin filtros manuales. **`src/proxy.ts`** (en Next 16
  el middleware se llama así) redirige a `/login` sin sesión. Perfil, avisos y
  cambio de contraseña en `/perfil`; planes en `/planes`.
- Requiere `SESSION_SECRET` en `.env.local` (hex de 64 chars).

## Base de datos
- Postgres corre **en Windows**; Kipu corre en **WSL**. La conexión usa la IP
  del host de Windows (`DATABASE_URL` en `.env.local`).
- Esa IP puede **cambiar al reiniciar WSL**. Si falla la conexión:
  `grep nameserver /etc/resolv.conf` y actualiza `DATABASE_URL`.
- El esquema vive en `sql/schema.sql`. Toda escritura va por **Server Actions**
  (`app/*/actions.ts`) + `revalidatePath()`. Nunca concatenar SQL: siempre
  parametrizado con `query(text, params)` de `src/lib/db.ts`.

## Estructura
```
src/
├── app/
│   ├── layout.tsx          shell: sidebar + main + contexto de categorías
│   ├── page.tsx            dashboard
│   ├── globals.css         tokens de tema (claro/oscuro) + Tailwind
│   ├── proxy.ts            (en src/) guardia de sesión
│   ├── finanzas/           cuentas, tarjetas, créditos, MSI, ingresos, egresos,
│   │                       por cobrar, pagos, saldos, recurrentes, pronósticos,
│   │                       flujo, presupuesto, análisis  (+ actions.ts por área)
│   ├── agenda/  calendario/  pendientes/  proyectos/
│   └── perfil/  planes/  login/  registro/
├── components/
│   ├── finanzas/           formularios y tarjetas del módulo
│   ├── pendientes/  calendario/  auth/
│   └── ui/                 modal, boton-modal, confirm, page-head, segmented-bar
└── lib/
    ├── db.ts               pool de Postgres, query()/withTx() con RLS
    ├── finanzas/
    │   ├── dominio.ts      catálogos y helpers puros (sin BD)
    │   ├── categorias.ts   catálogo = base + las del usuario (toca BD)
    │   ├── queries.ts      todas las lecturas del módulo
    │   ├── cobros.ts       núcleo del cobro de un por-cobrar
    │   └── fx.ts           tipo de cambio (Frankfurter) con caché
    ├── agenda.ts  tareas.ts  auth.ts  session.ts  nav.ts
```

### Barra lateral en pantallas chicas
Debajo de `lg` la barra se queda como **riel de íconos** (56 px) y se despliega
al tocar cualquiera; el segundo toque ya navega. Al desplegarse va encima del
contenido, con una capa que la cierra al tocar fuera.
- Lo visual lo resuelve CSS con `lg:`, no JS: el estado arranca cerrado en
  servidor y cliente, así que no hay desajuste al hidratar. El ancho de pantalla
  se consulta con `matchMedia` **dentro del manejador**, nunca al renderizar.
- En el riel no se ve el encabezado de cada grupo, así que tampoco hay cómo
  desplegarlo: ahí se muestran todos los íconos aunque el grupo esté cerrado. Con
  la barra ancha —escritorio o desplegada— sí manda el colapso.
- Los badges no caben en el riel: se sustituyen por un punto.

## Convenciones
- Español (México) en UI y textos.
- Módulos nuevos: agrega la entrada en `src/lib/nav.ts` y crea
  `src/app/<modulo>/page.tsx`.
- Páginas que leen de la BD: `export const dynamic = "force-dynamic"`.
- **El movimiento no se apaga con `prefers-reduced-motion`**, y es una decisión
  tomada, no un olvido: lo que se mueve en Kipu es corto y chico —entradas de
  200 ms, un levantón de 4 px, un destello que cruza una vez— y es parte de
  cómo se lee la app. Si algún día entra una animación **larga, en bucle o de
  recorrido amplio**, esa sí tiene que respetarla: el criterio es el tamaño y
  la duración del movimiento, no la preferencia en sí.
- **No usar Playwright/navegador por defecto.** No lo traigas para verificar cada
  cambio — gasta tiempo. Úsalo solo si el usuario lo pide, o si hay un **error
  persistente** que no se puede diagnosticar de otra forma; en ese caso,
  propónselo antes. Para verificar, prefiere typecheck/lint, curl y consultas
  directas a la BD.

## Estado
- ✅ Login, multiusuario con RLS, perfil, planes (Free/Pro/Elite) y avisos.
- ✅ **Finanzas** completo: cuentas (débito, efectivo, inversión, tarjeta,
  crédito, préstamo) con saldos derivados y multi-divisa; movimientos; por cobrar
  con cobros a meses; MSI; recurrentes; pronósticos; presupuesto con filas
  propias; flujo semanal; análisis; agenda de pagos.
- ✅ **Pendientes** (con pago que se refleja en finanzas), **Proyectos**,
  **Agenda** y **Calendario**.

### Repeticiones de la agenda
Una fila de `agenda_eventos` guarda **la regla**, no cada ocurrencia.
`src/lib/agenda-repetir.ts` la expande a fechas concretas de un rango (puro, en
UTC sobre ISO; sin BD). Todas las lecturas de `src/lib/agenda.ts` devuelven ya
expandido: `fecha` es el día de **esa** ocurrencia y `fecha_inicio` el arranque
de la serie — al editar se manda `fecha_inicio`, si no la serie se recorre.
- El calendario expande todo el rango que muestra; las vistas de “próximos”
  llegan a 90 días y, de lo que quede más allá, agregan la siguiente ocurrencia.
- `repetir_hasta` = fin de la serie (NULL = sin fin). `repetir_excepciones` =
  días que el usuario quitó uno por uno (`omitirOcurrenciaAction`).
- Un día 31 (o un 29 de febrero) **se recorre al último día** de los meses que
  no llegan a ese día: “cada 31” cae el 30 en abril y el 28 en febrero, para que
  ningún mes se quede sin su ocurrencia. El ancla no se pierde (marzo vuelve al
  31). Al guardar, el formulario lo confirma con un pop-up
  (`seAjustaAlFinDeMes`).
- Las listas llevan `key={`${e.id}-${e.fecha}`}`: el id ya no es único.

### Historial de alertas (`/alertas`)
La tabla `alertas` guarda los avisos para poder verlos después; antes se
calculaban al vuelo y se perdían. `generarAlertas()` (`lib/alertas.ts`) registra
las que ya tocan y todavía no existen, desde cuatro fuentes: **agenda** (evento
y recordatorio, con su antelación), **pagos** (agenda de pagos vencida o de hoy),
**pendientes** (fecha límite cumplida) y **cobros** (por cobrar vencido).
- La **`clave`** (`evento:34:2026-07-30`) tiene índice único: volver a generar no
  duplica. Solo se mira hacia atrás `DIAS_ATRAS` días.
- Corre desde el layout, antes de contar, con un **throttle de 60 s por usuario**
  para no rehacerlo en cada navegación.
- Las horas se manejan como **reloj de pared de México** (`"YYYY-MM-DD HH:MM"`) y
  Postgres las convierte con `AT TIME ZONE 'America/Mexico_City'`. Así el
  resultado no depende del huso en que corra el servidor; al leer se devuelven ya
  formateadas (TIMESTAMPTZ llegaría como `Date`, no como string).
- El badge de la barra lateral cuenta las no leídas y se topa en **99+**
  (`textoBadge` en **`lib/alertas-ui.ts`**, que es puro: la barra es cliente).

**Reglas configurables** (`alerta_reglas`, catálogo puro en `lib/alerta-reglas.ts`):
el usuario decide de qué quiere que se le avise y con cuánta anticipación.
Clases: `pago_proximo`, `cobro_proximo`, `tarjeta_pago`, `tarjeta_corte`,
`tarjeta_uso` (umbral en % de la línea) y `credito_pago` (mensualidad). Se
configuran con el botón **Alertas** de Agenda de pagos, Por cobrar y la ficha de
cada tarjeta, crédito o préstamo.
- `objetivo_id` nulo = aplica a todo lo de esa clase; con id = solo a esa
  cuenta, y **la específica le gana a la global**.
- Hay a lo más **una regla por clase y objetivo** (índice único), así que
  configurar es editar: el `INSERT` va con `ON CONFLICT DO UPDATE`.
- `tarjeta_uso` avisa **una sola vez**: al insertarse la alerta, el generador
  apaga la regla (`activa = false`) y el usuario la vuelve a prender cuando
  quiera. Solo se apaga si la alerta de verdad entró (el `INSERT` va con
  `RETURNING clave`, así una repetida no apaga nada).
- Cada regla dice si además manda **notificación del sistema**; eso se guarda en
  `alertas.push` al generar, para que el navegador no tenga que releer la regla.

**Aviso en pantalla**: `components/alertas/avisos.tsx` (montado en el layout)
pregunta cada minuto por las alertas sin leer y vigentes, muestra el toast y —si
la alerta trae `push` y hay permiso— lanza la notificación del sistema. Esa
misma llamada corre el generador, así una pestaña abierta sigue avisando sin
navegar. **Sin la pestaña abierta no llega nada**: para eso haría falta push con
service worker y algo que lo dispare, que no existe todavía.

### Alertas de la agenda
`alerta_minutos` es la antelación del aviso. Quien decide **cuándo suena** es el
navegador, con el reloj del usuario: `avisosDeAgendaAction()` manda lo que trae
alerta en los próximos 8 días y `AvisosAgenda` (montado en el layout) compara
contra la hora local cada 30 s, recargando la lista cada 10 min y al volver a la
pestaña. Así no hay que adivinar el huso horario en el servidor.
- `instanteAlerta()` (`agenda-ui.ts`) arma el momento con `Date` **local**. Lo
  de todo el día (o sin hora) avisa a las 09:00.
- Un aviso se identifica por `id:fecha`, así que cada ocurrencia de una serie
  avisa por separado. Lo descartado se guarda en `localStorage`.
- Si pasaron más de 12 h del momento del aviso, ya no se muestra.
- El aviso del sistema necesita permiso del navegador (por dispositivo): se pide
  desde el toast o en Perfil → Notificaciones. Sin permiso solo se ve dentro de
  Kipu; sin la pestaña abierta no hay aviso (no hay push todavía).

### El ancla de saldo
Los saldos de débito, efectivo, inversión y **tarjeta** no se guardan: se
derivan. Capturar un saldo (**Actualizar saldos**, o al dar de alta la cuenta)
fija el **ancla** —`opening_balance_centavos`, `opening_date` y
`opening_set_at`— y de ahí el saldo es *ancla + lo que pasó después*.
- Qué cuenta como "después" lo decide **`posteriorAlAncla()`** en `queries.ts`,
  usado por las cinco consultas que derivan saldo. Comparar solo fechas no
  alcanza el día en que se captura: capturas a las 9 am, compras a mediodía y
  esas compras traen la fecha de hoy igual que el ancla, así que quedaban fuera
  y el saldo se congelaba hasta el día siguiente. El desempate del mismo día es
  la **hora de captura** (`created_at`), no la fecha del movimiento.
- Lo de fecha anterior al ancla **nunca** mueve el saldo: es historia, ya está
  dentro de esa cifra. Sí sigue contando como gasto en presupuesto y análisis
  — no se pierde, solo no se cuenta dos veces.
- `opening_set_at` NULL = ancla sin hora (las de antes de la columna): todo ese
  día queda dentro, que es como se comportaba antes.
- Un `credito`/`prestamo` no lleva ancla: su saldo lo mueven sus pagos.

### Bienes (casa, auto, terreno)
`kind = 'bien'`: vale dinero y **suma al patrimonio**, pero no es dinero
disponible. No tiene movimientos, no entra en traspasos ni en pagos; su valor se
captura y se actualiza en “Actualizar saldos”. `esBien()` / `sumaPatrimonio()`
en `dominio.ts` — el patrimonio (`accountsOverview`, `getFinancialKpis`) usa
`sumaPatrimonio`, mientras `esActivo`/`esLiquida` siguen significando “de aquí
puedo mover dinero”. Un bien se puede ligar al crédito que lo financia
(`bien_credito_id`) y entonces la ficha muestra el capital propio
(valor − deuda) en los dos lados.

### Créditos y préstamos
`credito` = crédito de institución (mensualidades, seguros); `prestamo` = alguien
te prestó (abonos libres). En la UI, para un crédito el campo del **frente** se
convierte en **tipo de crédito** (`credit_type`: personal, nómina, automotriz,
hipotecario, empresarial, otro) y el frente se deriva (`frenteDeCredito`).
Ninguno de los dos tiene Ingresos/Egresos: solo **pagos** y **ajustes**.

Cómo se mantiene correcto el saldo (`src/lib/finanzas/creditos.ts`):
- **Kipu no estima ni proyecta nada.** No hay tabla de amortización ni cálculo
  de intereses: el saldo se mueve solo con lo que el usuario registra. La tasa
  y el CAT son datos informativos.
- Al **registrar un pago** se captura el desglose **como lo trae el estado de
  cuenta**: capital, intereses y los conceptos que el usuario nombre (seguros,
  comisiones), con filas que se agregan/quitan. El desglose no puede pasar del
  monto total; lo que falte queda como “Sin desglosar”. El saldo baja
  exactamente el capital capturado. Sin desglose, todo baja capital.
- Los conceptos del último pago (nombre y monto) son la **plantilla** del
  siguiente; viven en `credit_payments.desglose` (JSONB).
- En el mismo pago se puede capturar la **próxima mensualidad**
  (`next_due_amount_centavos`), que es la que usa la agenda de pagos. Si no se
  captura, se toma el monto de ese pago.
- **Cotejar con el banco** guarda un corte en `credit_snapshots` con el saldo
  real y el que Kipu traía, y ajusta el saldo. El banco siempre gana.
- Cada pago se puede deshacer: el capital regresa al saldo.
- `financial_accounts.balance_centavos` es el saldo vigente y solo lo mueven
  esas funciones.

### Pendientes: etiquetas, dependencias y bloques de tiempo
- **Etiquetas** (`etiquetas` + `tarea_etiquetas`): se escriben en el formulario
  y las que no existen se crean solas. `getEtiquetas()` solo lista las que
  tienen alguna tarea, así una etiqueta con typo desaparece sola al quitarla de
  la última tarea. Filtro por etiqueta en `/pendientes?etiqueta=<id>`.
- **Dependencias** (`tarea_dependencias`): “esta va después de aquella”. Si algo
  de lo que depende sigue abierto, la tarea sale **bloqueada** (candado). Se
  puede completar igual, pero preguntando: la dependencia es guía, no traba. Al
  guardar se descarta la auto-dependencia y el ciclo A→B→A.
- **Bloques de tiempo** (`bloques_tiempo`): ratos apartados para trabajar una
  tarea (varios por tarea). Aparecen en el calendario como `kind: "bloque"`.
  Si el bloque se encima con otro se avisa, pero no se impide.
- `estaBloqueada()` vive en **`lib/tareas-ui.ts`**, no en `tareas.ts`: importar
  algo con valor (no solo tipos) desde `tareas.ts` en un componente de cliente
  arrastra `db.ts` → `next/headers` al bundle y **rompe el build**.

### Tarjetas con pinta de plástico
Lo que en la vida real es un plástico (débito y tarjeta de crédito) se pinta
como tal: degradado de dos tonos, brillo diagonal, sombra y levantón en hover.
El resto de cuentas (efectivo, inversión, crédito, bien) queda en la tarjeta
neutra de siempre.
- `components/finanzas/tarjeta-plastico.tsx` es la caja; la usan **Cuentas y
  Tarjetas**, para no tener el degradado definido en dos lugares.
- Proporción **ISO/IEC 7810 ID-1 (CR80)**, 85.60 × 53.98 mm, en `globals.css`.
  Como el alto queda fijo, el contenido va en tres franjas —encabezado, número
  al centro y pie con saldo— y las líneas largas van en versión corta: lo que no
  quepa se corta sin avisar. El ancho es `clamp(302px, 24vw, 370px)` y la
  rejilla es **flex**, no grid: con `grid` + `1fr` la columna se ensancha cuando
  caben menos, así que la tarjeta *crecía* al achicar la pantalla.
- Los botones (paleta, editar, archivar) viven en `acciones-tarjeta.tsx`, que
  usan Cuentas y Tarjetas. Van arriba a la derecha y **necesitan
  `pointer-events-auto`**: el encabezado está en `pointer-events-none` para que
  el clic caiga en el enlace que cubre la tarjeta, y sin eso quedan inertes.
- **`Modal` se monta en el `body` con `createPortal`**: la tarjeta recorta con
  `overflow: hidden`, así que un modal declarado dentro salía cortado.
- El selector de color solo pinta la vista previa; **guarda hasta “Guardar”**, y
  cancelar descarta. Eso incluye “Color por defecto”: marca la intención y se
  escribe (como NULL) al guardar, igual que cualquier otro color.
- **Acabado metálico** (`metalico`, default TRUE): la línea fina de luz que
  cruza la tarjeta y el destello del hover. Apagado queda el lavado suave, que
  es como se ve un plástico mate. Las capas de reflejo viven en
  `reflejoTarjeta()` para que la vista previa del modal enseñe exactamente lo
  mismo que la tarjeta; el destello es `.tarjeta-plastico.metal::after`.
- Estilos en `lib/finanzas/tarjeta-estilos.ts` (puro): cinco de fábrica —azul,
  verde, plateado, dorado, acero— más personalizado de dos tonos, con el botón
  de paleta en cada tarjeta (`estilo-tarjeta.tsx`).
- **Solo tonos claros**: el contenido va en oscuro encima, así que un fondo
  oscuro lo dejaría ilegible. Los tonos por debajo de 0.45 de luminancia se
  **aclaran** en vez de rechazarse (`aclarar()`), avisando en el modal. La
  validación se repite en la acción: el cliente no es la última palabra.
- La sombra y el hover viven en `globals.css` (`.tarjeta-plastico`), **no** en
  clases arbitrarias de Tailwind: con paréntesis y comas dentro de `rgba()` esas
  clases no siempre se generan, y una sombra que no sale es difícil de notar.
- El destello tiene su propio interruptor, por tarjeta: existe solo con el
  **acabado metálico**, que se prende y apaga desde el botón de paleta.
- `color_a`/`color_b` en `financial_accounts`; NULL = el degradado por defecto
  del tipo de cuenta, así que las cuentas viejas no necesitan nada.
- El detalle de una cuenta se abre desde tres pantallas, así que el enlace de
  volver sigue a `?de=tarjetas|creditos` y cae a **Cuentas** cuando no viene:
  quien entró por Tarjetas espera regresar a Tarjetas.
- Toda caja con scroll propio lleva **`.scroll-estable`** (`globals.css`): el
  hueco de la barra se reserva aunque no haya barra, para que el contenido no
  se recorra al aparecer. Va delgada (8 px) justo porque el hueco es
  permanente. Listas largas: `ui/lista-ver-mas.tsx` recorta a los primeros y
  despliega el resto dentro de esa caja.
- `NuevaCuentaForm` acepta `kinds` para limitar los tipos: desde **Tarjetas**
  solo débito y crédito; desde **Créditos**, solo crédito y préstamo.

### Pagar una tarjeta o un crédito
`PagoGeneralForm` (botón **Registrar pago**) vive en Agenda de pagos, Tarjetas y
Créditos, y también como atajo al pie del alta de ingreso. Antes había que
entrar a la ficha de cada cuenta.
- **Un ingreso no entra a una tarjeta**: el selector de cuenta destino de un
  ingreso solo ofrece cuentas de las que puedes disponer (`esActivo`). Meterlo a
  la tarjeta sería contarlo dos veces — el dinero llega a algún lado y de ahí se
  paga, que es un pago, no un ingreso.
- `getResumenPagos()` calcula el **pago para no generar intereses** =
  saldo con que cerró el último corte − las mensualidades de MSI que todavía no
  vencen (esas tienen su propio calendario). Se muestra con las fechas de corte
  y límite, y **avisando que sale de lo capturado en Kipu**.
- `ciclosDeTarjeta()` resuelve las fechas: la límite de pago es el primer
  `due_day` **después** del corte, por eso cae al mes siguiente cuando el día de
  pago es menor que el de corte.
- El atajo del ingreso va como **hermano** del formulario, no dentro: un
  `<form>` dentro de otro es HTML inválido y rompe la hidratación.

### Un gasto repartido entre varios deudores
`receivables.egreso_id` apunta al gasto del que salió la deuda. Está en la
deuda y no en el gasto justamente para que **N personas puedan deber partes del
mismo gasto**: pagaste la cena de cuatro y cada quien te debe lo suyo.
- `financial_events.receivable_id` ya **solo** vale para los abonos (ingresos
  que bajan una deuda). En un egreso no se lee.
- **La suma de las deudas no puede pasar del gasto**, y se cuenta contra el
  **total original** de cada una (lo que falta + lo cobrado). Con lo que falta,
  el hueco crecería solo conforme te pagan y cabría un deudor de más.
  `huecoDelEgreso()` en `lib/finanzas/cobros.ts`.
- Se bloquea al enlazar; si el descuadre aparece después —bajaste el monto del
  gasto— se avisa sin bloquear: impedir corregir un gasto real es peor.
- Al editar un egreso, su monto solo se copia a la deuda cuando hay **una
  sola** y está intacta. Con varias, copiarle el total a cada una multiplicaría
  la deuda por el número de deudores.
- **Tu parte no se captura, se calcula**: gasto − suma de las deudas. Un campo
  menos y es imposible descuadrar. El repartidor vive en el alta del egreso
  (`reparto-deudores.tsx`) y manda `reparto_nombre` / `reparto_monto` en
  paralelo.
- **Del gasto espejo, tu parte SÍ cuenta como gasto tuyo.** Antes se excluía la
  categoría entera de la capacidad de ahorro, porque espejo significaba "todo
  lo debe otro"; con reparto eso inflaba el ahorro por dinero que sí salió.
  Ahora se resta solo lo respaldado por deudas (`cubiertoPorDeudas` en
  `getBudgetComparison`).
- **Un ingreso que llegó antes que la deuda** se cuelga después
  (`enlazarIngresoComoCobro`): te adelantaron su parte del viaje y ese dinero ya
  estaba capturado. No crea movimiento, solo lo cuenta como abono.
- **El egreso es lo que salió de la cuenta, no el neto.** Si el viaje costó
  15,000 y alguien te adelantó 2,000, el egreso son 15,000 y el adelanto es un
  ingreso aparte. Los 13,000 de "llevo desembolsado" son un derivado.

### Dinero por proyecto
`financial_events.proyecto_id` y `card_transactions.proyecto_id`: un movimiento
puede pertenecer a un proyecto. El selector es opcional y sale en los
formularios de ingreso, egreso y cargo a tarjeta (usa el contexto de proyectos
que ya provee el layout, así que no hay props que pasar).
- `getFinanzasPorProyecto()` (`lib/tareas.ts`) suma **movimientos + cargos a
  tarjeta**; un proyecto pagado con tarjeta si no saldría en ceros. **No** cuenta
  traspasos, cancelados, pronósticos ni pagos de la tarjeta (esos son traspaso
  de deuda, no gasto nuevo).
- El pago de un pendiente **hereda el proyecto de su tarea**; la migración
  rescató los que ya existían leyendo `metadata->>'tarea_id'`.
- `/finanzas/egresos?proyecto=<id>` filtra, y ahí la ventana de fechas se
  abre a 10 años: un proyecto puede haber empezado hace mucho.
- Al borrar un proyecto el movimiento se queda (`ON DELETE SET NULL`): es dinero
  que sí salió, solo pierde la etiqueta.
- Ojo al editar un movimiento: el formulario de edición es más corto que el de
  alta, así que la acción **solo actualiza los campos que el formulario mandó**
  (`fd.has(...)`). Sin eso, guardar desde ahí borraba en silencio lo que no se
  veía en pantalla.

### Trabajos programados y canales de envío
Ver **`docs/cron.md`** para el detalle operativo (crontab, Windows, la nube).

- `GET|POST /api/cron/<tarea>` con `Authorization: Bearer $CRON_SECRET`. Sin el
  secreto responde 503. Está exento del guardia de sesión en `proxy.ts`: entra
  sin cookie y se autentica con su propio secreto.
- Es un endpoint y no un script para **reusar el código de la app** en vez de
  mantener una copia en `.mjs` que se desincroniza.
- Tareas en `lib/cron/tareas.ts`. Agregar una es una entrada en `TAREAS`.
- **`comoUsuario()`** (`lib/usuario-actual.ts`) es la pieza clave: el cron no
  tiene sesión, así que fija el usuario en un `AsyncLocalStorage` y `db.ts` lo
  prefiere sobre la cookie. Por eso las consultas de siempre —pensadas para una
  petición del navegador— funcionan bajo cron sin tocarles nada.
- Cada corrida queda en `cron_corridas`. Un cron que se murió no avisa; esa
  tabla es la única forma de notarlo.
- Canales en `lib/notificaciones/canales.ts`: `app` y `push` entregan de verdad;
  `email` arma y manda el correo pero le falta la llave del servicio; `sms` está
  declarado sin transporte. Los no configurados se registran como **omitidos con
  motivo**, no fallan en silencio.
- **Web Push** (`lib/notificaciones/push.ts` + `public/sw.js`): VAPID gratis y
  generado en local; el reparto lo hace el servicio del navegador. Exige HTTPS
  fuera de localhost. Se prende por dispositivo en Perfil → Notificaciones.
  `/sw.js` está exento del guardia de sesión: el navegador lo pide por su cuenta.
- El correo se arma en `lib/notificaciones/correo.ts`; el diseño está ahí y el
  transporte se elige por entorno (`RESEND_API_KEY`).
- `alerta_envios` lleva una fila por (alerta, canal) con índice único: el cron
  puede correr de más sin mandar nada dos veces. Lo `fallido` se reintenta, lo
  `omitido` no.

## Lo que NO hace todavía
- Cobro real de la suscripción: `/planes` cambia el plan sin pasarela.
- Sin despliegue a producción (corre local).
