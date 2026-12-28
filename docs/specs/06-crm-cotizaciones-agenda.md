# 06 · CRM, Cotizaciones y Agenda

**Estado:** vigente · **Verificado contra el código:** 2026-11-18

## Para qué sirve
Es el recorrido comercial completo: **se cotiza → se gana o se pierde → se
vende → se programa el evento**. El dato más importante que viaja por todo el
recorrido es el **vendedor**: se elige una vez y no se pierde.

```
Cotización ──crea──▶ Negocio (CRM, "Cotizado") ──ganar──▶ Venta (Evento) ──▶ Agenda
        vendedor ─────────────────────────────────────────────────────────────▶
```

## 1. Cotizaciones

### Reglas
- Genera el documento comercial en **PDF** con el diseño de A Fuego (papel kraft, ilustración, tabla de ítems de menú + logística, subtotal/impuesto/total, condiciones comerciales y firma). Se descarga desde el formulario (vista previa) y desde el listado.
- **Cliente:** se elige entre los ya creados en Clientes (2026-09-21).
- **Opción de menú obligatoria (2026-11-23, propuesta 001 · entrega 1):** la cotización exige **al menos una opción de menú** enlazada y acepta todas las que se necesiten, cada una con su **cantidad (personas o unidades) editable**. Cada ítem guarda el identificador de su opción de menú (no solo el nombre). Al editar una cotización antigua, sus ítems se enlazan solos por nombre; si un menú ya no existe, hay que volver a elegirlo. *Estado: construida, pendiente de verificar.*
- **Vendedor:** se elige entre los vendedores del sistema (mismos del CRM). Es quien firma el PDF y el vendedor del negocio.
- **Ítems de menú:** se eligen de **Opciones de Menú**; al elegir, el valor unitario se llena con el precio (editable por si se negocia). La **logística** (cocinero, transporte, meseros, plato, cubiertos…) es texto libre. `items` y `logistica` se guardan como líneas libres de la cotización, no como catálogo.
- **Total = subtotal de ítems + subtotal de logística + impuesto** (tasa configurable).
- **Descripción (2026-10-10):** bloque "DESCRIPCIÓN" del PDF. Se llena sola con la descripción de las opciones de menú elegidas (con varias, cada una precedida por su nombre). Es editable; una vez escrita a mano deja de sobrescribirse (botón "Restaurar desde Opciones de Menú"). Máximo **10.000 caracteres**. En cotizaciones antiguas sin descripción, el PDF usa los nombres de los ítems.
- **Varias opciones por cotización (propuesta 004, 2026-12-06 · etapas 1 y 2 construidas, pendientes de verificar):** una cotización puede traer de **1 a 5 opciones** para el mismo evento. En el formulario hay una pestaña por opción, con "+ Agregar opción", "Duplicar" y "Quitar"; cada opción tiene su nombre (opcional), ítems de menú, logística, descripción e ilustración. Cliente, vendedor, fecha, lugar, invitados, impuesto y condiciones son comunes. Una opción es la **principal** (★, por defecto la 1): su valor es el del negocio en el CRM mientras está "Cotizado". El **PDF es un solo archivo con una página por opción** ("OPCIÓN N DE M"); con una sola opción sale igual que siempre. En el CRM, la tarjeta dice "N opciones: de $X a $Y" y "Ver cotización" muestra todas. **Al marcar "Ganado" con varias opciones (etapa 3, 2026-12-10, construida, pendiente de verificar)** aparece UNA pregunta: "¿Cuál opción aceptó el cliente?", con el total de cada una (la principal viene marcada). La venta, el valor del negocio, la agenda, las personas y el impuesto se arman con la opción elegida; las demás quedan como historial ("No elegida"), y la elegida se guarda en la cotización (`opcionElegida`). Con una sola opción no se pregunta nada. Una vez elegida, no se pueden quitar opciones de la cotización. Hay dos PDF: el **completo** (todas las opciones) y el de **solo la opción elegida** (una página, como un documento de una sola opción). El CRM muestra "Opción elegida: N de M".
- **Ilustración:** una por cotización, entre 8 (costillas, hamburguesa, paella, canapés, sándwich, desayuno, mexicano, plato fuerte asado). Son imágenes **cuadradas, en trazo negro sobre fondo transparente**, en `apps/web/public/cotizacion-icons/`. Para agregar una nueva se necesita el archivo en ese formato y registrarla en la lista compartida.
- **Encabezado del PDF (2026-12-10):** muestra FECHA, **CLIENTE**, ASUNTO, LUGAR e INVITADOS. Cada dato se parte en varias líneas dentro de su espacio (una dirección larga ya no se sale del formato) y el encabezado crece solo lo que haga falta. Aplica a todas las páginas, también a las de varias opciones.
- **Logo:** ocupa todo el espacio disponible del encabezado conservando su proporción y sin tapar otra información.
- **Condiciones comerciales** (editables; texto por defecto): 50 % de anticipo y 50 % el día del evento; menaje biodegradable; consignar a la cuenta de ahorros **Bancolombia No. 43600001941**, a nombre de **Afuego Eventos S.A.S. – NIT 901530094-4** (cambio 2026-10-29, que también actualizó las cotizaciones ya guardadas que traían el texto anterior sin modificar).
- **Editar (2026-10-10):**
  - Mientras el negocio del CRM siga **Cotizado** (o no exista): se edita todo y el negocio se sincroniza en la misma transacción (cliente, nombre del evento = asunto, fecha, valor antes de impuestos = subtotal, vendedor).
  - Si el negocio ya fue **Ganado o Perdido**: solo se edita el **documento** (fecha, lugar, ítems, descripción, condiciones, ilustración). **No** se tocan negocio, venta ni agenda, y el **cliente y el vendedor quedan bloqueados** (el servidor lo exige). Los cambios a una venta ganada se hacen desde el CRM ("editar negocio ganado").

