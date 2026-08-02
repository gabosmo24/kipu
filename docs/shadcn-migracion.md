# Qué conviene migrar a shadcn, y qué no

Análisis de los 101 componentes de Kipu contra las 123 piezas del registro de
shadcn. **Nada de esto está implementado**: es la lista para decidir.

## El criterio

shadcn no vende estilos —los de Kipu ya están más afinados que los suyos, y son
los que se quedan—. Lo que vende es **comportamiento difícil de escribir bien**:
manejo del foco, navegación con teclado, cableado de ARIA, posicionamiento que
esquiva los bordes de la pantalla, bloqueo del scroll, typeahead.

De ahí sale la regla que ordena toda la lista:

> Migrar donde el componente **encierra comportamiento**, sobre todo si ese
> comportamiento está escrito a mano o falta. No migrar lo que solo es un
> puñado de clases de Tailwind con un nombre.

Y un segundo criterio que cambia mucho las cuentas: **lo que cuesta migrar no es
el número de usos, es el número de archivos que hay que tocar.** Donde Kipu
tiene una envoltura propia con API propia, se le puede cambiar el motor por
dentro sin que ningún sitio de llamada se entere. Ahí migrar cuesta un archivo,
no treinta.

## Resumen

| Componente de Kipu | Usos | Pieza de shadcn | ¿Conviene? |
|---|---|---|---|
| `ui/modal.tsx` | 33 | `dialog` | **Sí, lo primero** |
| `ui/confirm.tsx` | 19 | `alert-dialog` | **Sí** |
| `deudor-input.tsx` | 1 | `combobox` | **Sí** |
| `<select>` nativos | 26 | `native-select` / `select` | Parcial |
| `avisos.tsx` | 1 | ~~`sonner`~~ → `toast` | ✅ Hecho (`e91e4f8`) |
| `ui/segmentado.tsx` | 12 | `toggle-group` | Mejor arréglalo en casa |
| `ui/desplegable.tsx` | 8 | `collapsible` | Solo si quieres la animación |
| `title=` (íconos solos) | 48 | `tooltip` | Solo casos puntuales |
| `ui/paneles.tsx` | 46 | `card` / `empty` | **No** |
| `ui/boton.tsx` | 38 | `button` | **No** |
| `ui/campo.tsx` | 34 | `field` | **No** |
| `ui/chip.tsx` | 17 | `badge` | **No** |
| `ui/lista-ordenable.tsx` | 5 | — | No existe |
| `calendario-cliente.tsx` | 1 | `calendar` | **No** (otro problema) |
| `saldo-sparkline` / `flujo-matriz` | 2 | `chart` | **No** |
| `input type="date"` | 21 | `calendar` + `popover` | **No** |
| `page-head`, `pie-formulario`, `bloque-datos`, `segmented-bar`, `lista-ver-mas` | 62 | — | **No** |

---

## Sí conviene

### 1. `ui/modal.tsx` → `dialog` — el de mayor ganancia y menor costo

Es el que tiene escrito a mano lo más delicado de la app: portal, trampa de
foco, devolución del foco al cerrar, Escape, bloqueo del scroll, `aria-modal` y
`aria-labelledby`. Son unas 50 líneas, y tienen huecos reales:

- **La trampa de foco se salta lo que esté en `position: fixed`.** Filtra por
  `el.offsetParent !== null` para descartar lo oculto, pero un elemento fijo
  también tiene `offsetParent` nulo. Cualquier control fijo dentro de un modal
  queda fuera del recorrido del tabulador.
- **El fondo no queda inerte.** No se le pone `inert` ni `aria-hidden` a lo de
  atrás, así que un lector de pantalla puede seguir recorriendo la página
  detrás del diálogo aunque el tabulador ya no llegue.
- **Dos modales encimados se pelean por el scroll.** El bloqueo se guarda en
  `document.documentElement.style.overflow`, y al cerrar el de adentro lo
  limpia mientras el de afuera sigue abierto.
- No compensa el ancho de la barra de scroll al bloquearla (aquí se disimula
  porque `scrollbar-gutter: stable` ya reserva el hueco, pero es frágil).

Base UI resuelve las cuatro.

**Lo que cuesta:** un archivo. La API de `Modal` (`open`, `onClose`, `title`,
`icon`, `tone`, `wide`) y el contexto `useModalClose()` se quedan igual; solo
cambia lo de adentro. Los 33 sitios de llamada no se tocan.

### 2. `ui/confirm.tsx` → `alert-dialog`

Misma historia y además **la trampa de foco está copiada** de `modal.tsx`, ya
divergida: aquí busca solo `button:not([disabled])`, allá busca enlaces, inputs
y `[tabindex]`. Dos copias de lo más difícil de la app, con reglas distintas,
es un criadero de bugs.

`alert-dialog` trae el `role="alertdialog"` que ya usas y el foco inicial
configurable —lo que aquí se logra a mano poniendo Cancelar primero—.

**Lo que cuesta:** un archivo. `useConfirm()` y su objeto de opciones se quedan
igual; los 19 sitios de llamada no se enteran.

### 3. `deudor-input.tsx` → `combobox`

