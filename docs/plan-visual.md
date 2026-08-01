# Plan de mejora visual de Kipu

Auditoría del 2026-07-31 y plan de trabajo por fases. Este archivo **sí se
versiona** (a diferencia de `bitacora.md`): es el contrato de lo que se va a
hacer, en qué orden y cómo deshacerlo.

Punto de retorno: etiqueta **`visual-base`** en `main`, creada antes de tocar
nada. `git diff visual-base` muestra siempre todo lo que ha cambiado desde
entonces; `git checkout visual-base` devuelve el proyecto a como se veía hoy.

---

## Diagnóstico

El sistema de diseño existe, pero casi nadie lo usa. No falta criterio: el
criterio está escrito en `globals.css` y las 25 pantallas fueron creciendo por
su cuenta.

| Lo declarado | La realidad |
|---|---|
| 1 radio (`--radius-app: 10px`) | **8 radios** distintos conviviendo |
| 1 curva `--ease-out` | usada en **2 de 168** transiciones |
| 1 botón de sistema (`BotonModal`) | **29 botones primarios** a mano, 2 px más anchos |
| 1 campo de formulario | **34 archivos** declaran su propio `inputCls` |

Dos hallazgos que son defectos, no inconsistencias:

1. **No existe un solo `:focus-visible`** en el proyecto. 42 `outline-none`
   reemplazados por un borde de 1 px, que no cumple WCAG 2.4.11.
2. **13 acciones de borrar/editar solo aparecen con `hover`**, sin
   `focus-within`: con teclado reciben foco pero siguen invisibles.

Auditorías completas de origen: sistema visual (tokens, tipografía, espaciado),
componentes (duplicación), pantallas (jerarquía y densidad) y accesibilidad.
Los conteos de abajo salen de ahí.

---

## Reglas de trabajo

- **Una rama por fase, apiladas**: cada una sale de la anterior, porque todas
  tocan los mismos archivos y ramas paralelas desde `main` chocarían. La mezcla
  a `main` se hace al final, en orden. Consecuencia a tener presente: se puede
  descartar desde el final hacia atrás, pero no quitar una de en medio
  conservando las de después.
- **Un commit por cambio con sentido propio**, para revertir una pieza suelta
  sin tirar la fase completa.
- **Fases 1 y 3 van con pantalla piloto**: se aplican primero a una sola
  pantalla, la revisas, y solo entonces se propaga. Son las dos que tocan todo
  a la vez y las más caras de deshacer a medias.
- Cada fase se verifica con typecheck, lint y build (`NEXT_DIST_DIR=.next-build
  npm run build`, para no tumbar el `next dev` abierto).

## Lo que NO se toca

- **Las tarjetas de plástico**: son la firma visual de la app y ya están
  afinadas (proporción CR80, cristal, metal opcional).
- **La matriz de Flujo** (`flujo-matriz.tsx`): es la única tabla bien resuelta
  —scroll horizontal, columna fija, aviso de deslizar— y sirve de modelo.
- **Los estados de carga**: 31 de 35 componentes ya son consistentes (verbo +
  `…` + `disabled`). Es lo más sólido de la app.

---

## Fase 0 · Red de seguridad

**Estado: hecha** (2026-07-31). Riesgo nulo, no tocó código de la app.

- Etiqueta **`visual-base`**, subida a GitHub. `git diff visual-base` muestra
  todo lo cambiado desde entonces.
- Este documento.
- **60 capturas de referencia** en `docs/capturas/base/` (ignoradas por git,
  viven en local, 9.2 MB):
  - 25 pantallas x 2 temas a 1440x900, a pagina completa.
  - 6 pantallas en movil (430x932): las que mas sufren de densidad.
  - Entrar y crear cuenta, capturadas en contexto aparte para no perder sesion.
  - Las tres variantes del detalle de cuenta (tarjeta, credito, debito), que es
    la pantalla con mas ramas.
- Nombre: `{claro|oscuro|movil}-{pantalla}.png`. Para comparar despues, basta
  repetir la corrida sobre la misma lista y poner las dos carpetas lado a lado.

> Aviso para las comparaciones: el toast de avisos aparece encima en algunas
> capturas (esquina inferior derecha). No es un defecto de la captura.

---

## Fase 1 · Cimientos

**Estado: hecha** (2026-07-31), en `feat/visual-f1-cimientos`, 68 archivos.
Capturas del después en `docs/capturas/f1/`.

Lo que quedó, medido en el navegador: curva propia en las 168 transiciones
(160 ms), `--muted` claro de 4.48 a 5.05:1, escala sin un solo tamaño
arbitrario, cuatro radios, tres elevaciones. El escalón `micro` (11 px) se
conservó a propósito: 114 textos viven en cajas de alto fijo.

