# Propuesta 008 · Anticipos, abonos y pagos totales solo en Cartera

**Fecha:** 2026-12-22 · **Módulos:** Cartera, Agenda, Cotizaciones · **Estado:** CONSTRUIDA EN PARTE 2026-12-23: la Agenda ya no permite anticipos y los antiguos se corrigen en Cartera. **Tipos de pago y anular pagos CONSTRUIDOS 2026-12-27** (opción A elegida por el dueño; pendientes de verificar). **Sin construir:** traer los anticipos antiguos a la lista de pagos. La Agenda ya no muestra pagado ni saldo (pedido posterior del dueño).

## Petición del dueño
> Los anticipos, abonos y pagos totales solo se registran en el módulo de Cartera.

## Problema que resuelve
Hoy el anticipo se escribe en la Agenda y los abonos en Cartera. El mismo dinero se puede registrar dos veces (caso Yanet Londoño: $800.000 como anticipo y otra vez como abono; saldo −$933.334).

## Reglas propuestas

### 1. Un solo lugar
- Todo pago de un cliente se registra en **Cartera → Cuentas por Cobrar**, con su fecha, valor, quién lo registró y su **tipo**: **Anticipo**, **Abono** o **Pago total** (este trae escrito el saldo completo).
- **Saldo = total de la venta − suma de los pagos.**

### 2. La Agenda solo consulta
- El campo "Anticipo" deja de ser editable.
- La Agenda muestra **Pagado** y **Saldo**, tomados de Cartera, y su estado (sin anticipo / saldo pendiente / pagado) se calcula con esos pagos, sobre el total **con impuestos**.

### 3. Corregir errores
- **Anular pago:** solo el Administrador, con motivo. El pago queda visible, tachado, y no suma. Nada se borra.
- Si el pago es mayor que el saldo, el ERP avisa cuánto sobra y pide confirmar.

### 4. Los anticipos ya registrados en la Agenda
- Cada uno pasa a Cartera como pago de tipo Anticipo, marcado "Traído de la Agenda".
- Si la venta **ya tiene un abono por el mismo valor**, no se copia (es el caso de Yanet), y queda en una lista para que el dueño la revise.

### 5. Efectos en otros módulos
- "Modificar cotización vendida" compara el nuevo valor contra los pagos de Cartera.
- Una venta con pagos vigentes no se puede eliminar (hoy eso ya pasa con los abonos; ahora incluye los anticipos).
- Cuentas por pagar no cambia.

## Decisiones por confirmar
Entre paréntesis, la recomendación.

1. ¿Los anticipos que ya están en la Agenda pasan a Cartera, sin copiar los repetidos? (Sí.)
2. ¿Se agrega **Anular pago** solo para el Administrador? (Sí. Sin eso, un pago mal registrado no se puede quitar.)
3. ¿Siguen registrando pagos Administrador, Operación y Ventas? (Sí.)

## Criterios de aceptación
- [ ] La Agenda no permite escribir un anticipo y muestra lo pagado según Cartera.
- [ ] Un pago de tipo Anticipo, Abono o Pago total baja el saldo una sola vez.
- [ ] "Pago total" deja el saldo en 0 y el estado en Pagada.
- [ ] Un pago anulado no suma y se sigue viendo con su motivo.
- [ ] Yanet Londoño queda con dos pagos: $800.000 y $1.000.000.
