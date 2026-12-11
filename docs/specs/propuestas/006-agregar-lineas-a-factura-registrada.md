# Propuesta 006 · Agregar líneas a una factura ya registrada

**Fecha:** 2026-12-11 · **Módulos:** Compras, Cartera (CxP) · **Estado:** APROBADA el 2026-12-11 ("de acuerdo" a las cuatro recomendaciones) y CONSTRUIDA el mismo día, pendiente de verificar en el ERP.

## Petición del dueño
> Quiero el botón de agregar líneas (a una factura que ya está registrada).

## Para qué sirve
A veces, al registrar una factura, se olvida una línea (ej. la factura 07SL167453 de Inversiones Euro: se guardaron 4 líneas y la quinta se cargó después). Hasta el 2026-12-10 eso se resolvía, sin querer, escribiendo el número de factura con una variación (un espacio, un punto). Desde el 2026-12-11 el ERP trata esas variaciones como la **misma** factura y bloquea el segundo registro (para que no se pueda duplicar una factura entera). Falta una salida correcta para "me faltó una línea".

La salida es agregar líneas **a la factura existente**, de forma explícita y sin tocar lo ya registrado.

## Reglas propuestas

### 1. Dónde está el botón
- En el listado de **Compras**, junto al número de cada factura, un enlace **"Agregar líneas"** (al lado de "Ver archivo"). Un clic abre un formulario con el **encabezado bloqueado** (proveedor, número de factura, fecha, condición de pago y vencimiento, tal como están registrados) y solo las **líneas nuevas** editables (categoría, artículo, cantidad, precio), igual que "Nueva compra".
- Al cargar una factura electrónica (zip/xml) que **ya está registrada**, en lugar de solo bloquear, el borrador ofrece **"Agregar las líneas que faltan a la factura ya registrada"**: las líneas cuyo artículo ya está en esa factura salen **desmarcadas** (con la nota "ya registrada"), y las demás marcadas. El usuario revisa y confirma.

### 2. Qué se guarda
- Solo se crean las líneas nuevas, con los **mismos datos de encabezado** de la factura (proveedor, número exactamente como está registrado, fecha, condición, vencimiento). **No se modifica ninguna línea existente.**
- El **último precio de compra** de los artículos de las líneas nuevas se actualiza, como en cualquier compra.
- Si la factura es **a crédito**, su Cuenta por Pagar ya existe: el valor de la factura (la suma de sus líneas) **aumenta solo** con las nuevas. Si ya estaba pagada, vuelve a mostrar un saldo pendiente por el valor agregado.
- Si se cargó con archivo (zip/xml), el archivo guardado **no se reemplaza**.
- El número de factura no se puede cambiar aquí (para eso no hay edición: se elimina y se vuelve a registrar, como hoy).

### 3. Quién puede
- Los mismos roles que registran compras: Administrador, Operación y Ventas. Consulta no ve el enlace.

### 4. Trazabilidad
- Cada línea queda con su propia fecha y hora de registro y su usuario, como todas las compras; el historial de cambios del sistema las muestra. Así se distingue una línea original de una agregada después.

## Criterios de aceptación
- [ ] En Compras, una factura registrada muestra "Agregar líneas"; el encabezado sale bloqueado.
- [ ] Agregar una línea a una factura de contado la suma al valor de la factura y actualiza el último precio del artículo; las líneas anteriores no cambian.
- [ ] Agregar una línea a una factura a crédito aumenta su Cuenta por Pagar; si estaba pagada, aparece saldo pendiente por lo agregado.
- [ ] Cargar el zip de una factura ya registrada ofrece agregar las líneas que faltan, con las ya existentes desmarcadas.
- [ ] No se puede crear una factura duplicada por esta vía: el número queda fijo.
- [ ] Un usuario Consulta no ve el enlace.

## Pruebas que la vigilarán
Prueba automática de la regla "las líneas ya registradas no se repiten" (comparar por artículo) y del recálculo de la factura a crédito; el resto, manual.

## Decisiones que faltan (recomendación entre paréntesis)
1. **Líneas ya registradas al cargar un zip:** ¿se desmarcan las que tienen un artículo que ya está en esa factura? (Sí; el usuario puede volver a marcarlas si el mismo artículo aparece dos veces en la factura.)
2. **Factura a crédito ya pagada:** ¿se permite agregar líneas aunque quede saldo pendiente? (Sí, con un aviso antes de guardar.)
3. **¿Quién puede?** ¿Los mismos que registran compras? (Sí.)
4. **¿Se pide contraseña de autorización** como al eliminar? (No: agregar una línea no destruye datos, y la contraseña se reserva para el borrado.)