- **Modificar una cotización ya vendida (propuesta 003, 2026-12-14 · etapas 1 y 2 construidas, pendientes de verificar):** una cotización con el negocio "Ganado" **no se edita**: se **modifica** con el botón "Modificar vendida". (a) El **motivo es obligatorio** (mínimo 5 letras) y antes de guardar se muestra el resumen (agregado/quitado/cambió y el valor antes → después). (b) Cada modificación crea una **versión** (v2, v3…) con una copia completa del documento, el motivo, quién y cuándo; la v1 se reconstruye al primer cambio (queda marcada "Reconstruida"). Nunca se edita ni se borra una versión anterior. (c) En **una sola operación** se actualizan el **negocio** (valor, fecha, asunto), la **venta** (valor antes y después de impuestos, opciones de menú con su cantidad, personas, impuesto y fecha) y, por la venta, la **agenda**; Cartera, Dashboard y Estado de Resultados leen el valor de la venta en vivo. **No se tocan** consumos, costos, abonos ni anticipo. (d) El valor de la venta es el **total de la versión vigente** (ítems + logística de la opción vendida). (e) Los **descuentos** se escriben como una línea de logística que empieza por "Descuento", con valor **negativo** (cualquier otra línea no admite negativos). (f) Cliente y vendedor no cambian. (g) Con varias opciones **solo se modifica la opción vendida**; las demás quedan congeladas. (h) Pueden modificar Administrador, Operación y Ventas; si el **evento ya pasó** o el nuevo valor queda **por debajo de lo ya pagado** (anticipo + abonos), solo el **Administrador**. (i) El historial ("Historial (vN)") muestra cada versión con su PDF, rotulado "VERSIÓN N" desde la v2. (j) El PDF de la versión vigente dice "Versión N". Endpoints: `POST /api/cotizaciones/:id/modificar`, `GET /api/cotizaciones/:id/versiones`.

