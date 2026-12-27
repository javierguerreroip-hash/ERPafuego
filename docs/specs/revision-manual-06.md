# Revisión manual · ficha 06 (CRM, Cotizaciones y Agenda)

Un solo recorrido con **una venta de prueba**. Sirve para cerrar las casillas
sin verificar de la [ficha 06](06-crm-cotizaciones-agenda.md).

**Cómo usarla:** sigue los pasos en orden. Al final de cada uno está lo que
**debe pasar**. Anota el número de los que fallen y, si sale un mensaje, cópialo.

## Antes de empezar

- Entra con tu usuario **Administrador** y recarga con **Ctrl + Shift + R**.
- En **Clientes**, crea un cliente llamado **PRUEBA** (con dirección).
- La fecha del evento de prueba será **15 de junio de 2027**. Así no mueve las
  cifras de ningún mes real.
- **No registres abonos** en la venta de prueba: con abonos no se puede eliminar.

## Parte A · Armar la cotización (Cotizaciones → Nueva cotización)

Cliente PRUEBA, asunto "PRUEBA revisión", fecha 15/06/2027.

- [ ] **1.** En un ítem de menú elige **Paella Valenciana**.
  *Debe pasar:* se llenan solos el valor unitario y la descripción.
- [ ] **2.** Borra el asunto y pulsa **Guardar cotización**. Después vuelve a escribirlo.
  *Debe pasar:* aparece un mensaje en rojo, a la vista, y no guarda.
- [ ] **3.** Abre PowerShell y pega la línea de abajo. Luego, en la descripción, selecciona todo (Ctrl + A), pega (Ctrl + V) y guarda.

  ```powershell
  'a' * 10001 | Set-Clipboard
  ```

  *Debe pasar:* no guarda y avisa que la descripción es demasiado larga.
- [ ] **4.** Repite con la línea de abajo y guarda.

  ```powershell
  'a' * 5000 | Set-Clipboard
  ```

  *Debe pasar:* guarda bien. Después edítala y pulsa "Restaurar desde Opciones de Menú".
- [ ] **5.** Mira el selector de **Ilustración**. Elige dos o tres distintas y pulsa **Descargar vista previa (PDF)** con cada una.
  *Debe pasar:* hay 8 ilustraciones y se ven completas, sin recortes.
- [ ] **6.** En ese mismo PDF mira el encabezado.
  *Debe pasar:* el logo se ve grande y no tapa el número ni la fecha.

Guarda la cotización.

## Parte B · Mientras está "Cotizado"

- [ ] **7.** En **Cotizaciones**, pulsa **Editar**, cambia los invitados o una cantidad y guarda. Ve a **CRM de Ventas**.
  *Debe pasar:* el negocio muestra el valor nuevo.
- [ ] **8.** En el CRM filtra por **Mes** con fecha de referencia en diciembre de 2026, y después en junio de 2027.
  *Debe pasar:* la prueba no aparece en diciembre y sí en junio.

## Parte C · Ganar el negocio

En el CRM, con el filtro en junio de 2027, pulsa **Marcar Ganado** y confirma.

- [ ] **9.** Revisa **Ventas** y **Agenda de Eventos** (junio de 2027).
  *Debe pasar:* las dos muestran el mismo vendedor del negocio.
- [ ] **10.** En la Agenda, abre el registro de la prueba.
  *Debe pasar:* el campo Vendedor está bloqueado.
- [ ] **11.** Vuelve al CRM y mira la tarjeta ganada.
  *Debe pasar:* no tiene botón **Eliminar**.
- [ ] **12.** En Cotizaciones mira la fila de la prueba y ábrela.
  *Debe pasar:* dice **Modificar vendida** (no "Editar"), y Cliente y Vendedor están bloqueados. Sal sin guardar.
- [ ] **13.** En la Agenda, busca un evento antiguo que no haya nacido de una cotización (cambia el período).
  *Debe pasar:* en la columna "Vendido" muestra "—". Si no tienes ninguno, anota "no aplica".

## Parte D · Modificar la venta

Antes: en **Ventas**, abre la prueba y carga **un consumo** pequeño. Anota el costo total.

- [ ] **14.** En Cotizaciones pulsa **Modificar vendida**, agrega una opción de menú, escribe el motivo y confirma. Mira **Ventas** y **Cartera**.
  *Debe pasar:* el consumo y el costo siguen iguales, y el saldo en Cartera sube al nuevo valor.
- [ ] **15.** Modifica otra vez, cambiando solo la fecha al **16/06/2027**.
  *Debe pasar:* la Agenda muestra el 16; contacto, hora y dirección no cambian.
- [ ] **19.** Después de modificar, mira la prueba en **CRM**, **Ventas** y **Agenda** (botón Editar del evento).
  *Debe pasar:* CRM y Ventas dicen "Cotización v2 (original $…)"; la Agenda muestra la logística vendida; en el CRM el botón "Hora y dirección" solo pide esos dos datos.

## Parte E · Permisos (necesita un usuario de Operación)

- [ ] **16.** Como Administrador, en **Cartera** registra un pago igual al valor de la venta. Entra con el usuario de **Operación**, modifica la cotización quitando la opción que agregaste y confirma.
  *Debe pasar:* lo rechaza porque el valor queda por debajo de lo ya pagado.
- [ ] **17.** Con ese mismo usuario de Operación abierto, mira la campana de notificaciones después de que el Administrador guarde un cambio en la Agenda.
  *Debe pasar:* aparece una notificación sin leer (puede tardar 30 segundos).
- [ ] **18.** Como Administrador, modifica la fecha al **15/01/2020**. Entra como Operación e intenta modificarla de nuevo.
  *Debe pasar:* lo rechaza porque el evento ya pasó.

## Al terminar: limpiar

1. En **Ventas** (período de enero de 2020), borra el consumo de prueba.
2. Elimina la venta de prueba (pide la contraseña de autorización). El negocio vuelve a "Cotizado".
3. En el **CRM** (enero de 2020), elimina el negocio.
4. En **Clientes**, desactiva el cliente PRUEBA.

La cotización de prueba **queda en el listado**: el ERP no permite borrar
cotizaciones. Se reconoce por el nombre PRUEBA.

## Qué casilla cierra cada paso

| Paso | Casilla de la ficha 06 |
|---|---|
| 1–6 | Cotizaciones: Paella, mensaje de error, descripción larga, ilustraciones, logo |
| 7 | Editar "Cotizado" cambia el CRM |
| 8 | Filtro por fecha del evento |
| 9–10 | Mismo vendedor y bloqueado en Agenda |
| 11 | Un negocio ganado no se elimina |
| 12 | Cotización vendida: vendedor bloqueado y sin edición normal |
| 13 | Venta antigua sin botón |
| 14 | Consumos intactos y Cartera recalculada |
| 15 | La fecha se refleja en la Agenda |
| 16, 18 | Solo el Administrador en esos dos casos |
| 17 | Notificaciones |

Una casilla no se puede probar en pantalla ("una falla al crear la agenda no
deja la venta a medias"), porque habría que provocar un error a propósito.
Queda a cargo de Claude.