- **Escala tipográfica**: de 9 tamaños con **142 arbitrarios** (`text-[10px]`
  ×26, `text-[11px]` ×114, `text-[13px]` ×2) a **6 escalones** con nombre.
- **Radios**: de 8 a 3 (control, panel, píldora). Hoy `rounded-xl` (49 usos) y
  `rounded-app` (79) se usan para la misma tarjeta, y chocan dentro del mismo
  archivo (`cuenta/[id]/page.tsx`, `proyectos/page.tsx`, `tareas-kanban.tsx`).
- **Sombras**: 3 elevaciones tokenizadas (reposo, flotante, modal). Hoy hay 27
  sombras sin criterio: dos popovers idénticos con `shadow-lg` y `shadow-sm`,
  tres cajas flotantes con tres elevaciones distintas.
- **Duraciones y curva**: aplicar `--ease-out` de verdad y tokenizar duraciones.
- **Espaciado**: una sola regla de padding de panel (hoy `p-3/p-4/p-5` mezclados
  dentro del mismo dashboard) y de separación de secciones (9 valores distintos).

**Arreglos de contraste que fallan AA en tema claro** (el oscuro está holgado):

| Token | Ratio actual | Dónde duele |
|---|---|---|
| `--success #059669` | **3.77:1** | cifras de entradas en Flujo y Cuentas |
| `--warning #d97706` | **3.19:1** | avisos |
| `--danger #e11d48` sobre `surface-2` | **4.23:1** | montos negativos |
| `bg-accent-soft/40` | ~4 % de alfa | **la alerta no leída**, el estado más importante de esa pantalla |
| `text-muted/50` | **1.99:1** | el cero de la matriz de flujo |

**Limpieza**: los bloques `[data-theme]` de `globals.css` (31 líneas) no los
activa nadie —los 13 colores están escritos 3 veces— y `--color-bg` no se usa
como utilidad ni una vez.

**Riesgo: alto en apariencia**, bajo en funcionamiento. Piloto en
`/finanzas/tarjetas`.

---

## Fase 2 · Foco y teclado

**Estado: hecha** (2026-07-31), en `feat/visual-f2-foco`, 44 archivos, apilada
sobre la Fase 1.

Verificado con teclado real: primer Tab = salto al contenido; anillo de 2 px
índigo con offset en los inputs; la acción oculta aparece al llegar a ella (29
tabuladores); el modal atrapa el foco y lo devuelve al botón que lo abrió; la
casilla se anuncia con nombre y estado en un objetivo de 32 px.

- Sistema de `:focus-visible` con anillo de 2 px y offset, en un solo lugar.
- `group-focus-within` en las 13 acciones que hoy solo aparecen con hover.
- Modales: `role="dialog"`, `aria-modal`, `aria-labelledby`, trampa de foco y
  devolución del foco al cerrar. Hoy se puede tabular al fondo.
- Checkbox de Pendientes (`tarea-item.tsx:35`): hoy es un `<button>` sin nombre
  ni estado; un lector de pantalla anuncia "botón" a secas. Es el control
  principal del módulo.
- Objetivos táctiles: 24 controles por debajo de 32 px, la mayoría en filas de
  lista y tarjetas.
- `aria-live` en los mensajes de error de formulario (hoy son mudos) y
  `aria-invalid`/`aria-describedby` para atar el error a su campo.
- Falta un `h1` en `cuenta/[id]` y no hay skip-link (la barra lateral son ~20
  enlaces que hay que tabular en cada página).

---

## Fase 3 · Componentes base

**Estado: hecha** (2026-07-31), en `feat/visual-f3-componentes`, apilada sobre
la Fase 2.

Lo que quedó fuera, a propósito y con motivo:
- **Los 132 paneles a `<Tarjeta>`**: convertir `<div>` en componente exige
  emparejar cierres, y hacerlo con expresiones regulares es donde se rompen
  cosas en silencio. Van en la Fase 4, que de todos modos toca pantalla por
  pantalla.
- **Cinco botones de contorno**: traen tamaños atados a su contexto (cuadrados
  de ícono, uno que iguala la altura de un input). Forzarlos a la matriz los
  rompería.

La más grande, y la que sostiene a la Fase 1: sin ella los tokens vuelven a
divergir en cuanto se agregue una pantalla.

Nuevos: `<Campo>`, `<Boton>`, `<Tarjeta>`, `<EstadoVacio>`, `<MensajeError>`,
`<PieFormulario>`.

| Absorbe | Cuánto |
|---|---|
| `inputCls` + `labelCls` | 34 + 24 declaraciones, **325 usos** |
| Botones inline | 47 cadenas (6 variantes del primario, 12 del outline, 5 de ícono) |
| Paneles | 132 ocurrencias en 13 combinaciones |
| Estados vacíos | 31, con 3 paddings distintos |
| Mensajes de error | 27 puntos, 5 marcados, 2 contratos de estado incompatibles |
| Pie de formulario | 16 + 17 botones "Cancelar" distintos |

