# 09 · Impuestos: proyección por bimestre

**Estado:** vigente · **Construido:** 2026-12-22 (propuesta 009 aprobada con un cambio: **no se resta IVA de compras**; el contador lo cruza por fuera).

## Para qué sirve
Saber cuánto hay que separar para impuestos en cada bimestre y cuándo pagarlo, con las ventas reales del ERP. **Es una proyección, no una declaración.**

## Reglas
- **Ventas:** según la fecha del evento, sobre el valor antes de impuestos. Los eventos con fecha de hoy o anterior (Colombia) son **realizados**; los posteriores, **por realizar**. Cada bimestre muestra las dos cifras: *por pagar* (solo realizados) y *proyectado* (con los por realizar).
- **IVA:** el IVA cobrado en las ventas, **sin restar** el de las compras.
- **Impuesto al consumo (IPO):** el cobrado en las ventas.
- **SIMPLE:** tarifa del tramo (según los ingresos del bimestre en UVT) aplicada a **todo** el ingreso, incluidas las ventas sin impuesto.
- **ICA:** va **dentro** del SIMPLE. Se muestra como parte de él (ingresos × tarifa por mil, sin exceder el SIMPLE) y no se suma otra vez.
- **Total = SIMPLE + IPO + IVA + otros impuestos cobrados.**
- **Ventas sin impuesto** (regla del dueño, 2026-12-22): al facturarlas, el valor vendido **ya incluye** el impuesto al consumo. En la proyección se desagrega: base = valor ÷ 1,08 y consumo = valor − base ($1.000.000 = $925.926 + $74.074). El SIMPLE se calcula sobre la base. La tarifa sale de Parámetros Fiscales (el impuesto cuyo nombre dice "consumo"). No cambia la venta ni la cartera.
- No incluye descuentos por aporte a pensión ni por pagos con tarjeta, ni el IVA de compras.
- **Parámetros editables por año:** UVT, tarifas por tramo, ICA por mil, seis fechas límite y una nota. Valores cargados:
  - **2026:** UVT $52.374 · 3,1 / 3,4 / 4,0 / 4,5 % · ICA 11,50 por mil.
  - **2027:** UVT $55.673 (propuesta DIAN) · 3,4 / 3,8 / 5,5 / 6,3 / 8,5 % (reforma aprobada, **pendiente de sanción**) · ICA 11,50 por mil.
  - Fechas para NIT terminado en 4 (Decreto 2229 de 2023). ICA: Acuerdo 093 de 2023 de Medellín, art. 60.
- **Pago:** se puede marcar un bimestre como pagado, con fecha y valor, y quitar la marca.

## Quién puede hacer qué
| Rol | Ver | Editar parámetros y marcar pagos |
|---|---|---|
| Administrador | Sí | Sí |
| Consulta | Sí | No |
| Los demás | No | No |

## Criterios de aceptación
- [x] $50.000.000 con consumo y $10.000.000 con IVA en un bimestre de 2027 dan IPO $4.000.000, IVA $1.900.000, SIMPLE $2.280.000 (ICA $690.000 incluido) y total $8.180.000. _(prueba automática)_
- [x] Un evento futuro no entra en "por pagar" y sí en "proyectado". _(prueba automática)_
- [x] Cambiar una tarifa o la UVT recalcula sin tocar el código. _(prueba automática)_
- [x] Operación, Ventas y Cocina/Nómina no entran; Consulta no puede escribir. _(prueba automática de permisos)_
- [x] Una venta de $1.000.000 sin impuesto proyecta base $925.926 e IPO $74.074. _(prueba automática)_
- [ ] Las cifras de un bimestre conocido coinciden con las del contador.

## Pruebas que lo vigilan
`apps/api/src/modules/impuestos/impuestos.calculations.test.ts` y `apps/api/src/permisos-por-rol.test.ts`.
