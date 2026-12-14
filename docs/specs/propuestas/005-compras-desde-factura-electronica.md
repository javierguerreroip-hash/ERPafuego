# Propuesta 005 · Registrar compras a partir de la factura electrónica

**Fecha:** 2026-12-10 · **Módulos:** Compras, Artículos, Proveedores, Cartera (CxP) · **Estado:** APROBADA el 2026-12-10 (con las seis recomendaciones). **Etapas 1 y 2 construidas (la 1 verificada por el dueño con facturas reales; la 2 pendiente de verificar).**

## Petición del dueño
> Automatizar el ingreso de las compras: al adjuntar la factura en "Nueva compra", el ERP registra solo referencia, cantidad, precio, proveedor, fecha y número de factura. Hoy se hace a mano y quita mucho tiempo (~150 facturas al mes, de proveedores distintos).

Retos que planteó: (1) cada factura tiene otra estructura; (2) una factura mezcla impuestos distintos y **nuestro costo es con el impuesto incluido**; (3) las unidades de la factura no siempre son las del sistema (ej. chorizo: 1 und, $26.800, 1,4 kg → precio por kg); (4) un mismo artículo llega con nombres distintos ("Salsa de tomate Heinz" / "Fruco").

## Qué se verificó (10 facturas reales, 8 proveedores)
Todas llegan como `.zip` con el PDF y un **XML** (el formato oficial de la DIAN). El XML dice, en campos fijos y sin importar el proveedor: proveedor y NIT, número, fecha, medio de pago (contado/crédito), vencimiento, y por línea: descripción, cantidad, valor, descuento e impuesto. Eso resuelve el reto 1 sin adivinar columnas. Lo que hay que resolver es lo que **no** viene limpio:

| Hallazgo en las facturas | Cómo se trata |
|---|---|
| El precio unitario a veces ya incluye IVA y a veces no (INVERSIONES EURO: tortilla $7.350 ya con IVA) | Nunca se usa el precio unitario: **costo de la línea = valor de la línea después de descuentos + impuestos de la línea** |
| El descuento ya viene restado en la línea (AVSA, colombina −25 %) | Se respeta: el costo es el neto |
| La unidad del XML miente (la costilla de 6,30 kg viene como "unidad"; Nutresa con un código raro) | La unidad la manda **el artículo del ERP**, no la factura |
| El peso viene en el nombre ("TORTILLA 210GR", "ARROZ X25 LIB X500 GR") | Se lee del nombre; si es dudoso se pregunta una vez |
| Líneas que no son artículos: domicilio, bolsa, impuesto a la bolsa plástica | Van a artículos aparte (decidido por el dueño) |
| El total de la factura difiere por redondeo (AVSA: líneas $454.823, a pagar $454.800) | Se acepta una tolerancia pequeña |
| Caracteres dañados ("DO Y #209;A" por DOÑA) | Se limpia el texto antes de buscar |
| La misma factura llega dos veces (FE564) | Se avisa "ya registrada" |
| Cantidad redondeada (Nutresa: 3,85 kg por $249.887; el precio de $64.990/kg indica 3,845 kg) | El total de la línea manda; la diferencia (0,13 %) no genera alerta |

## La idea: un borrador que tú revisas
1. En **Compras → Nueva compra** adjuntas el `.zip` tal como lo recibes (o solo el `.xml`).
2. El ERP lee el XML y arma el **borrador**: proveedor (por NIT), fecha, número, contado/crédito y vencimiento, y cada línea con el artículo propuesto, la cantidad y el precio ya convertidos al estilo del ERP.
3. Las líneas dudosas salen **marcadas** (ver "Alertas").
4. Corriges lo necesario y confirmas. Se guarda con el mismo mecanismo de hoy (todas las líneas o ninguna, último precio, Cuentas por Pagar si es crédito).
5. El XML y el PDF quedan guardados con la factura, como respaldo.

No se guarda nada sin tu confirmación. Más adelante, cuando el sistema demuestre su precisión, se puede permitir "aprobar sin revisar" las facturas sin alertas; eso se decide aparte.

## Reglas propuestas

### 1. Datos de la factura
- **Fecha de la compra = fecha de la factura** (decidido por el dueño).
- **Proveedor:** se busca por NIT. Si no existe, el borrador propone crearlo con el NIT y el nombre de la factura, y se crea al confirmar.
- **Pago:** medio de pago "contado" → contado; si no, **crédito** con la fecha de vencimiento de la factura (genera Cuenta por Pagar, como hoy).
- **No se repite factura del mismo proveedor** (regla vigente). El borrador lo avisa antes de intentar guardar.
- Las **notas crédito** no se procesan en la primera etapa; se avisa que no se pueden cargar.

### 2. Costo con impuesto incluido
- **Costo de la línea** = valor de la línea tras descuentos de línea + impuestos de esa línea (IVA, impuesto al consumo, etc.).
- Se usa tal cual aunque una factura mezcle 0 %, 19 % y excluidos.
- El **impuesto a la bolsa plástica** que viene como línea aparte (base $0) se registra en el artículo de bolsas, para que el total de la factura cuadre (ej. $126.000 + $73 = $126.073).
- **Domicilio y bolsas** se registran como artículos aparte (decidido por el dueño); si el artículo no existe, el borrador pide elegirlo o crearlo.

