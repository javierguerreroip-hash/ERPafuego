# 02 · Compras

**Estado:** vigente · **Verificado contra el código:** 2026-11-18

## Para qué sirve
Registrar lo que se compra a proveedores. Alimenta tres cosas: el **último
precio de compra** de cada artículo, la fila "Compras" del Inventario/CMV y
las **Cuentas por Pagar** (si la compra fue a crédito).

## Reglas
- Se registra por **factura**: proveedor, fecha, número de factura, condición de pago (contado/crédito) y, si es crédito, fecha de vencimiento. Cada factura lleva **varios ítems** (artículo, cantidad, precio unitario). Cada ítem queda como un registro de compra independiente, **todos guardados juntos o ninguno**.
- Al guardar, el **último precio de compra** del artículo se actualiza solo.
- En el formulario, cada ítem tiene primero un selector de **Categoría** que filtra los artículos (solo ayuda visual; la categoría real es la del artículo). Los selectores y el texto de ayuda muestran la **unidad de medida** del artículo (2026-10-12).
- **No se repite el número de factura para el mismo proveedor** (2026-09-21). Distintos proveedores sí pueden repetir número. **La comparación ignora espacios, guiones y mayúsculas** (2026-12-11): "FE24364", "FE 24364" y "fe-24364" son la misma factura (antes se comparaba letra por letra y una factura se podía registrar dos veces).
- Las compras **no se editan**. Para corregir, solo el **Administrador** puede **eliminar**, con la contraseña de autorización. Al eliminar: se recalcula el último precio de compra del artículo (la compra más reciente que quede, o $0), y si era la última línea de una factura a crédito se borra su cuenta por pagar. Se **bloquea** si esa factura ya tiene abonos registrados.
- Filtro de período (por defecto, el mes actual) y tarjeta "Total de compras" que suma lo que se ve en pantalla (respeta período y buscador).
- Las compras de categorías de monitoreo (Insumos de Aseo, Utensilios) se registran normal; solo se excluyen de costeo e inventario.