Un input con autocompletado, puntaje difuso, resaltado del activo y scroll
infinito por páginas de 4 — **sin un solo atributo ARIA**. No hay
`role="combobox"`, ni `aria-expanded`, ni `aria-activedescendant`, ni
`role="listbox"`. Para quien usa lector de pantalla, ese campo es una caja de
texto normal y la lista de sugerencias no existe.

El puntaje difuso (prefijo > palabra > substring > subsecuencia) es tuyo y vale
la pena: se conserva y se le pasa a `combobox` como orden de la lista. Lo que se
gana es todo el cableado de ARIA y la navegación con flechas hecha bien.

Es un archivo y un solo uso. Buen candidato para estrenar el patrón.

### 4. `<select>` nativos (26 archivos) — parcial, y con ojo

El `<select>` nativo **no es un problema**: en el teléfono abre el selector del
sistema, que es mejor que cualquier cosa que se pueda dibujar. shadcn tiene
`native-select`, que es justo eso con los estilos de la casa — ese sí, donde
haga falta emparejar el aspecto.

El `select` dibujado solo se justifica en dos sitios:

- **`selector-catalogo.tsx`**, donde "Personalizar…" viaja como
  `<option value="__nueva">`. Un valor centinela dentro del espacio de valores
  reales es un truco que el select nativo obliga a hacer; con un select dibujado
  la acción es una fila de verdad, no un valor falso que hay que interceptar.
- Listas largas donde haga falta buscar escribiendo (categorías, cuentas).

En el resto, cambiarlo es perder el selector del sistema a cambio de nada.

### 5. `avisos.tsx` → `toast` ✅ hecho

**Aquí me equivoqué al recomendar y queda corregido: decía `sonner` y va
`toast`.** Los dos están en el registro, pero `sonner` trae su propio motor de
renderizado, así que habría metido una segunda maquinaria al lado de Base UI,
que es con lo que quedó instalado el proyecto. `toast` es el de Base UI.

Lo que se ganó: apilado con colapso, deslizar para descartar, pausa al pasar el
cursor, y una sola región `aria-live` en vez de un `role="status"` por aviso
(que se perdía si dos entraban juntos).

Y apareció un problema que no había visto: el `slice(-4)` **tiraba los avisos
viejos a partir del quinto sin avisar** — ni se colapsaban ni se contaban,
simplemente dejaban de existir. Ahora se apilan.

Lo de Kipu se quedó: el sondeo cada minuto, la memoria de descartados en
`localStorage`, el reintento al volver a la pestaña y la notificación del
sistema. Las acciones van como fila de enlaces y no con el `ToastAction` de Base
UI, que admite una sola cuando una alerta trae "Ver", "Todas las alertas" y a
veces el permiso de notificaciones.

---

## No conviene

### `ui/paneles.tsx` (46 archivos) → `card`

`card` de shadcn es un `div` con borde y padding, más un juego rígido de
`CardHeader`/`CardTitle`/`CardContent`/`CardFooter`. El tuyo es un componente
con `padding`, `hover`, `anim`, `hundida` y `tono`, y además exporta
`clasesTarjeta()` para que un `Link` o un `form` **sea** la tarjeta en vez de ir
envuelto en una. Eso último no se puede hacer con `card` sin agregar un nodo.

Cero comportamiento en juego, API mejor la tuya, 46 archivos de costo. No.

(`EstadoVacio` sí tiene contraparte nueva, `empty`. El tuyo son 15 líneas y
funciona; míralo solo si algún día quieres ilustración y acción dentro.)

### `ui/boton.tsx` (38 archivos) → `button`

El `Button` de Base UI agrega muy poco sobre un `<button>`. Tu matriz
(3 variantes × 3 tonos × 2 tamaños) es **más expresiva** que la lista plana de
shadcn, y codifica decisiones de diseño que shadcn no tiene — el comentario de
por qué `danger` va neutro en reposo y solo se pone rojo al tocarlo es criterio
propio, y migrar lo perdería.

Lo único que valdría robar es `cva` para tipar las variantes, y tus tipos unión
ya te dan eso.

### `ui/campo.tsx` (34 archivos) → `field`

El tuyo envuelve el control en un `<label>` de verdad, así que la asociación es
implícita: no hay `id` que inventar ni que se pueda olvidar. `field` de shadcn
cablea `htmlFor`/`id` explícitos — más nodos y más cosas que se pueden omitir.

Hay **un** hueco real, y no se arregla migrando (ver abajo).

### `ui/chip.tsx` (17 archivos) → `badge`

Tres conceptos distintos con su razón documentada (`clasesChipFiltro` se
prende/apaga, `Chip` no se toca, `Contador` es el número) más colores que
define el usuario vía `estiloChipColor`. `badge` no tiene nada de eso.

### `calendario-cliente.tsx` → `calendar`

No son lo mismo. `calendar` de shadcn es un **selector de fechas**
(react-day-picker); el tuyo es un **calendario de eventos** con expansión de
repeticiones. Problemas distintos.

### `saldo-sparkline.tsx` y `flujo-matriz.tsx` → `chart`