### 3. Unidades (regla central)
- **La unidad del artículo en el ERP manda.** Unidades hoy confirmadas por el dueño: **carnes, arroz y verduras → kg; panes → unidad.**
- **El valor de la línea nunca cambia al convertir;** solo se convierte la cantidad, y el precio sale de dividir el costo entre la cantidad ya convertida.
- Casos:
  - Artículo en kg y la factura en kg → directo.
  - Artículo en kg y la factura en unidades con el peso en el nombre → cantidad = unidades × peso (con g, kg y lb convertidos a kg).
  - Artículo en unidad y la factura en unidades → directo (el peso del nombre no se usa). **Excepción (2026-12-10):** si el nombre dice el empaque ("PAPA MARGARITA 12UND x 25gr"), cada unidad de la factura son 12 unidades: $25.050 → 12 und a $2.087,50.
  - Peso dudoso o ausente (ej. "X25 LIB X500 GR": ¿25 bolsas de 500 g o 25 libras?) → el borrador **pregunta una vez** y guarda la equivalencia.
- **Ejemplos con las facturas reales:** hamburguesa 35 und × 150 g = 5,25 kg → **$40.000/kg**; arroz Doña Pepa, 2 bultos de 25 × 500 g = 25 kg → **$4.600/kg** (se confirma); tortilla y baguette (panes) → por unidad: $7.350 y $5.750; colombina AVSA 22,45 kg con 25 % de descuento → **$19.950/kg**.

### 4. Nombres distintos, un solo artículo
- El ERP aprende un **diccionario por proveedor**: "texto de la factura" (o el código del proveedor, que es más estable) → artículo del ERP, más la equivalencia de unidades si aplica.
- Orden de búsqueda: código del proveedor → texto exacto ya aprendido → texto parecido (se sugiere, no se asume) → sin coincidencia (se elige a mano).
- Los artículos son **genéricos**: "Salsa de tomate" cubre Heinz y Fruco. Cada confirmación del dueño se recuerda; la segunda vez no hay que repetirla.

### 5. Alertas (lo que sale marcado en el borrador)
- Artículo no reconocido, o equivalencia de unidades por confirmar.
- Total de la factura que no cuadra con la suma de las líneas (tolerancia de pesos por redondeo).
- Precio por unidad muy distinto al de la **última compra** del artículo (por defecto ±25 %): es la alerta que atrapa los errores de conversión de unidades.
- Factura ya registrada; proveedor nuevo; moneda distinta de COP; fecha futura.

### 6. Guardado
- Se usa el mismo guardado de Compras (todo o nada, último precio, CxP). Cada línea se guarda con su **valor exacto de la factura**; el precio unitario se deriva de él, de modo que un redondeo de centavos no cambie el total (detalle técnico a resolver al construir).
- Quién puede: los mismos roles que hoy registran compras (Administrador, Operación, Ventas).

## Privacidad y uso de IA
- El **XML se lee en el servidor, sin IA.** No sale de tu sistema.
- La IA (Claude) se usaría **solo para PDF sin XML y fotos**, con autorización del dueño dada el 2026-12-10. En ese caso el contenido de la factura (incluido el NIT de la empresa) se envía al servicio de Claude. Requiere una clave de cuenta, guardada como variable de entorno en Netlify, y su costo se mide en la prueba antes de generalizar.