Duplicación real que desaparece:

- Las 3 listas de archivados comparten ~70 % del código: **264 líneas → ~90**.
- `categoria-select` y `frente-select` son la misma máquina de estados escrita
  dos veces (347 líneas).
- `pago-button` y `pago-general-form`: el mismo formulario se ve distinto según
  por dónde entres (`text-[11px]` vs `text-xs` en las etiquetas).
- `module-placeholder.tsx` es código muerto: cero importaciones.

**Piloto**: un formulario y una pantalla antes de propagar.

---

## Fase 4 · Pantallas: jerarquía y densidad

**Estado: hecha** (2026-08-01), en `feat/visual-f4-pantallas`, apilada sobre la
Fase 3. Capturas en `docs/capturas/f4/`.

Decidido en el camino: **las acciones de fila se muestran siempre** (60 % de
opacidad, 100 % en hover). Escondidas tras el cursor eran inalcanzables en
pantalla táctil. Y **el tablero conserva su saludo** en vez de `PageHead`: ahí
el encabezado es contenido, no rótulo.

Queda para más adelante: los 132 paneles a `<Tarjeta>` —se hará por pantalla,
no con reemplazos masivos— y los cinco botones de contorno con tamaño propio.

Hereda de la Fase 3 los paneles a `<Tarjeta>` y los cinco botones de contorno
que quedaron con tamaño propio. Y una decisión pendiente: **8 componentes
esconden sus acciones hasta el hover y el resto las muestra siempre**. La
recomendación es mostrarlas siempre —en pantalla táctil no hay hover, así que
hoy esos botones son inalcanzables en el teléfono—, pero es decisión de diseño.

- Las **10 pantallas** que reimplementan el encabezado a mano pasan a
  `PageHead`. Consecuencias hoy: márgenes distintos (`mb-5` vs `mb-6`), el
  dashboard es el único `h1` sin ícono, `/pendientes` el único sin `anim-in`, y
  en `/agenda` el botón no baja de línea en móvil por falta de `flex-wrap`.
- **`/finanzas`**: 8 KPIs compitiendo por atención antes de la primera cuenta,
  todos con la misma jerarquía, y "Disponible", "Patrimonio neto" y "Activos"
  son parcialmente el mismo dato. Se define un dato principal.
- **Dashboard**: 8 bloques antes del contenido y seis enlaces "Ver →" del mismo
  tono compitiendo entre sí.
- **`cuenta/[id]` (crédito)**: 11-12 elementos antes de la lista de pagos, todos
  en `text-[11px]/text-sm` sin jerarquía que distinga el saldo del detalle.
- **Presupuesto**: su comparativa es una tabla hecha con `<div>`s, sin
  `overflow-x` ni columna fija — en angosto comprime la categoría en vez de
  desplazarse. Se resuelve como ya lo hace Flujo.
- **Estados vacíos**: unificar tono (hoy hay emoji en 3 sitios y neutro en el
  resto para el mismo tipo de mensaje) y arreglar que en dos pantallas el vacío
  **duplica el `PageHead`** y en `saldos` lo **borra**, dejando la pantalla sin
  título.
- Dos lenguajes de filtro conviviendo: píldoras en un grupo (`analisis`,
  `presupuesto`, `pendientes`, `flujo`) y chips redondos en otro (`alertas`,
  `pendientes`). Se elige uno.
- `creditos` no tiene sección de archivados: **un crédito archivado desaparece
  de su propia pantalla**. Y su botón "Registrar pago" no tiene guarda: se abre
  con la lista de destinos vacía.

---

## Fase 5 · Movimiento y detalle

**Estado: hecha** (2026-08-01), en `feat/visual-f5-movimiento`.

Parte ya había caído antes: la curva propia en todas las transiciones (Fase 1) y
`prefers-reduced-motion` completo (Fase 2). Aquí entraron las duraciones (nada
de interfaz por encima de 300 ms), el origen de los menús, el hover acotado a
punteros finos y los restos de `active:scale`.

Regla que queda escrita: **animar es para explicar un cambio, no para
adornar**. Lo que se ve muchas veces al día se anima menos, no más.

Según la guía de diseño de interacción (Emil Kowalski):

- Aplicar la curva fuerte a las 168 transiciones que hoy usan la de fábrica.
- Duraciones por tipo: 100-160 ms para press, 150-250 ms para menús, 200-300 ms
  para modales. Nada por encima de 300 ms en UI.
- Quitar los **10 `active:scale-[0.98]`** que pisan la regla global de 0.99 —
  uno de ellos está en el propio componente compartido, así que casi todos los
  botones de modal se hunden distinto al resto de la app.
