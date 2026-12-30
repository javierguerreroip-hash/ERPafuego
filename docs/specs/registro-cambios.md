# Registro de cambios

Historial de cambios del sistema, del más reciente al más antiguo (tomado
del historial de Git de la rama `main`). Cada cambio nuevo debe
anotarse aquí, con el enlace a la ficha que lo describe.

Los cambios de este listado hasta 2026-11-17 son anteriores al método por
especificaciones: sus reglas están recogidas en las fichas `01` a `08`.
Desde 2026-11-18, cada fila nueva debe enlazar a su ficha.

| Fecha | Cambio | Hash |
|---|---|---|
| 2026-12-29 | Compras: las arepitas yuca cajonera son Arepas Parrilleritas, en paquetes de 24 unidades (regla del dueño, ficha 02) | — |
| 2026-12-29 | Compras: "queso papialpa" en una factura es el artículo Queso Para Asar (regla del dueño, ficha 02) | — |
| 2026-12-27 | Compras: el último precio es el de la compra con la fecha más reciente; antes, cargar una factura antigua lo reemplazaba. Ficha 02 | pendiente |
| 2026-12-27 | Corrección: las cantidades se muestran con coma decimal ("1,125 Kilos" en vez de "1.125", que se leía como miles) en Compras, historial de precios, consumos, Inventario y Juego de Inventarios | pendiente |
| 2026-12-27 | Compras: en "20UND*1125GR" el peso es de todo el paquete (antes se multiplicaba por 20 y el precio por kg salía 20 veces menor). Ficha 02 | pendiente |
| 2026-12-27 | Corrección: después de las 7 p. m. los formularios y filtros proponían la fecha de mañana (se calculaba en hora UTC); ahora usan la fecha de Colombia | pendiente |
| 2026-12-27 | Corrección: en la Agenda el vendedor salía "Sin asignar" cuando era un Administrador; la lista ahora los incluye, como el CRM | pendiente |
| 2026-12-27 | Corrección: una venta pagada por completo salía "Vencida" con saldo $ 0 por centavos sobrantes; menos de $1 ahora es saldo 0. Ficha 07 | pendiente |
| 2026-12-27 | Decisión del dueño: 3 ventas antiguas sin negocio (sep y oct 2026) se quedan así. Solo documentación | - |
| 2026-12-27 | Propuesta 008: cada pago de cliente es Anticipo, Abono o Pago total (este igual al saldo, con aviso si sobra); el Administrador puede anular uno con motivo y queda visible sin sumar. Cambio de base de datos en "abonos". Ficha 07 | pendiente |
| 2026-12-27 | Propuesta 003 · etapa 3: etiqueta "Cotización vN (original $X)" en CRM y Ventas, "vN" y logística vendida en la Agenda; en negocios con cotización el CRM solo cambia hora y dirección (lo comercial, con "Modificar cotización vendida"). Fichas 03 y 06 | pendiente |
| 2026-12-23 | Script de facturas: Google no lista los adjuntos de los correos de Wahio (FVE2253); ahora se sacan del correo original. Probado con un correo simulado; falta probarlo en Google. | pendiente |
| 2026-12-23 | Script de facturas: repasa los últimos 4 días aunque estén marcados y solo marca si había adjuntos (caso FVE2253). Falta pegarlo en Google. | pendiente |
| 2026-12-23 | Ventas: ranking de ventas por vendedor, con exportación. | pendiente |
| 2026-12-23 | Anticipos solo en Cartera: la Agenda ya no los recibe; Cartera muestra "Pagado" y el Administrador puede corregir los anticipos antiguos. | pendiente |
| 2026-12-23 | Agenda: se quita el saldo pendiente y el filtro y colores por estado de anticipo; el saldo se consulta en Cartera. | pendiente |
| 2026-12-23 | Ventas: botón "Facturar con consumo incluido" (el total no cambia; se separa el impuesto desde adentro del precio). | pendiente |
| 2026-12-22 | Impuestos: en las ventas sin impuesto, la proyección toma el consumo como incluido en el precio (regla del dueño). | pendiente |
| 2026-12-22 | Nueva pantalla de Impuestos (ficha 09): proyección por bimestre discriminada, sin restar IVA de compras. Tarifas, UVT y fechas editables. | pendiente |
| 2026-12-22 | Propuesta 009 (pantalla de Impuestos), solo documentación. | pendiente |
| 2026-12-22 | Cartera: % del saldo pendiente (sobre la base antes de impuestos y sobre el total) en Cuentas por Cobrar, Excel y PDF. | pendiente |
| 2026-12-22 | Propuesta en ficha 07: % del saldo pendiente para revisar retenciones, solo documentación. | pendiente |
| 2026-12-22 | Cartera (propuesta 007, en parte): selector Total / Mes en las tarjetas por cobrar; "Total por cobrar" solo eventos ya realizados; tarjeta nueva "Por cobrar futuro"; "vencido" se calcula con el día de Colombia. | pendiente |
| 2026-12-22 | Propuesta 008 (pagos de clientes solo en Cartera), solo documentación. | pendiente |
| 2026-12-22 | Propuesta 007 (Cartera: total por cobrar por período y sin eventos futuros), solo documentación. | pendiente |
| 2026-12-22 | Ficha 06: guía de revisión manual ([revision-manual-06](revision-manual-06.md)) y dos casillas más marcadas que ya cubrían las pruebas (descuento negativo y anticipo pagado). | pendiente |
| 2026-12-17 | Fichas: 28 casillas de aceptación marcadas como verificadas, cada una con su fuente (prueba automática o verificado por el dueño); leyenda en el índice. Quedan 62 sin verificar. | pendiente |
| 2026-12-17 | Etapa C · C4 y C5: pruebas de cartera (ficha 07) y de la matriz de permisos por rol (ficha 08) sobre las rutas reales. La regla "solo el crédito genera cuenta por pagar" pasó a una función pura sin cambiar resultados. | pendiente |
| 2026-12-17 | Etapa C · C2 y C3: pruebas automáticas de costos de evento y ranking (ficha 03) y de nómina (ficha 05). El ranking de opciones pasó a una función pura sin cambiar resultados. | pendiente |
| 2026-12-17 | Etapa C · C1: pruebas automáticas de Inventario y CMV (criterios de la ficha 04); la lógica por artículo se movió a funciones puras sin cambiar resultados. Ficha: [04](04-inventario-cmv-resultados.md). | pendiente |
| 2026-12-17 | Agenda de Eventos: botón "Ver cotización" (lista y edición) que abre el detalle de lo vendido, igual que en el CRM. Ficha: [06](06-crm-cotizaciones-agenda.md#3-agenda-de-eventos). | pendiente |
| 2026-12-14 | Propuesta 003 (etapas 1 y 2): "Modificar cotización vendida" con versiones e historial, motivo obligatorio, resumen previo, propagación a negocio, venta y agenda en una sola operación, controles por rol, descuentos como línea negativa y PDF "Versión N". Nueva tabla `cotizacion_versiones` y columna `cotizaciones.version`. [Ficha](06-crm-cotizaciones-agenda.md) | (este commit) |
| 2026-12-14 | Propuesta 003 (modificar una cotización vendida) aprobada con las 7 decisiones; etapa C (pruebas automáticas) aprobada; etapa 5 de la 005 (IA para PDF y fotos) aplazada. [Propuesta 003](propuestas/003-modificar-cotizacion-vendida.md) | (documentación) |
| 2026-12-14 | Propuesta 005 (etapa 4) activada y verificada: el Apps Script del dueño dejó solo 12 facturas en la bandeja. Requiere el permiso `script.external_request` en el `appsscript.json` del script. [Ficha](propuestas/005-compras-desde-factura-electronica.md) | (documentación) |
| 2026-12-11 | Propuesta 005 (etapa 4): entrada `POST /api/integraciones/bandeja-facturas` para el Apps Script del dueño (clave `BANDEJA_API_KEY`, solo agrega a la bandeja) y script de referencia en `docs/integraciones/apps-script-facturas.gs`. Ficha 02 | - |
| 2026-12-11 | Carga de facturas: si el nombre trae peso bruto y neto ("1000G BRUTO 700G NETO"), la conversión a kg usa siempre el bruto; sin bruto, el neto. Antes se preguntaba cada vez. Ficha 02 | - |
| 2026-12-11 | Propuesta 005 (etapa 3): bandeja de facturas pendientes con carga de varios zips/xml a la vez, revisión una por una y descarte. Tabla nueva `facturas_pendientes`. Ficha 02 | - |
| 2026-12-11 | Propuesta 006 (avisos): al agregar líneas a una factura ya registrada, avisa si el artículo ya está en ella (y desmarca la línea) y pide confirmar cuando la factura a crédito ya estaba pagada y quedará saldo pendiente. Ficha 02 | - |
| 2026-12-11 | Propuesta 006: botón "Agregar líneas" en Compras para añadir líneas a una factura ya registrada (encabezado bloqueado, sin tocar lo anterior, la cuenta por pagar crece sola), y oferta de agregar solo las líneas que faltan al cargar el zip de una factura ya registrada. Ficha 02 | - |
| 2026-12-11 | Propuesta 006 (solo documentación): agregar líneas a una factura de compra ya registrada, sin duplicarla. Sin cambios de código | - |
| 2026-12-11 | Corrección: el ERP dejaba registrar dos veces la misma factura si el número se escribía distinto ("FE24364" vs "FE 24364"). Ahora la comparación ignora espacios, guiones y mayúsculas, tanto al guardar como en el aviso "ya registrada" de la carga de facturas. Ficha 02 | - |
| 2026-12-11 | Propuesta 005 (etapa 2): al guardar una compra cargada de factura electrónica, el sistema recuerda por proveedor el artículo y la equivalencia de unidades, y guarda el archivo (zip/xml) como respaldo con "Ver archivo" en Compras. Tablas nuevas `factura_alias` y `factura_archivos`. Ficha 02 | - |
| 2026-12-16 | Corrección: al elegir a mano el artículo de una línea del borrador, el recálculo no conocía al proveedor y no aplicaba la regla "cantidad en kg" (la línea quedaba vacía y pedía los kg). Ahora el recálculo recibe el proveedor elegido en el borrador | - |
| 2026-12-16 | Propuesta 005: casilla "Sus facturas traen la cantidad en kg" en Proveedores; con ella, las cantidades de su factura se toman como kg en los artículos por kg sin preguntar. Nueva columna `proveedores.cantidadesEnKg` (migración); queda marcado el proveedor de frutas y verduras (NIT 1040738640). Fichas 01 y 02 | - |
| 2026-12-15 | Propuesta 005: artículos medidos en metros: los metros del nombre ("16 MT") multiplican la cantidad de la factura y el precio sale por metro (papel aluminio: 5 rollos × 16 m = 80 m a ≈ $246,89). Ficha 02 | - |
| 2026-12-15 | Propuesta 005: el empaque del nombre también se lee como "PQ15" / "PAQ 15" / "PAQUETE X 15" (6 paquetes de 15 por $128.640 → 90 und a ≈ $1.429,33); un número seguido de peso o decimal no cuenta como paquete. Ficha 02 | - |
| 2026-12-10 | Corrección de la propuesta 005: cuando el nombre de la factura dice el empaque ("12UND x 25gr"), la cantidad se multiplica por el empaque y el precio por unidad sale de dividir el costo de la línea. Ficha 02 | - |
| 2026-12-10 | Propuesta 005 (etapa 1): en Compras, botón "Cargar factura (zip o xml)" que lee la factura electrónica de la DIAN y arma un borrador de compra para revisar (costo con impuesto, conversión de unidades, artículo sugerido, alertas). Ficha 02 | - |
| 2026-12-10 | Propuesta 005 (solo documentación): registrar compras a partir de la factura electrónica XML, con costo con impuesto incluido, conversión de unidades, diccionario de nombres y alertas. Sin cambios de código | - |
| 2026-12-10 | Mejora del PDF de cotización: el encabezado muestra el cliente y los textos largos (como la dirección) se parten en varias líneas sin salirse del formato. Ficha 06 | - |
| 2026-12-10 | Propuesta 004 (etapa 3): al marcar "Ganado" una cotización con varias opciones se elige cuál aceptó el cliente (la venta se arma con esa), se marcan "Elegida / No elegida" y hay PDF completo y PDF de la opción elegida. Ficha 06 | - |
| 2026-12-10 | Mejora: la dirección del cliente se sugiere como dirección del evento (Agenda al ganar y al crear a mano, "Lugar" de la cotización y edición del CRM); se puede completar o cambiar después. Ficha 06 | - |
| 2026-12-06 | Propuesta 004 (etapas 1 y 2): cotización con hasta 5 opciones en un solo PDF (una página por opción); el CRM muestra el rango de valores. Ficha 06 | - |
| 2026-12-02 | Corrección: cuando el servidor rechaza datos, el mensaje de error de cualquier formulario ahora dice qué falló ("Datos inválidos: …") en vez de solo "Datos inválidos" | - |
| 2026-11-23 | Propuesta 004 (cotización con hasta 5 opciones en un solo archivo). Solo documentación, sin aprobar | - |
| 2026-11-23 | Propuesta 003 (modificar una cotización ya vendida, con versiones y trazabilidad). Solo documentación, sin aprobar | - |
| 2026-11-23 | Entrega 3 de la propuesta 001: ya no se crean ventas ni negocios a mano; las ventas con negocio se editan solo desde el CRM, que ahora edita también opciones de menú, impuesto y vendedor (con valor de lista de referencia). Fichas 03 y 06 | - |
| 2026-11-23 | Entrega 2 de la propuesta 001: "Marcar Ganado" sin preguntas (todo sale de la cotización, venta con fecha del evento) y agenda con contacto y teléfono del cliente. Ficha 06 | - |
| 2026-11-23 | Propuesta 002: el CMV del Dashboard sale del Juego de Inventarios cuando hay conteo #2; antes del cierre muestra un parcial de consumos de eventos. Ficha 04 | - |
| 2026-11-23 | Entrega 1 de la propuesta 001: la cotización exige al menos una opción de menú enlazada (cantidad editable) y el CRM muestra "Ver cotización" en cada negocio. Ficha 06 | — |
| 2026-11-23 | Decisiones del dueño registradas: permisos se mantienen; el CMV del Dashboard saldrá del Juego de Inventarios (propuesta 002); todo negocio nacerá de una cotización (propuesta 001). Solo documentación | — |
| 2026-11-23 | Hoja de ruta de la organización por especificaciones. Solo documentación | `926bb4d` |
| 2026-11-18 | Se organiza la documentación por especificaciones (`docs/specs/`): fichas 01–08, diferencias por confirmar y este registro. Solo documentación, sin cambios de código | — |
| 2026-11-17 | Hace visible el error al guardar una cotizacion y amplia el limite de la descripcion | `739ce5d` |
| 2026-11-17 | Agrega las ilustraciones Mexicano y Plato fuerte asado a las cotizaciones | `2dd256c` |
| 2026-11-10 | Agrega la ilustracion de desayuno a las opciones de cotizacion | `38990a0` |
| 2026-10-29 | El filtro de periodo del CRM tambien filtra las columnas de negocios | `7fab3f0` |
| 2026-10-29 | Actualiza la cuenta de consignacion en las condiciones de las cotizaciones | `0943a85` |
| 2026-10-27 | Permite varias opciones de menu en una venta | `ef4bf0b` |
| 2026-10-12 | El costo unitario ya no queda en cero si existe algun dato de costo | `3aa19a3` |
| 2026-10-12 | Muestra la unidad de medida del articulo al cargar los costos de un evento | `add7fdf` |
| 2026-10-12 | Muestra la unidad de medida del articulo al ingresar una compra | `0e818e1` |
| 2026-10-10 | Agranda el logo de A Fuego en el PDF de la cotizacion | `156b850` |
| 2026-10-10 | Permite marcar a un usuario como vendedor sin cambiar su rol | `477254a` |
| 2026-10-10 | Permite editar cotizaciones y precarga su descripcion desde Opciones de Menu | `93ad3cc` |
| 2026-10-08 | El filtro de periodo de Ventas tambien filtra la tabla de eventos | `87cca79` |
| 2026-10-05 | El inventario fisico y el CMV usan siempre el conteo #2 | `d0453e8` |
| 2026-10-05 | Agrega conteo #1 y #2 al cierre de inventario y plazo de 7 dias | `b8a9341` |
| 2026-10-05 | El inventario final fisico de fin de mes pasa a ser el inicial del mes siguiente | `da7686c` |
| 2026-10-05 | Agrega recetas y costo por opcion de menu con plantilla y carga masiva en Excel | `1c4efc9` |
| 2026-10-05 | Agrega adjuntos en Ventas y trazabilidad del vendedor hasta la Agenda | `7f58f53` |
| 2026-10-01 | Corrige error de build TS2362 en NominaParametrosPage | `45627fd` |
| 2026-10-01 | Agrega la hora de entrada autorizada a la liquidacion de Nomina | `428afaa` |
| 2026-10-01 | Agrega el tope semanal de 42 horas a la liquidación de Nómina | `f7b5007` |
| 2026-09-29 | Agrega el rubro "Seguridad Social" en Gastos Administrativos | `d5e5a8f` |
| 2026-09-29 | Permite editar un abono en Cartera, solo para Administrador | `9e1deca` |
| 2026-09-29 | Agrega botón "Editar" en Ventas y Costos por Evento | `dfb9a41` |
| 2026-09-28 | Corrige "Error interno del servidor" al registrar compras con muchos ítems | `7fab2f3` |
| 2026-09-23 | Agrega filtro de período y tarjeta de total en Compras | `667ef5a` |
| 2026-09-23 | Corrige el costo por defecto del Inventario Final Físico sin compras | `8b9a853` |
| 2026-09-23 | Agrega la unidad de medida a la plantilla de conteo físico | `1d45ca7` |
| 2026-09-23 | Corrige error de build: paréntesis entre ?? y  | `| en InventarioFinalFisicoImportModal|26d70b7` |
| 2026-09-23 | Categoría Utensilios, categoría por ítem en Compras, e Inventario restringido a materia prima con conteo físico por Excel | `c25c987` |
| 2026-09-23 | Corrige el costo unitario de consumo cuando el artículo nunca tuvo compras | `84c094b` |
| 2026-09-23 | Corrige nombres genéricos en Auditoría para Inventario Inicial y otros | `49e63cb` |
| 2026-09-23 | Agrega categoría "Insumos de Aseo" (monitoreo de compras, sin afectar costos) | `044d796` |
| 2026-09-23 | Etapa 4 y 5: menú adaptado a celular y búsqueda por palabras clave | `904e6f9` |
| 2026-09-23 | Etapa 3: rol de Consulta externa (solo lectura) | `d80336c` |
| 2026-09-22 | Etapa 2: notificaciones dentro de la aplicación (sin correo) | `3fb2e7c` |
| 2026-09-22 | Amplía la auditoría a todos los módulos del sistema | `81b5994` |
| 2026-09-22 | Etapa 1: historial de auditoría (panel exclusivo de Administrador) | `9b6998c` |
| 2026-09-22 | Agranda el logo del menú lateral para que llene su casilla | `a8e7208` |
| 2026-09-22 | Corrige descarga de archivos adjuntos de Cliente (atob mal codificado) | `9a54fde` |
| 2026-09-22 | Permite eliminar compras, restringido solo a Administrador | `18fc1fa` |
| 2026-09-22 | Agrega archivos adjuntos al módulo de Clientes | `6f66939` |
| 2026-09-22 | Agrega selección de vendedor en Ventas y Costos por Evento | `bac6131` |
| 2026-09-21 | Restringe cliente/vendedor en Cotizaciones y unifica vendedores con el CRM | `e33fbc2` |
| 2026-09-21 | Restringe el CRM a seleccionar clientes ya creados en el Módulo 1 | `f667a90` |
| 2026-09-21 | Bloquea números de factura repetidos por proveedor en Compras | `6941233` |
| 2026-09-21 | Promedia el costo unitario en Ventas y Costos con el inventario ingresado | `f07c669` |
| 2026-09-18 | Corrige gráfica del CRM desactualizada tras marcar Perdido/Ganado | `eae6aba` |
| 2026-09-17 | Permite editar negocios Ganados en el CRM y sincroniza Venta y Agenda | `001e41d` |
| 2026-09-15 | Permite asignar explícitamente el vendedor de un negocio en el CRM | `336d4dc` |
| 2026-09-15 | Corrige fusión incorrecta de clientes en el CRM por identificación placeholder | `611910c` |
| 2026-09-15 | Permite eliminar negocios del CRM para corregir errores | `a8757c5` |
| 2026-09-15 | Agrega deducciones de EPS y AFP a la liquidación de nómina | `9dfa309` |
| 2026-09-15 | Descuenta almuerzo en cada turno y agrega liquidación de incapacidades | `3e900f3` |
| 2026-09-11 | Agrega ranking de opciones vendidas y tipo de cliente (Corporativo/Persona natural) | `9a57fdc` |
| 2026-09-11 | Corrige fechas mostradas un día atrás en Colombia (CRM, Cartera, Agenda, Compras, Eventos) | `aad7d28` |
| 2026-09-11 | Agrega gráfica circular de resumen comercial y eficiencia al CRM | `2b6010c` |
| 2026-09-10 | Agrega eliminación protegida por contraseña para ventas y artículos | `5a9aa47` |
| 2026-09-10 | Corrige columnas encimadas (CANT/Vr Und/Vr Total) en el PDF de cotización | `d485f7a` |
| 2026-09-10 | Agrega la ilustración de costillas a Cotizaciones | `94d5c14` |
| 2026-09-10 | Agrega módulo de Cotizaciones integrado con el CRM, con export a PDF | `a1c68b3` |
| 2026-09-10 | Agrega Lavandería como rubro de Gastos Administrativos | `7a2992d` |
| 2026-09-10 | Agrega Publicidad como décimo rubro de Gastos Administrativos | `ac97756` |
| 2026-09-10 | Corrige que el inventario final físico apareciera como "sin registrar" | `12e9c7e` |
| 2026-09-09 | Amplía permisos de Administrador/Operación/Ventas y agrega módulo de Usuarios | `b5cccf0` |
| 2026-09-08 | Agrega carga masiva desde Excel, gráfica de ventas/costos/utilidad y logo más grande | `68fb44d` |
| 2026-09-07 | Merge branch 'main' of https://github.com/javierguerreroip-hash/ERPafuego | `c96a3aa` |
| 2026-09-07 | Build completo del ERP A Fuego Catering (fases 0-13 + branding + despliegue) | `11b0c37` |
| 2026-09-07 | Initial commit | `3bcccdb` |