## Etapas
1. **Leer el XML y armar el borrador** (zip o xml), con costo con impuesto, conversión de unidades, alertas y guardado. **CONSTRUIDA 2026-12-10** (botón "Cargar factura (zip o xml)" en Compras). En esta etapa el artículo se **sugiere por parecido de nombre** y el usuario lo confirma cada vez; las equivalencias de unidades dudosas se preguntan cada vez. Aún **no** se guarda el XML/PDF de respaldo.
2. **Memoria y respaldo:** el diccionario de nombres (por proveedor) y las equivalencias de unidades aprenden de cada confirmación; se guardan el XML y el PDF con cada factura. **CONSTRUIDA 2026-12-11.** La memoria se guarda por código del proveedor y por texto; la equivalencia solo se recuerda cuando el usuario corrigió la cantidad. El archivo (zip/xml original) se guarda con la compra y se descarga con "Ver archivo".
3. **Bandeja de facturas pendientes con carga múltiple:** se arrastran varios zips de una vez y quedan como borradores por revisar. **CONSTRUIDA 2026-12-11.** Botón "Bandeja de facturas (N)" en Compras. La bandeja **se guarda en la base de datos** (tabla `facturas_pendientes`), así no se pierde al recargar y la misma bandeja la llenará después el Apps Script. Reglas: (a) se aceptan .zip y .xml de hasta 4 MB, de uno en uno; las notas crédito se rechazan; (b) una factura **ya registrada** como compra no entra a la bandeja (se avisa); (c) una factura **ya presente** en la bandeja no se repite (la clave es proveedor + número sin espacios ni guiones); (d) "Revisar" abre el mismo borrador de "Cargar factura" (con la memoria del proveedor al día) y, al guardar, la factura sale de la bandeja y su archivo queda como respaldo de la compra; (e) "Descartar" la saca sin registrar nada (si se vuelve a cargar, se reactiva); (f) los pendientes que traen un proveedor no registrado se marcan "proveedor nuevo" y se crea con un clic al revisar. Pueden usarla Administrador, Operación y Ventas.
4. **Conexión automática:** el Apps Script del dueño, que ya copia los zips del correo a Drive, envía además cada zip al ERP (con una clave secreta) y llena la bandeja solo. Sin necesidad de Google Cloud. **CONSTRUIDA 2026-12-11 y ACTIVADA Y VERIFICADA 2026-12-14** (el script corre cada hora; la primera corrida dejó 12 facturas en la bandeja). Para que funcione el envío, el script necesita el permiso de Google "conectarse a un servicio externo" (`script.external_request`), declarado en su `appsscript.json`; al agregarlo hubo que retirar y volver a conceder la autorización del proyecto. Reglas: (a) el ERP expone `POST /api/integraciones/bandeja-facturas`, que se autentica con la clave `BANDEJA_API_KEY` (variable de Netlify, mínimo 32 caracteres) enviada en el encabezado `x-api-key`; sin clave configurada responde 503 y con clave errónea 401; (b) esa clave **solo** permite dejar facturas en la bandeja (misma regla que la carga manual: no entran notas crédito, ni facturas ya registradas, ni repetidas) y queda marcada con origen SCRIPT; no lee ni registra compras; (c) el script, cada hora y después de guardar en Drive, envía los `.zip`/`.xml` de la carpeta creados en los últimos 7 días que aún no haya enviado (los marca en la descripción del archivo de Drive: "ERP: enviada"); si el ERP no responde, reintenta en la hora siguiente; (d) la URL y la clave viven en las Propiedades del script, nunca en el código; (e) el script de referencia está en `docs/integraciones/apps-script-facturas.gs`. En la primera corrida entran a la bandeja las facturas de los últimos 7 días que no estén registradas.
5. **PDF y fotos con IA**, con las mismas alertas. **APLAZADA por decisión del dueño (2026-12-14): por ahora no se quiere el costo de la IA; las facturas sin XML se siguen registrando a mano.** Las notas crédito siguen rechazándose; el ERP solo se usa para alimentar las compras.

Cada etapa se publica y se prueba sola, con unas 20 facturas reales antes de pasar a la siguiente.

## Criterios de aceptación
- [ ] Un `.zip` o un `.xml` de una factura de AVSA, INVERSIONES EURO, La Riojana, Nutresa, Panadería Strigus, San Fernando Orozco y Maribel Cardona se lee sin errores y arma el borrador completo.
- [ ] Colombina AVSA: 22,45 kg, costo de la línea $447.877 → ≈ $19.950/kg.
- [ ] Tortilla de EURO: costo de la línea $29.400 (base $24.706 + IVA $4.694) por 4 unidades → $7.350 por unidad.
- [ ] Costilla de La Riojana: 6,30 kg, aunque el XML la llame "unidad".
- [ ] El impuesto a la bolsa de $73 queda registrado y el total de la factura da $126.073.
- [ ] Hamburguesa 35 × 150 g → 5,25 kg a $40.000/kg (si el artículo está en kg).
- [ ] Arroz Doña Pepa pregunta el peso y, al confirmar, guarda 25 kg a $4.600/kg; en la siguiente factura ya no pregunta.
- [ ] La factura FE564 a crédito (vence 2027-01-09) crea su Cuenta por Pagar; cargarla de nuevo es rechazado.
- [ ] La diferencia de $23 de AVSA entre líneas y total no genera error.
- [ ] Nada se guarda sin que el usuario confirme.
- [ ] Un usuario Consulta no puede registrar.

## Pruebas que la vigilarán
Pruebas automáticas de la conversión de unidades y del costo de línea (con las cifras de las facturas reales, sin subir los archivos completos), porque estas cuentas alimentan el inventario y el CMV.

## Decisiones ya tomadas por el dueño (2026-12-10)
- Todas las facturas llegan con XML; las pocas fotos y PDF sin XML irán por IA (autorizado).
- Descuentos: bajan el costo del producto.
- Domicilio y bolsa: artículos aparte.
- Fecha de la compra: la de la factura.
- Artículos genéricos (sin marca).
- Unidades: carnes, arroz y verduras en kg; panes en unidad.

## Decisiones que faltan (recomendación entre paréntesis)
1. **Proveedor nuevo:** ¿se crea con un clic desde el borrador? (Sí.)
2. **Impuesto a la bolsa:** ¿va al artículo de bolsas? (Sí.)
3. **Tolerancia de cuadre** entre líneas y total: ¿±$100? (Sí.)
4. **Alerta de precio** contra la última compra: ¿±25 %? (Sí.)
5. **Respaldo:** ¿guardar el XML y el PDF con cada factura? (Sí, con el límite actual de 3 MB por archivo.)
6. **Notas crédito:** ¿quedan para una etapa posterior? (Sí.)
