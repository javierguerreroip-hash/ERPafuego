# Propuesta 009 · Pantalla de Impuestos (proyección por bimestre)

**Fecha:** 2026-12-22 · **Módulos:** nuevo (Impuestos); lee Ventas, Compras y Parámetros Fiscales · **Estado:** APROBADA 2026-12-22 **sin restar el IVA de las compras** y construida: ver [ficha 09](../09-impuestos.md), que manda sobre este texto.

## Petición del dueño
> Que la proyección cruce el IVA de mis compras (las facturas que llegan a la bandeja) con el IVA de mis ventas, para proyectar un impuesto a pagar más real.

## La condición legal
No todo el IVA de las compras se puede restar.
- Solo se descuenta el IVA de compras que son costo o gasto ([art. 488](https://estatuto.co/488)) y que se destinan a operaciones con IVA.
- Si una compra sirve a las dos clases de venta y no se puede separar, se descuenta **en la proporción de las ventas con IVA** del período ([art. 490](https://estatuto.co/490)).
- Lo que se usa en catering o restaurante (impuesto al consumo) no se descuenta: ese IVA es costo.

### Ejemplo (cifras supuestas, tarifas de la reforma pendiente de sanción)
Bimestre con $50.000.000 de ventas con consumo y $10.000.000 con IVA; las compras traen $1.500.000 de IVA, sin separar por tipo de venta.

| | Restando todo el IVA (incorrecto) | En proporción (art. 490) |
|---|---|---|
| IVA cobrado | $1.900.000 | $1.900.000 |
| IVA de compras que se resta | $1.500.000 | $250.000 |
| **IVA a pagar** | $400.000 | **$1.650.000** |
| Impuesto al consumo (8 %) | $4.000.000 | $4.000.000 |
| SIMPLE (3,8 % de $60.000.000) | $2.280.000 | $2.280.000 |
| **Total** | $6.680.000 | **$7.930.000** |

## Reglas propuestas

### 1. Ventas
- Por bimestre, según la **fecha del evento**. Los eventos ya realizados van en el valor del bimestre; los futuros se muestran aparte como proyectados.
- Se separan en: con consumo, con IVA 19 %, con IVA 5 % y **sin impuesto** (con alerta, para revisar).

### 2. IVA de las compras
- Se lee del XML guardado con cada factura, separando **IVA** de consumo, bolsa y otros impuestos.
- Por cada factura se puede marcar: **Común** (por defecto, en proporción), **Solo ventas con IVA** (se descuenta todo) o **No descontable**.
- Se avisa de las facturas **sin XML** (su IVA no se cuenta) y de las que **no están a nombre del NIT** de la empresa.
- El costo en inventario no cambia: sigue con el impuesto incluido.

### 3. Lo que muestra cada bimestre
Impuesto al consumo, IVA cobrado, IVA que se resta, anticipo SIMPLE, total, fecha límite y si ya se pagó. Con detalle de eventos y facturas, y exportación a Excel.

### 4. Parámetros
Tarifas del SIMPLE, UVT y fechas límite son **editables**; no van fijas en el código.

### 5. Fuera de este alcance
Declaraciones oficiales, descuentos por aporte a pensión y por pagos con tarjeta, e IVA de compras digitadas a mano.

## Decisiones por confirmar
Entre paréntesis, la recomendación.

1. ¿Las compras comunes se descuentan en proporción a las ventas con IVA? (Sí; que la contadora lo confirme.)
2. ¿Se puede marcar cada factura como Común, Solo IVA o No descontable? (Sí.)
3. ¿Quién ve la pantalla? (Administrador y Consulta.)
4. ¿Se puede marcar un bimestre como pagado, con fecha y valor? (Sí.)

## Criterios de aceptación
- [ ] El ejemplo de arriba da $1.650.000 de IVA a pagar y $7.930.000 en total.
- [ ] Una factura marcada "No descontable" no resta nada.
- [ ] El impuesto al consumo o a la bolsa de una compra no se suma al IVA descontable.
- [ ] Un evento futuro no entra en el valor por pagar; aparece como proyectado.
- [ ] Cambiar una tarifa o la UVT recalcula sin tocar el código.
