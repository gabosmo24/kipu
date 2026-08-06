# Siguientes pasos

Lo que quedó abierto, con el porqué y cómo comprobar que quedó. Ordenado por
lo que más se nota al usar la app, no por tamaño.

El estado de hoy: `main` en `b417804`, 24 ramas fusionadas y en GitHub.

---

## 0. Terminar la edición de cuenta (cabo suelto, ~10 min)

`updateAccountAction` **ya valida con zod y ya devuelve `campos`**, pero
`editar-cuenta-form.tsx` no los pinta: los errores existen y no se ven. Es la
única pantalla donde el trabajo quedó a medias.

**Qué hacer.** Copiar lo de `nueva-cuenta-form.tsx`: `error={state.campos?.X}`
en cada `Campo`, `key={state.intento ?? 0}` en el contenedor y
`defaultValue={state.valores?.X ?? …}`.

**Cómo comprobarlo.** Editar una tarjeta, poner día de corte 45, guardar: el
mensaje debe salir bajo ese campo, no en la lista del pie, y lo tecleado en los
demás campos debe seguir ahí.

---

## 1. zod en el resto de las acciones — TERMINADO

Ya no queda ninguna acción devolviendo en bolsa un error que sea de un campo.
Lo que sigue al pie es lo que **debe** seguir ahí: reglas de negocio ("saldo
insuficiente en X", "el traspaso es solo entre cuentas de débito") e ids que
viajan ocultos y el usuario no puede corregir.

El recorrido, por orden de uso diario:

| | archivo | qué gana |
|---|---|---|
| ~~1~~ | ~~`movimiento-form` + `createMovimientoAction`~~ | **hecho** |
| ~~2~~ | ~~`agenda/actions.ts` + `agendar-form`~~ | **hecho** |
| ~~3~~ | ~~`pendientes/actions.ts`~~ | **hecho** |
| ~~4~~ | ~~`finanzas/presupuesto/actions.ts`~~ | **hecho** |
| ~~5~~ | ~~el resto~~ | **hecho**: pagos, cobrar, cuenta, recurrentes, pronósticos, ingresos, traspasos y saldos |

**La regla que no se debe perder:** no todo error es de un campo. "Saldo
insuficiente en X", "Esta deuda ya está liquidada" o "El traspaso es solo entre
cuentas de débito" son reglas de negocio y **deben quedarse a nivel de
formulario** — colgarlas de un input miente sobre dónde está el problema. Solo
va a `campos` lo que el usuario puede corregir en ese campo.

**Lo que apareció al hacerlo** —ninguno se veía leyendo el código, todos
salieron de medir en el navegador o de mapear cada error a su campo—:

- Marcar "Es un pago" en un pendiente y dejar el monto vacío lo guardaba sin
  cifra.
- Editar un pendiente ponía sus notas en NULL.
- El presupuesto y "Actualizar saldos" se tragaban renglones enteros en
  silencio y decían "Guardado (N)".
- `repetir_cada` de la agenda recortaba 200 a 99 sin avisar.
- Un `<select>` controlado no sobrevive al reseteo de React 19 (ver abajo).
- `pagar-tarea-modal` leía `campos.amount` con el input llamado `monto`.

**Y para los "falta este dato" no hace falta esquema.** Cinco casos se
resolvieron devolviendo `campos: { titulo: "Ponle un título" }` y ya. Lo que
faltaba era el nombre del campo en la respuesta, no la maquinaria de validación.
Zod se gana el sitio cuando hay **rangos** o **reglas entre dos campos**.

**Cuando las reglas dependen de cómo venga el formulario, el esquema es una
función.** En el movimiento, el deudor solo se exige si hay que crear el
por-cobrar, la cuenta solo si el ingreso salda uno, y los meses solo con "a
meses". Esas banderas no son campos —no hay control que las pinte—, así que
entran por parámetro (`esquemaMovimiento({...})`) y no como claves del objeto:
dentro estarían a un `path` de acabar colgadas de un control inexistente.

**La bolsa de `errors` ya solo trae lo que no es de ningún campo.** Antes
`fallo()` devolvía todos los mensajes y también los pegaba a su control: el
mismo texto dos veces en pantalla, y el de abajo parecía otro problema. El
precio es que **un formulario que no pinte `campos` se traga el error en
silencio**, así que migrar una acción es también repasar que cada clave del
esquema tenga su `error={state.campos?.X}`.

---

## 2. El reseteo de React 19 viaja con zod

**React 19 resetea el formulario cuando la acción termina, también si terminó en
error.** O sea que sin esto, señalar el campo malo viene acompañado de borrar
todo lo tecleado.

**Un `<input>` controlado sobrevive; un `<select>` controlado NO.** Es la
diferencia que más caro cuesta y no se ve leyendo el código. Para un `<input>`
React sincroniza el **atributo** `value`, así que `reset()` lo devuelve a donde
estaba. Para un `<select>` solo fija la propiedad y nunca escribe `selected` en
la opción, así que `reset()` lo manda a la primera. El estado de React sigue
diciendo otra cosa y **el `key` del contenedor no lo salva** —también se midió—.

Eso deja la pantalla mintiendo: el desplegable enseñaba "No se repite" con los
días de la semana debajo, o "Categoría (auto)" mientras el campo oculto que
viaja al servidor seguía con "Vivienda". **La regla es `defaultValue` en todo
`<select>` que viva en un formulario con acción**, más un `key` si el valor
también cambia desde fuera (`selector-catalogo`, que preselecciona la categoría
recién creada).

Por eso en `movimiento-form` el `key={intento}` va **campo por campo** y no en
el contenedor: ahí adentro viven `DeudorInput` y `PlanCobro`, que guardan su
valor en estado propio y no lo necesitan. Donde todos los campos son no
controlados (`nueva-cuenta-form`), el `key` en el contenedor sale más corto.

**No es un paso aparte: es parte de migrar cada formulario.** Si se hace zod sin
esto, la pantalla queda peor que antes — ahora sí te dice qué está mal, y de
paso te vacía el formulario.

Las tres piezas van juntas y `fallo()` en `lib/validacion.ts` ya las arma:
- `campos` — el mensaje pegado a su control
- `valores` — lo tecleado, de vuelta
- `intento` — sube en cada fallo; la pantalla lo usa de `key` para que los
  `defaultValue` vuelvan a aplicarse

Se olvidan por separado y cada una se nota tarde: sin `campos` el error queda en
bolsa, sin `valores` se borra lo escrito, y sin `intento` los valores devueltos
no se llegan a pintar porque `defaultValue` solo aplica al montar.

---

## 3. El `Segmentado` se lee al revés en oscuro

Medido en Presupuesto:

| | fondo de la caja | pastilla activa | |
|---|---|---|---|
| Claro | 242.9 | **255** | más clara → levantada |
| Oscuro | 29.9 | **20.9** | más oscura → hundida |

La opción activa usa `bg-surface` dentro de un contenedor `bg-surface-2`. En
claro eso la levanta; en oscuro la hunde, porque ahí `surface` es **más oscuro**
que `surface-2`. Es el único punto donde vi que la paleta no se traduce entre
temas.

**Qué hacer.** En `ui/segmentado.tsx`, que la opción activa quede un escalón por
**encima** del contenedor también en oscuro. No sirve invertir los tokens: hay
que dar a la activa un tono propio para el tema oscuro.

**Ojo:** son 12 sitios y `Segmentado` no es solo un componente, también exporta
`clasesSegmento()` para los casos donde la opción es un `<Link>` (el estado vive
en la URL). El arreglo va en la función de clases, no solo en la caja.

No es un defecto —se lee bien en ambos— es acabado.

---

## 4. Un gasto repartido entre varios deudores — RESUELTO

Lo que estaba abierto era "los montos no cuadran al enlazar". La respuesta no
era hacer que cuadraran: **un gasto se puede repartir entre varias personas**
—pagaste la cena de cuatro— y también puedes haber pagado $2,000 de los cuales
solo $500 son de alguien más. Que no cuadren es información, no un error.

**El modelo cambió**: la relación vivía en `financial_events.receivable_id`, o
sea en el gasto, y con una sola columna ahí un gasto solo podía apuntar a una
deuda. Ahora vive en `receivables.egreso_id` y N deudas cuelgan del mismo gasto
(`migrate-egreso-multideudor.mjs`). De paso deshace una ambigüedad: la columna
vieja significaba dos cosas según el `event_type`, y ahora se queda solo con
los abonos, que sí son N→1 de verdad.

**La regla que sí aplica**: la suma de las deudas no puede pasar del gasto. Se
valida al enlazar (`huecoDelEgreso`), y si el descuadre aparece después —porque
bajaste el monto del gasto— se avisa sin bloquear: impedirte corregir el monto
real de un gasto sería peor que el descuadre.

---

## Invariantes que cuesta caro romper

Cosas que ya están bien y es fácil deshacer sin querer.

**El monto de un por-cobrar es lo que FALTA, no lo que costó.** Baja con cada
abono. Por eso al editar el egreso solo se copia el monto mientras
`status = 'open'` y `installments_paid = 0`; pisarlo después borraría los abonos.
El concepto y el deudor, que no son saldos, sí se sincronizan siempre.

**Un gasto puede tener VARIAS deudas** (`receivables.egreso_id`). Todo lo que
compare deudas contra su gasto tiene que sumar las de todos los deudores, no
mirar una sola. Y `financial_events.receivable_id` ya **solo** vale para los
abonos: en un egreso no se lee.

**El tope se cuenta contra el TOTAL ORIGINAL de cada deuda**, no contra lo que
falta. Medido: con una deuda de $8,088.93 sobre un gasto de $18,088.93, cobrar
$5,000 baja la deuda a $3,088.93 — y el hueco del gasto **sigue siendo
$10,000**, no $15,000. Contar lo que falta liberaría espacio solo porque te
pagaron, y podrías meter un quinto deudor que descuadra.

**El total original de un por-cobrar no se guarda**: se reconstruye como
`lo que falta + lo cobrado`. No agregar una columna para eso — se desalinearía a
la primera corrección. **El corolario es que borrar un cobro sin devolverle el
monto al por-cobrar es irrecuperable**: no queda ningún rastro de que la deuda
fue más grande. De ahí `revertirCobro()`, que corre dentro de la transacción de
`deleteMovimientoAction`.

**El cobro que liquida NO baja `amount_centavos`**, solo marca `collected`: deja
el monto en lo que faltaba, que es lo que se cobró. Los parciales sí restan y
además adelantan `due_date` un mes. Son dos ramas distintas en `aplicarCobro` y
deshacerlas igual duplica la deuda —pasó, y se ve solo si comparas la cifra
contra el egreso—. `revertirCobro` las distingue por `status = 'collected'`.

**`installments_paid` se reconstruye contando los cobros vivos, no restando 1.**
Un cobro puede liquidar de golpe tres parcialidades pendientes: restarle uno
dejaría la cuenta en 2 de 3 con una sola parcialidad pagada.

**Corregir un abono se hace deshaciéndolo y volviéndolo a aplicar entero**
(`actualizarCobro`), no calculando la diferencia. Calcular el delta obliga a
razonar sobre qué rama tomó el cobro original, que es justo donde se cuelan los
descuadres. De paso sale gratis el tope: una vez deshecho, el por-cobrar vale
todo lo que faltaba **incluyendo ese abono**, así que basta comparar contra eso.

**`withTx` hace COMMIT con lo que devuelva la función.** Devolver `{ok:false}`
desde dentro **no deshace nada**. En `actualizarCobro` eso dejaría el
por-cobrar restaurado y el abono intacto —contado dos veces—, así que los
rechazos van por excepción (`RechazoCobro`), que sí dispara el `ROLLBACK`.
Cualquier validación que ocurra **después** de haber tocado la base tiene que
hacer lo mismo.

**Un portal manda sus eventos al padre de React, no al del DOM.** Por eso
`dialog.tsx` y `alert-dialog.tsx` cortan la propagación: sin eso, cerrar un
modal declarado dentro de una tarjeta te metía a la cuenta.

**`inputMode` no impide nada**: solo pide el teclado numérico en el teléfono.
Para que un campo no acepte letras va `CampoNumero`, que bloquea en
`beforeinput`.

**`Campo` enlaza la ayuda y el error al primer elemento de sus hijos, entrando
en las cajas de maquetación.** Si el control va dentro de un `<div className=
"flex">` —junto a su unidad, por ejemplo— lo encuentra igual. Antes no: el
mensaje quedaba colgado del `<div>`, que para un lector no existe. Pasó en
"Cada [2] semanas" y solo se vio midiendo `aria-invalid` en el navegador.

**Varios controles para una pregunta van en `Grupo`, no en `Campo`.** Un
`<label>` nombra a UN control: envolver siete casillas en uno no nombra a
ninguna —el nombre se calcula concatenando lo de dentro, así que cada casilla se
anuncia con el texto de todas— y si cada control ya trae su etiqueta, quedan
etiquetas anidadas, que es HTML inválido. `Grupo` usa `role="group"` con
`aria-label`. Ojo: **`aria-invalid` no vale en `group`**, así que ahí el error
solo viaja por `aria-describedby`.

**Un componente propio dentro de `Campo` tiene que reenviar `aria-describedby`
y `aria-invalid`.** `Campo` se los cuelga al primer elemento, y si ese
componente no los pasa a su `<input>` se pierden ahí: el mensaje se pinta y el
campo no lo señala —lo peor de los dos mundos, porque *parece* que quedó—.
`CampoNumero` ya los pasaba con su `{...resto}`; `CampoMonto` y `DeudorInput`
los reciben por nombre, porque sacan más de un elemento y hay que elegir cuál.

**El movimiento no respeta `prefers-reduced-motion`, y es deliberado.** Si entra
una animación **larga, en bucle o de recorrido amplio**, esa sí debe respetarlo:
el criterio es el tamaño y la duración, no la preferencia en sí.

**Al pegar un componente de shadcn, `bg-muted` va a `bg-surface-2`.** En Kipu
`muted` es color de texto; en shadcn es un fondo.

---

## Cómo verificar

Lo de siempre, en este orden: `npx tsc --noEmit`, `npm run lint`, y
`NEXT_DIST_DIR=.next-build npm run build` —nunca `npm run build` a secas
mientras corra `next dev`—.

Y para todo lo que se ve o se teclea, **medirlo en el navegador**, no leerlo en
el código. Hoy varios defectos solo aparecieron así: el `required` que tapaba el
fallo silencioso del alta de cuentas, el `<ul>` de errores que no era
`role="alert"`, y las 10 etiquetas huérfanas que el barrido por `etiquetaCls` no
veía porque usaban clases literales.