### Criterios de aceptación
- [ ] Elegir "Paella Valenciana" llena el valor con su precio y la descripción con la de Opciones de Menú.
- [x] Editar una cotización cuyo negocio sigue "Cotizado" cambia también el negocio en el CRM. _(verificado por el dueño, 2026-12-27)_
- [ ] Editar una cotización cuyo negocio ya está "Ganado" y cambiar el vendedor es rechazado con mensaje claro.
- [x] Si el guardado falla, el mensaje de error aparece resaltado en rojo y a la vista (2026-11-17). _(verificado por el dueño, 2026-12-27)_
- [ ] Las 8 ilustraciones aparecen en el selector y se ven completas (no recortadas) en el PDF.
- [ ] El PDF muestra el logo grande sin tapar el número ni la fecha.
- [ ] Una descripción de 5.000 caracteres se guarda; una de más de 10.000 es rechazada con mensaje claro.
- [x] (Propuesta 003) "Modificar vendida" exige el motivo; sin motivo no guarda. _(verificado por el dueño, 2026-12)_
- [x] (Propuesta 003 · etapa 3) Tras modificar una venta, CRM y Ventas muestran "Cotización v2 (original $X)", la Agenda muestra "v2" y la logística vendida, y el CRM solo deja cambiar hora y dirección. _(verificado por el dueño, 2026-12-27)_
- [x] Agregar una opción de menú y quitar una línea de logística crea la v2 y cambia el valor del negocio, de la venta y de la agenda en una sola operación; si algo falla, no cambia nada. _(verificado por el dueño, 2026-12)_
- [x] El historial muestra v1 (reconstruida) y v2 con el detalle del cambio, el valor antes → después, el motivo, el usuario y la fecha; se puede descargar el PDF de cada versión. _(verificado por el dueño, 2026-12)_
- [x] Los consumos y costos de la venta no cambian al modificar la cotización; Cartera recalcula el saldo. _(verificado por el dueño, 2026-12-27)_
- [x] Un usuario de Operación o Ventas no puede modificar la cotización de un evento con fecha pasada, ni dejar el valor por debajo de lo ya pagado (solo Administrador). _(confirmado por el dueño, 2026-12-27)_
- [x] Una línea "Descuento" con valor negativo resta del total; otra línea con valor negativo se rechaza. _(prueba automática, 2026-12-17)_
- [ ] Editar con el botón normal una cotización vendida está bloqueado (el servidor lo rechaza).

### Pruebas
`apps/api/src/modules/cotizaciones/cotizacion.calculations.test.ts` (totales, verificado contra el ejemplo de la plantilla de referencia).

## 2. CRM de Ventas

### Reglas
- Tablero tipo Kanban con 3 etapas: **Cotizado / Ganado / Perdido**.
- **Los negocios ya no se crean en el CRM (entrega 3, 2026-11-23):** no existe "Nuevo negocio" y la API lo rechaza. Nacen únicamente al guardar una cotización. Un negocio "Cotizado" todavía se puede editar desde el CRM (ver pendiente abajo).
- **Cliente:** solo se pueden elegir clientes ya creados (2026-09-21). Vendedor: de la lista de vendedores.
- **Solo se edita mientras está "Cotizado".** "Perdido" queda congelado como histórico.
- **Marcar Ganado (propuesta 001 · entrega 2, 2026-11-23 · construida, pendiente de verificar) ya no pregunta nada** cuando el negocio nació de una cotización: muestra un resumen (fecha del evento, valor, impuesto, invitados, vendedor y opciones de menú con su cantidad) y se confirma con un clic. Se crea, en **una sola transacción**: la **Venta** con **fecha = fecha del evento** (no la fecha en que se gana), cada ítem de menú como una opción de la venta con su cantidad (si una opción se repite, se suman), el impuesto y los invitados de la cotización, y el registro de **Agenda**. Si algo falla a medias, no queda nada.
  - **Respaldo:** si el negocio es histórico (sin cotización) o ningún ítem corresponde a una opción de menú, el sistema pide la opción de menú, las personas y el impuesto, como antes.