### Carga desde la factura electrónica (propuesta 005, etapa 1 — 2026-12-10)
- Botón **"Cargar factura (zip o xml)"** en Compras: se adjunta el `.zip` tal como llega del correo, o el `.xml`. El servidor lo lee **sin IA** y devuelve un **borrador**; **nada se guarda hasta que el usuario confirma** con "Guardar compra" (mismo guardado de siempre: todo o nada, último precio, Cuenta por Pagar si es crédito).
- **Costo de cada línea = valor de la línea tras descuentos + impuestos de la línea** (el costo es con impuesto incluido). No se usa el precio unitario de la factura (a veces ya trae IVA, a veces no). Los impuestos del encabezado que ninguna línea trae (ej. impuesto a la bolsa) se agregan como una línea aparte para que el total cuadre.
- **La unidad del artículo manda** (la unidad del XML no es confiable). El valor de la línea no cambia al convertir: la cantidad se convierte a la unidad del artículo y el precio sale de dividir el costo entre esa cantidad. Con el artículo en kg: factura en kg → directa; unidades con el peso en el nombre ("150 GR") → unidades × peso; decimal sin unidad clara → se toma como kg con aviso; nombre con varios pesos o empaque ("X25 LIB X500 GR") o entero sin peso → **se pregunta**. Con el artículo por unidad: cantidad de la factura (el peso del nombre no se usa), **salvo que el nombre diga el empaque** ("12UND x 25gr": 1 unidad de la factura son 12 unidades; $25.050 → 12 und a $2.087,50). Con el artículo en kg, un empaque con peso ("12UND x 25gr") son 0,3 kg por unidad de la factura (2026-12-10). **Paquetes "PQ15" (2026-12-15):** el empaque también se lee como "PQ15", "PAQ 15" o "PAQUETE X 15" (paquete de 15 unidades). Ejemplo real: "1 RECIPIENTE 1000 GR ECOLOGI PQ15 SEED C", 6 paquetes a $21.440 = $128.640 → **90 unidades a ≈ $1.429,33 cada una**. El número después de PQ/PAQ **no** cuenta como paquete si es un peso o volumen ("PAQUETE X 500 GR", "PAQ 2.5 KG") ni un decimal. Otros ejemplos reales de desechables: "PLATO 26CM … PQ20" 6 × $13.660 → 120 und a $683; "TENEDOR … PQ 100" 1 × $12.190 → 100 und a $121,90. **"CJ 17", "CJ20", "CJ 40" es la caja del proveedor y no multiplica nada**: si la factura vende por unidad ("PAPEL ALUMINIO 16 MT … CJ 40", 5 und a $3.950,20), la cantidad queda en 5. **Artículos por metro (2026-12-15):** si el artículo está en metros ("m", "mt", "mts", "metros"), los metros del nombre ("16 MT") multiplican la cantidad de la factura: papel aluminio 5 rollos × 16 MT = **80 m a ≈ $246,89 por metro** (costo $19.751). El valor de la línea no cambia. Si el nombre no dice los metros, se pregunta. "26CM" (centímetros) no cuenta como metros. Si alguna vez una línea se factura por caja, se corrige la cantidad a mano una vez y el sistema recuerda la equivalencia para ese proveedor.
- **Fecha de la compra = fecha de la factura.** Medio de pago "1" = contado; otro = crédito con el vencimiento de la factura. Proveedor por **NIT** (tolera el dígito de verificación); si no existe se crea con un clic desde el borrador.
- **Artículo sugerido por parecido de nombre** (etapa 1, sin memoria): el usuario lo confirma o lo cambia; al cambiarlo se recalcula cantidad y precio. Las líneas dudosas salen en naranja y hay que corregirlas o pulsar "Está bien" antes de guardar.
- **Alertas:** total que no cuadra con las líneas (tolerancia $100 por redondeo), precio ±25 % frente a la última compra, factura ya registrada (bloquea el guardado), proveedor nuevo, moneda distinta de COP, fecha futura, crédito sin vencimiento. Las notas crédito y los PDF/fotos sin XML todavía no se cargan.
- Quién puede: los mismos roles que registran compras (Administrador, Operación, Ventas). Consulta no ve el botón.
- **Memoria por proveedor (etapa 2 — 2026-12-11):** al guardar una compra cargada de factura, el sistema recuerda, para ese proveedor, qué artículo corresponde a cada línea (por el **código del proveedor** y por el **texto**, normalizado sin tildes ni mayúsculas) y, si el usuario **corrigió la cantidad** que el sistema calculó, la **equivalencia** (unidades del artículo por cada unidad de la factura, ej. 12,5 kg por bulto). La próxima factura de ese proveedor trae el artículo ya puesto ("recordado", pesa más que la sugerencia por parecido de nombre) y aplica la equivalencia sin preguntar. Si el usuario cambia el artículo, lo nuevo reemplaza a lo recordado. Los artículos son genéricos: varios textos (Heinz, Fruco) pueden apuntar al mismo artículo.
- **Agregar líneas a una factura ya registrada (propuesta 006 — 2026-12-11):** en el listado, junto al número de factura, el enlace **"Agregar líneas"** abre un formulario con el encabezado bloqueado (proveedor, número tal como está registrado, fecha, condición y vencimiento) y solo las líneas nuevas editables. Se crean únicamente las líneas nuevas; **no se modifica ninguna línea existente** ni el archivo de respaldo. Si la factura es a crédito, su cuenta por pagar crece sola (se calcula con la suma de las líneas) y, si ya estaba pagada, queda saldo pendiente por lo agregado. Al cargar el zip/xml de una factura ya registrada, el borrador ofrece "Agregar líneas a la factura" con las líneas cuyo artículo ya está en la factura **desmarcadas** (se pueden volver a marcar). No pide contraseña de autorización (no borra nada). Lo hacen los mismos roles que registran compras. **Avisos antes de guardar:** (a) si el artículo elegido ya está en esa factura, la línea se desmarca y se explica por qué (se puede volver a marcar si la factura trae el mismo artículo dos veces; en el formulario manual se pregunta); (b) si la factura es a crédito y ya estaba pagada, se pide confirmar que quedará un saldo pendiente por lo agregado.
- **Bandeja de facturas pendientes (propuesta 005, etapa 3 — 2026-12-11):** el botón "Bandeja de facturas" abre una lista donde se arrastran o se eligen **varios** .zip/.xml de una vez (de 4 MB cada uno como máximo). Cada factura leída queda **pendiente** hasta que se revisa: "Revisar" abre el borrador de siempre y, al guardar la compra, sale de la bandeja y su archivo queda como respaldo. Las facturas **ya registradas** no entran (se avisa) y una factura no se repite en la bandeja aunque el número lleve espacios o guiones distintos. "Descartar" la saca sin registrar nada. La bandeja persiste en la base de datos (no se pierde al recargar).
- **Peso bruto y neto en el nombre (2026-12-11):** cuando el nombre de la factura trae peso **bruto y neto** ("1000G BRUTO 700G NETO"), se usa **siempre el peso bruto** para pasar a kg; si no trae peso bruto, se usa el neto (o el único peso que diga). Ej.: anillos de calamar, 4 bolsas de 1000 g bruto por $120.000 → 4 kg a $30.000/kg. Aplica a todos los proveedores.
- **Conexión con el Apps Script (propuesta 005, etapa 4 — 2026-12-11):** el script del dueño envía a la bandeja, cada hora, los zips/xml que descarga del correo a Drive. El ERP los recibe en `POST /api/integraciones/bandeja-facturas` con una clave secreta (`BANDEJA_API_KEY` en Netlify, `ERP_CLAVE` en las propiedades del script). Esa clave solo permite agregar a la bandeja (no leer ni registrar compras). Las facturas llegan con origen "Script", sin duplicar las ya registradas ni las ya presentes en la bandeja. Se revisan y confirman como cualquier otra.
- **Respaldo (etapa 2):** el archivo adjuntado (.zip o .xml) se guarda con la compra; en el listado aparece "Ver archivo" junto al número de factura y lo pueden descargar todos los roles que ven Compras. Si se elimina la última línea de una factura, se elimina también su archivo.
- Si falla el guardado de la memoria, la compra ya guardada no se revierte (la memoria es solo una ayuda).

