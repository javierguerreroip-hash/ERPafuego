# 07 · Cartera: cuentas por cobrar y por pagar

**Estado:** vigente · **Verificado contra el código:** 2026-11-18

## Para qué sirve
Saber **quién nos debe** (CxC) y **a quién le debemos** (CxP), con cuánto,
desde cuándo y qué está vencido.

## Reglas
- **CxC (por cobrar): una fila por cada venta.** Valor facturado = valor **después** de impuestos de la venta. **Los anticipos y abonos se registran solo aquí** (pedido del dueño, 2026-12-23); la columna **Pagado** suma ambos. Los anticipos escritos antes en la Agenda se conservan y siguen sumando; solo el Administrador puede corregirlos desde Cartera (en 0 para quitar uno repetido). **Vencimiento = fecha del evento.** No existe un paso de "facturación" separado.
  **Saldo = valor facturado − anticipo − abonos.**
- **CxP (por pagar): una fila por cada factura** (proveedor + número de factura, agrupando las líneas de compra). Se genera **solo para compras a crédito**. **Saldo = valor de la factura − abonos.**
- **Estado siempre calculado, nunca editable:**
  - **Pagada:** el saldo llegó a 0 (o menos, por sobrepago).
  - **Vencida:** queda saldo y ya pasó la fecha de vencimiento.
  - **Pendiente:** cualquier otro caso.
- **Abonos:** se guardan en un registro propio (fecha, valor y quién lo registró). **Nunca se sobrescribe un "saldo"**: se recalcula sumando abonos.
- **Editar un abono (2026-09-29):** valor o fecha. Funciona igual para CxC y CxP. **Solo el Administrador.** No existe borrar abonos (no se ha pedido).
- Tableros independientes con totales (total y vencido), filtros por cliente/proveedor, estado y rango de fechas, y buscador.
- **Tarjetas por cobrar (2026-12-22):** tienen un selector **Total / Mes** (por fecha del evento). Hay tres:
  - **Total por cobrar:** saldos de eventos **ya realizados** (fecha de hoy o anterior, hora de Colombia), pendientes y vencidos.
  - **Por cobrar vencido:** de los anteriores, los que ya pasaron su fecha.
  - **Por cobrar futuro:** saldos de eventos con fecha posterior a hoy.
  - Un saldo negativo (pago de más) no resta en ninguna. Las tarjetas de por pagar no usan el selector.
- Exportación a Excel y PDF.
- Una venta con **abonos** no se puede eliminar; una factura con abonos no permite eliminar su compra.

## Quién puede hacer qué
| Rol | Ver | Registrar abono | Editar abono |
|---|---|---|---|
| Administrador | Sí | Sí | **Sí (único)** |
| Operación, Ventas | Sí | Sí | No |
| Consulta | Sí | No | No |

(Esto es lo que hace el código hoy. La documentación vieja decía "solo Administrador"; ver [diferencias por confirmar](diferencias-por-confirmar.md#quién-ve-qué).)

## Cambios propuestos (pendientes de aprobación)
- **APROBADA y construida el 2026-12-22.** **% del saldo pendiente ( para que contabilidad revise retenciones):** en Cuentas por Cobrar, cada saldo mayor que 0 muestra debajo su porcentaje **sobre el valor antes de impuestos** (la base de la retención en la fuente y del ICA) y **sobre el total facturado**, con dos decimales. También sale en Excel y PDF. No cambia ningún saldo ni decide si es retención.
- [Propuesta 007](propuestas/007-cartera-total-por-cobrar.md): "Total por cobrar" sigue el filtro de período y no suma eventos futuros; saldos a favor aparte y aviso al abonar de más.
- [Propuesta 008](propuestas/008-pagos-solo-en-cartera.md): anticipos, abonos y pagos totales se registran solo en Cartera; la Agenda solo consulta.

## Criterios de aceptación
- [ ] "Total por cobrar" no incluye eventos futuros, que aparecen en "Por cobrar futuro".
- [ ] Al elegir "Mes" las tres tarjetas por cobrar muestran solo los eventos de ese mes.
- [x] Una venta de $1.000.000 con anticipo de $300.000 y un abono de $200.000 tiene saldo $500.000 y estado Pendiente. _(prueba automática, 2026-12-17)_
- [x] Con la fecha del evento ya pasada y saldo > 0, el estado es Vencida. _(prueba automática, 2026-12-17)_
- [x] Una compra de contado no genera cuenta por pagar. _(prueba automática, 2026-12-17)_
- [x] Un abono que deja el saldo en 0 pone la fila en Pagada. _(prueba automática, 2026-12-17)_
- [ ] Un usuario Operación no ve el botón "Editar" en un abono.

## Pruebas que lo vigilan
`apps/api/src/modules/cartera/cartera.calculations.test.ts` (`calcularSaldoPendiente`, `calcularEstadoCartera`).