- **Visibilidad de las modificaciones (propuesta 003 · etapa 3, 2026-12-27, construida, pendiente de verificar):**
  - Si la cotización tiene versión 2 o más, el CRM y Ventas muestran **"Cotización vN (original $X)"**; X es el valor antes de impuestos de la versión 1. La Agenda muestra **"vN"**.
  - La **Agenda** muestra, en solo lectura, la **logística vendida** (cantidad y descripción) de la opción elegida en la versión vigente. Las líneas "Descuento" no son logística y no se listan.
  - En el CRM, un negocio ganado **que nació de una cotización** solo permite cambiar **hora y dirección**; fecha, valor, opciones, personas e impuesto se cambian con "Modificar cotización vendida" (hay acceso directo desde la tarjeta) y la API rechaza cambiarlos desde el CRM. El **cliente y el vendedor** quedan bloqueados. Los negocios históricos **sin** cotización conservan el formulario completo.
- **Editar un negocio ganado sin cotización (históricos) ("Editar cambios del cliente"; entrega 3, 2026-11-23, construida, pendiente de verificar):** es el **único lugar** donde se cambian los datos comerciales de una venta ganada. Edita fecha, invitados, **opciones de menú (con su cantidad)**, **valor antes de impuestos**, **tasa de impuesto**, **vendedor**, hora y dirección, y actualiza a la vez el negocio, la venta (recalculando el valor después de impuestos) y la agenda, en una transacción. Junto al valor se muestra una **referencia a precio de lista** (suma de cantidad × precio de cada opción); el valor lo digita el usuario, no se aplica solo (opción B aprobada).
- **Eliminar un negocio** solo si **no** está ganado. Para corregir uno ganado por error: primero se elimina la venta en Ventas (eso lo regresa a "Cotizado") y luego se puede eliminar.
- **Resumen y columnas** respetan el **mismo filtro de período** y se filtran por la **fecha del evento** (corregido 2026-10-29: antes las columnas mostraban negocios de otros meses).
- **Ver cotización (2026-11-23, propuesta 001 · entrega 1):** cada tarjeta del CRM con cotización tiene "Ver cotización", que muestra todo su detalle (ítems, logística, totales, descripción, condiciones) en solo lectura y permite descargar el PDF. Los negocios históricos sin cotización dicen "Sin cotización (histórico)". *Estado: construida, pendiente de verificar.*
- **Eficiencia comercial** = valor ganado ÷ valor total cotizado.
- Un negocio cuyo evento cae en otro mes **no aparece** al filtrar el mes actual.

### Criterios de aceptación
- [x] Filtrar noviembre no muestra una cotización con fecha de evento en diciembre. _(verificado por el dueño, 2026-12-27)_
- [x] Ganar un negocio crea la venta y la agenda con el mismo vendedor del negocio. _(verificado por el dueño, 2026-12-27)_
- [ ] Una falla al crear la agenda no deja una venta creada sin su negocio ganado.
- [ ] Eliminar un negocio ganado es rechazado con instrucciones.

## 3. Agenda de Eventos