- `transform-origin` en popovers (que escalen desde su disparador, no desde el
  centro); los modales se quedan centrados.
- Completar `prefers-reduced-motion`: hoy no cubre el `animate-spin` del push
  —única animación continua— ni 10 `transition-transform`.
- Nada de animación en acciones que se repiten muchas veces al día.

---

## Fase 6 · Identidad *(opcional)*

La única fase donde el desacuerdo sería de gusto y no de criterio, por eso va al
final y es opcional.

Hoy Kipu se ve como cualquier tablero índigo. La respuesta ya está dentro de la
app: **las tarjetas de plástico** son lo único que no se parece a nada más. La
propuesta sería extender ese lenguaje —materialidad, luz, la cifra en monoespacio
como protagonista— al resto, en vez de inventar una dirección nueva.

---

## Reglas del sistema

Lo que hay que saber para no volver a dispersar lo que ya se juntó. Cada pieza
vive en `src/components/ui/`.

### Cuándo es qué: elegir, filtrar o informar

Tres cosas que se parecen y no son lo mismo. El plan original decía «elegir uno»
entre los dos lenguajes de filtro; mirándolos de cerca son trabajos distintos y
lo correcto es nombrar cada uno.

| Si… | Va | Ejemplos |
|---|---|---|
| Pocas opciones **fijas** que se excluyen, todas a la vista | `Segmentado` + `clasesSegmento` | Lista/Tablero, Evento/Recordatorio, 3m/6m/12m, Cargo/Pago |
| Se filtra sobre un conjunto que **crece con los datos** del usuario | `clasesChipFiltro` | proyectos, etiquetas, tipos de alerta |
| No se toca: **dice algo** del renglón | `Chip` | "Liquidado", el proyecto, la prioridad, el plan |
| Es un **número** de badge | `Contador` | pendientes sin leer, elementos de un grupo |

Pendientes usa los tres a la vez y está bien: Lista/Tablero es una vista;
proyecto y etiqueta son filtros; el `0/2` de subtareas informa.

### Paneles, botones y filas

- Un panel es `Tarjeta` (o `clasesTarjeta()` si el panel es un `Link` o un
  `form`). Variantes: `hundida` para lo que *contiene* tarjetas, `tono="peligro"`
  cuando el panel **es** la advertencia.
- Un botón es `Boton` / `clasesBoton()`. `contorno` + `danger` es neutro en
  reposo y rojo al tocarlo, no rojo desde el principio.
- Una fila que esconde algo debajo usa `useDesplegable`: el mismo gesto abre y
  cierra, y la fila entera responde al toque. Si la fila no despliega sino que
  abre algo, `alClicDeFila`. En los dos casos la flecha o el título siguen siendo
  un botón de verdad: es el camino del teclado.

### Lo que se deja a mano, y por qué

No todo tiene que entrar al sistema. Lo que se quedó fuera lleva escrito el
motivo en el propio archivo:

- El «Hoy» del calendario y el «+» de subtareas: su alto está atado al vecino.
- «Solo desvincular» en pronósticos: es una opción con explicación debajo, no un
  botón de una línea.
- Las tarjetas de plástico y la tabla de Flujo: no son paneles.

---

## Bitácora de avance

Todas las fases están en `main` desde el 2026-08-01. La pila era lineal, así
que cada mezcla fue un avance directo, en orden, sin commits de mezcla.

Para volver atrás: `git revert` de los commits de una fase, o comparar contra su
etiqueta (`fase-1` … `fase-5`). `visual-base` sigue marcando el aspecto anterior
a todo esto.

| Fase | Rama | Estado | Mezclada |
|---|---|---|---|
| 0 · Red de seguridad | `feat/cambios-visuales` | **hecha** | ✅ en `main` |
| 1 · Cimientos | `feat/visual-f1-cimientos` | **hecha** | ✅ en `main` |
| 2 · Foco y teclado | `feat/visual-f2-foco` | **hecha** | ✅ en `main` |
| 3 · Componentes base | `feat/visual-f3-componentes` | **hecha** | ✅ en `main` |
| 4 · Pantallas | `feat/visual-f4-pantallas` | **hecha** | ✅ en `main` |
| 5 · Movimiento | `feat/visual-f5-movimiento` | **hecha** | ✅ en `main` |
| 6 · Identidad | — | opcional | — |

**Después de las fases**, en `feat/paneles-tarjeta` y `feat/chips-y-filtros`:
los 132 paneles y los botones de contorno que la Fase 3 dejó pendientes, el
desplegar/contraer tocando la fila, las subtareas, y el segmentado y los chips
de esta última tanda. Con eso el sistema de diseño queda completo: ya no hay
paneles, botones, filtros ni chips escritos a mano.