## Quién puede hacer qué
| Rol | Ver | Registrar | Eliminar |
|---|---|---|---|
| Administrador | Sí | Sí | Sí (con contraseña) |
| Operación, Ventas | Sí | Sí | No |
| Consulta | Sí | No | No |

## Criterios de aceptación
- [ ] Registrar una factura de 12 ítems (con artículos repetidos) termina bien y no da "Error interno".
- [ ] Registrar la misma factura dos veces para el mismo proveedor es rechazado, aunque el número se escriba con un espacio o guion distinto ("FE24364" vs "FE 24364").
- [ ] Tras registrar, el último precio de compra del artículo cambia en Artículos.
- [ ] Al elegir un artículo se ve su unidad de medida.
- [ ] Eliminar una compra de una factura con abonos es rechazado con mensaje claro.
- [ ] Un usuario Operación no ve el botón Eliminar.
- [ ] (Propuesta 005) Cargar el zip de una factura electrónica muestra el borrador con proveedor, fecha, número y líneas; nada se guarda hasta confirmar.
- [ ] (Propuesta 005) Colombina AVSA: 22,45 kg, costo $447.877 → ≈ $19.950/kg. Tortilla EURO: costo $29.400 por 4 und → $7.350 por unidad.
- [ ] (Propuesta 005) Costilla La Riojana: 6,30 kg aunque el XML diga "unidad". El impuesto a la bolsa ($73) queda en el total: $126.073.
- [ ] (Propuesta 005) Hamburguesa 35 und × 150 g → 5,25 kg a $40.000/kg (artículo en kg). El arroz con peso ambiguo pide confirmar.
- [ ] (Propuesta 005, etapa 2) Tras guardar una factura de un proveedor, cargar otra con el mismo producto trae el artículo ya elegido con la leyenda "recordado". Si en la primera se corrigió la cantidad (ej. arroz en bultos de 12,5 kg), la segunda aplica esa equivalencia sin preguntar.
- [x] (Propuesta 005, etapa 4 — verificado 2026-12-14: 12 facturas llegaron solas a la bandeja) Con la clave correcta, el script deja las facturas nuevas de la carpeta de Drive en la bandeja; con la clave equivocada o sin configurar, el ERP las rechaza (401/503) y no entra nada. Reenviar las mismas facturas no las duplica.
- [ ] (Propuesta 005, etapa 3) En la bandeja se pueden soltar varios zips a la vez; cada uno queda como pendiente con proveedor, factura, fecha y total. Una factura ya registrada o ya presente en la bandeja se avisa y no se repite.
- [ ] (Propuesta 005, etapa 3) "Revisar" abre el borrador; al guardar, la factura sale de la bandeja y su compra queda con "Ver archivo". Cerrar el borrador sin guardar la deja pendiente. "Descartar" la saca sin registrar.
- [ ] (Propuesta 006) En una factura registrada, "Agregar líneas" abre el formulario con el encabezado bloqueado; al guardar, solo se crean las líneas nuevas y las anteriores no cambian.
- [ ] (Propuesta 006) Agregar una línea a una factura a crédito aumenta su Cuenta por Pagar; si estaba pagada, aparece saldo pendiente por lo agregado.
- [ ] (Propuesta 006) Al elegir en el borrador un artículo que ya está en la factura registrada, la línea se desmarca con una nota. En una factura a crédito ya pagada, agregar líneas pide confirmar el saldo pendiente.
- [ ] (Propuesta 006) Cargar el zip de una factura ya registrada ofrece "Agregar líneas a la factura", con las líneas ya existentes desmarcadas.
- [ ] (Propuesta 005, etapa 2) La compra guardada desde una factura muestra "Ver archivo" y descarga el zip/xml original. Al eliminar la última línea de esa factura desaparece su archivo.
- [ ] (Propuesta 005) Cargar de nuevo una factura ya registrada avisa y no deja guardar. Una factura a crédito (FE564, vence 2027-01-09) crea su Cuenta por Pagar al guardar.

## Decisiones y su porqué
- **Límite de tiempo de la transacción = 20 s** (2026-09-28). Una factura real de 12 ítems tardaba ~6 s y superaba el límite por defecto (5 s). Se resolvió validando todos los artículos con una sola consulta antes de abrir la transacción.
- El número de factura no es único en la base de datos porque una factura real trae varias filas con el mismo número; la validación corre antes de crear el lote.

## Prueba que la vigila
Manual (flujo de factura de varios ítems). Pruebas automáticas de la lectura de la factura y de la conversión de unidades y costo en `apps/api/src/modules/compras/factura.calculations.test.ts` (cifras de facturas reales). Las fórmulas de promedio de costo están en `evento.calculations.test.ts`.