### Reglas
- Vista de **Lista** y de **Calendario** (mensual/semanal) del mismo conjunto de datos. Filtros: fecha y vendedor.
- Es una **extensión 1 a 1 de la Venta, no una copia:** fecha, cliente, opción(es) de menú, personas y valor antes de impuestos se **leen en vivo** de la venta. Solo se guardan los datos logísticos propios: persona de contacto, teléfono, dirección, hora de servicio, anticipo, observaciones y vendedor.
- **La Agenda no muestra saldo pendiente ni estado de pago** (pedido del dueño, 2026-12-23): lo que falta por cobrar se consulta solo en **Cartera**. Tampoco permite escribir anticipos: se registran en Cartera.
- **Al ganar un negocio (entrega 2, construida, pendiente de verificar)** la agenda nace con **persona de contacto = nombre del cliente**, **teléfono = el del cliente** y, en observaciones, **"Lugar según la cotización: …"**. Solo faltan la **hora** y la **dirección** (y, si aplica, el anticipo).
- **Dirección sugerida desde el cliente (2026-12-10, construida, pendiente de verificar):** la dirección registrada en el cliente se ofrece como dirección del evento. Al ganar un negocio, la agenda nace con esa dirección; al crear una agenda a mano, se precarga al elegir la venta; al crear una cotización, si el "Lugar" está vacío se sugiere con la dirección del cliente. Es solo una sugerencia: en la Agenda (y en "Editar cambios del cliente" del CRM) se puede completar o cambiar después, y si es distinta a la del cliente se muestra "Dirección registrada del cliente: … Usar esta". Si el cliente no tiene dirección, queda vacía para completarla más tarde.
- Se puede crear a mano para una venta que no vino del CRM (selector de "eventos disponibles"; los que ya tienen agenda no aparecen). Al elegirla se **precarga el vendedor de la venta**.
- **Vendedor, trazabilidad completa (2026-10-05):** la **venta manda**. Si la venta tiene vendedor, en la Agenda es **solo lectura** (el servidor lo impone aunque llegue otro valor), y si se cambia el vendedor desde Ventas, la Agenda lo sigue. Solo las ventas antiguas sin vendedor permiten elegirlo a mano.
- **Adjuntos de la venta** visibles y gestionables desde la edición de la Agenda para que Logística vea lo vendido.
- **Ver cotización (detalle de lo vendido; 2026-12-17, construida, pendiente de verificar):** cada registro de la Agenda cuya venta nació de una cotización muestra el botón **"Ver cotización"**, en la lista (columna "Vendido") y dentro de la edición (también desde el calendario). Abre el mismo detalle de solo lectura que el CRM: ítems de menú, logística, subtotal, impuesto, total, descripción y condiciones comerciales, con la opción de descargar el PDF. Si la cotización fue modificada, se ve la versión vigente. Las ventas antiguas sin cotización no tienen el botón (se muestra "—"). Lo ven los mismos roles que ya entran a la Agenda.
- **Notificaciones (2026-09-23):** crear, editar o eliminar un registro genera una notificación dentro de la app para el equipo (sin correo). Campana con contador de no leídas (se consulta cada 30 s), y al abrir el panel se marcan todas como leídas para ese usuario.

### Criterios de aceptación
- [ ] Crear una agenda para una venta con vendedor lo deja precargado y bloqueado.
- [x] Cambiar la fecha de la venta cambia la fecha en la Agenda sin tocar nada más. _(verificado por el dueño, 2026-12-27)_
- [x] En la Agenda, "Ver cotización" abre el detalle de lo vendido de esa venta, tanto desde la lista como desde la edición. _(verificado por el dueño, 2026-12)_
- [ ] Una venta antigua sin cotización no muestra el botón.
- [ ] La Agenda no muestra saldo pendiente ni estado de pago, en la lista ni en el calendario.
- [ ] Crear/editar/eliminar un registro suma una notificación no leída al resto del equipo.

### Prueba
`apps/api/src/modules/agenda/agenda.calculations.test.ts`.

## Quién puede hacer qué
| Rol | Cotizaciones, CRM, Agenda |
|---|---|
| Administrador, Operación, Ventas | Ver y editar |
| Consulta, Cocina/Nómina | No lo ven |

**Vendedor sin cambiar de rol (2026-10-10):** un usuario puede marcarse **"Puede ser seleccionado como vendedor"** en Usuarios → Editar. Aparece en las listas de vendedores de Cotizaciones, CRM, Ventas y Agenda con su nombre y conserva el acceso de su rol (el caso de quien usa un usuario de Operación pero también vende). Los usuarios con rol Ventas o Administrador son vendedores automáticamente.

## Pendiente
- Un negocio "Cotizado" editado desde el CRM cambia el negocio pero no su cotización (el documento). Conviene que se edite solo desde Cotizaciones; decidirlo con el dueño.