`chart` es una envoltura de Recharts, que pesa seis cifras de kilobytes. Los
tuyos son SVG dibujado a mano: más ligeros y con control exacto. Solo tendría
sentido si algún día quieres tooltips y leyendas interactivas, y aun así, para
gráficas nuevas y no para reescribir estas.

### `input type="date"` (21 archivos) → `calendar` + `popover`

El input de fecha nativo es gratis, accesible y ya viene localizado. Cambiarlo
por un calendario dibujado se justifica cuando el calendario **aporta
información** —elegir la fecha de un pago viendo el corte y la fecha límite—,
y eso es una función nueva, no una migración.

### `ui/lista-ordenable.tsx`, `tareas-kanban.tsx`

shadcn no tiene arrastrar y soltar. SortableJS se queda.

### `page-head`, `pie-formulario`, `bloque-datos`, `segmented-bar`, `lista-ver-mas`

Composición y maquetación pura. Sin contraparte que valga.

---

## Casos intermedios

### `ui/segmentado.tsx` (12 archivos) → `toggle-group`

`toggle-group` trae **tabindex rotatorio**: el grupo entero es una sola parada
del tabulador y dentro te mueves con las flechas. El tuyo hace que cada opción
sea su propia parada — en el selector de tema que acabamos de poner, son tres
tabuladas para cruzarlo.

Pero `Segmentado` no es un componente cerrado: es una caja más una **función de
clases** (`clasesSegmento`) que usan `<Link>` y `<button>` por igual, porque en
unos casos el estado vive en la URL. `toggle-group` no admite eso.

**Recomendación: no migrar, agregarle las flechas al tuyo.** Es menos trabajo
que reacomodar 12 sitios y no pierdes el caso del `<Link>`.

### `ui/desplegable.tsx` (8 archivos) → `collapsible`

Lo único que ganas es la **animación de altura**, que a mano es genuinamente
molesta (hay que medir el contenido) y Base UI resuelve con una variable CSS.
Hoy el tuyo muestra y esconde sin animar. Si te gusta así, no hay motivo.

### `title=` (48 archivos) → `tooltip`

El `title` nativo tiene tres problemas: tarda ~1 segundo, **no existe en
pantallas táctiles** y no se puede estilizar.

Solo importa donde el `title` es la **única** forma de saber qué hace un
control, o sea los botones que son puro ícono. En la barra lateral no aplica: en
el riel el rótulo sigue ahí (mide cero, pero el lector de pantalla lo lee) y un
toque despliega la barra. Revisa más bien los botones sueltos de las tarjetas
—paleta, editar, archivar—, que sí son íconos solos.

---

## Lo que encontré de paso, y no necesita shadcn

Salió del repaso; ninguno depende de migrar nada.

1. **Los errores de un campo no están ligados a su campo.** `aria-describedby`
   aparece **cero veces** en toda la app. `MensajeError` va a nivel de
   formulario, así que un lector de pantalla anuncia el campo sin su error. Se
   arregla en `Campo`, agregando un `id` al mensaje y apuntándolo desde el
   control.

2. **La trampa de foco está duplicada y ya divergió** entre `modal.tsx` y
   `confirm.tsx`. Si al final no migras a `dialog`, al menos que sea una sola
   función compartida.

3. **`deudor-input` no tiene ARIA.** Ver arriba. Aunque no migres a `combobox`,
   los cuatro atributos (`role="combobox"`, `aria-expanded`, `aria-controls`,
   `aria-activedescendant`) son media hora.

4. **En oscuro, `Segmentado` se lee al revés.** La opción activa va con
   `bg-surface` (#12151d) dentro de un contenedor `bg-surface-2` (#1a1e28): la
   activa queda **más oscura** que la caja, o sea hundida. En claro es al revés
   —blanco sobre gris, levantada—. Es el único punto donde vi que la paleta no
   se traduce entre temas. Se arregla dándole a la opción activa un tono por
   encima del contenedor en oscuro, no por debajo.

## Orden sugerido

1. ~~`ui/modal.tsx` → `dialog`~~ ✅ `f821c94`. Un archivo, y los 33 usos sin
   tocar. Ojo con lo que salió después (`1af06ee`): Base UI cierra en
   `pointerdown`, así que el `click` posterior caía en lo que quedaba
   destapado y cerrar el modal te metía a la tarjeta. Va
   `disablePointerDismissal` y el cierre con el clic completo.
2. ~~`ui/confirm.tsx` → `alert-dialog`~~ ✅ `17daaf4`. Con esto ya no queda
   ninguna trampa de foco escrita a mano. Cambió una conducta: el clic fuera
   ya no cancela, porque en Base UI un `AlertDialog` no lo permite.
3. ~~`avisos.tsx` → `toast`~~ ✅ `e91e4f8`.
4. Lo del `aria-describedby` en `Campo`, que es chico y toca todos los
   formularios. **Es lo siguiente.**
5. `deudor-input.tsx` → `combobox`.
6. De ahí, lo demás según haga falta.

Al pegar cualquier componente, acuérdate de la regla de `CLAUDE.md`:
**`bg-muted` va a `bg-surface-2`**.
