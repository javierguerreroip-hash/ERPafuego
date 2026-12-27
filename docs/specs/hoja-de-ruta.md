# Hoja de ruta: organizar el sistema por especificaciones

**Última actualización:** 2026-11-23

La idea: que el sistema se entienda y se cambie desde el "plano" (`docs/specs/`)
y no desde la memoria de nadie. Se avanza por etapas; cada una termina con algo
que puedes revisar.

## Etapa A · Plano al día — HECHA (2026-11-18)
Fichas 01–08, plantilla, registro de cambios, diferencias por confirmar y regla
de trabajo en `CLAUDE.md`.

## Etapa B · Decisiones pendientes del dueño — EN CURSO
Son decisiones de negocio; sin ellas el plano deja cosas "por confirmar".

| # | Tema | Dónde | Qué hay que decidir |
|---|---|---|---|
| B1 | Quién ve Estado de Resultados, Cartera y nómina | [diferencias](diferencias-por-confirmar.md#quién-ve-qué) | **RESUELTA 2026-11-23:** se deja como está |
| B2 | Dos "CMV" (Dashboard vs Juego de Inventarios) | [propuesta 002](propuestas/002-cmv-dashboard-desde-juego-inventarios.md) | **Aprobada.** Construida, pendiente de verificar |
| B3 | Ventas vs CRM no cuadran | [propuesta 001](propuestas/001-todo-negocio-nace-de-una-cotizacion.md) | **Aprobada.** Entregas 1-2 publicadas; entrega 3 construida (pendiente de verificar); la 4 cerrada el 2026-12-27 sin corregir 3 ventas antiguas (decisión del dueño) |
| B5 | Cómo modificar una cotización ya vendida con trazabilidad | [propuesta 003](propuestas/003-modificar-cotizacion-vendida.md) | **Aprobada 2026-12-14 (7 decisiones).** Etapas 1, 2 y 3 construidas (la 3 el 2026-12-27); pendientes de verificar |
| B6 | Cotización con hasta 5 opciones en un solo archivo | [propuesta 004](propuestas/004-cotizacion-con-varias-opciones.md) | **Aprobada 2026-12-06.** Etapas 1 y 2 publicadas y verificadas; etapa 3 construida (pendiente de verificar). Se construyó antes que la 003 |
| B7 | Registrar compras desde la factura electrónica (XML) | [propuesta 005](propuestas/005-compras-desde-factura-electronica.md) | **Aprobada 2026-12-10.** Etapa 1 (leer XML y armar el borrador) verificada; etapa 2 (memoria por proveedor y respaldo del archivo) verificada; etapa 3 (bandeja de facturas con carga múltiple) construida, pendiente de verificar; etapa 4 (conexión con el Apps Script) construida, pendiente de activar y verificar |
| B8 | Agregar líneas a una factura de compra ya registrada | [propuesta 006](propuestas/006-agregar-lineas-a-factura-registrada.md) | **Aprobada y construida 2026-12-11; pendiente de verificar** |
| B9 | Cartera: total por cobrar por período y sin eventos futuros | [propuesta 007](propuestas/007-cartera-total-por-cobrar.md) | **Selector Total / Mes y "Por cobrar futuro" construidos 2026-12-22; pendiente de verificar** |
| B10 | Pagos de clientes solo en Cartera (anticipo, abono, pago total) | [propuesta 008](propuestas/008-pagos-solo-en-cartera.md) | **Construida 2026-12-27** (pagos solo en Cartera, tipos y anulación); pendiente de verificar. Sin traer los anticipos antiguos a la lista |
| B11 | Pantalla de Impuestos: proyección por bimestre (consumo, IVA y SIMPLE) | [propuesta 009](propuestas/009-pantalla-impuestos.md) | **HECHA 2026-12-22** ([ficha 09](09-impuestos.md)); falta comparar con el contador |
| B4 | Error al guardar cotización | — | **RESUELTA 2026-11-23:** el dueño confirmó que ya guarda sin problema |

## Etapa C · Criterios de aceptación → pruebas automáticas — APROBADA 2026-12-14 (se hace junto con la propuesta 003)
Convertir las casillas `[ ]` de las fichas en pruebas que corren solas, para que
un cambio futuro no rompa una regla sin avisar. Por orden de riesgo (primero lo
que toca dinero):

1. **C1 · Inventario y CMV:** conteo #1/#2, plazo de 7 días, inicial del mes siguiente, CMV con conteo #2. **HECHA 2026-12-17:** la lógica por artículo se sacó a funciones puras (sin cambiar resultados) y se probaron los criterios de la ficha 04 (conteos, "sin registrar", plazo por rol, inicial del mes siguiente, CMV consolidado, parcial del Dashboard). 21 pruebas nuevas; en total 205 pasan.
2. **C2 · Costo unitario y costos de evento:** regla única de costo, consumos, utilidad. **HECHA 2026-12-17:** se probaron los criterios de la ficha 03 (consumo a $X / $P, utilidad en $ y %, impuesto fuera de la utilidad, ranking sin duplicar personas, límite de 3 MB). El ranking pasó a una función pura sin cambiar resultados.
3. **C3 · Nómina:** casos de la ficha 05 (entrada autorizada, tope semanal, almuerzo, incapacidad, deducciones). Ya hay una base sólida. **HECHA 2026-12-17:** se agregaron los casos literales de la ficha 05 (entrada 8:40 / 10:00, almuerzo, tope semanal cambiable, incapacidad y auxilio por días trabajados).
4. **C4 · Cartera y Estado de Resultados:** saldos, estados y utilidad neta. **HECHA 2026-12-17:** casos de la ficha 07 (saldo $500.000 Pendiente, Vencida, Pagada, contado sin cuenta por pagar) y de la ficha 04 (utilidad neta con el CMV consolidado).
5. **C5 · Permisos por rol:** que cada ruta rechace a los roles no autorizados (la matriz de la ficha 08). **HECHA 2026-12-17:** una prueba recorre todas las rutas reales del servidor y comprueba la matriz de la ficha 08 por rol; una ruta nueva sin la guarda correcta hace fallar la prueba.
6. **C6 · Flujo comercial:** cotizar → ganar → vender → agenda con el mismo vendedor. **PENDIENTE:** necesita una base de datos de prueba aparte (no se puede probar el flujo completo sin ella); decisión por tomar con el dueño.

Cada bloque se entrega con el resultado de las pruebas y, si una prueba descubre
que el sistema **no** cumple la ficha, se te muestra antes de corregir.

## Etapa D · Ciclo normal de cambios — DESDE YA
Cada petición nueva: ficha (o propuesta) → tu aprobación → código + prueba →
registro de cambios. Las propuestas viven en `docs/specs/propuestas/`.

## Etapa E · Limpieza de documentos viejos — AL FINAL
- Quitar del README de la raíz lo desactualizado ("Pendiente antes de producción", decisiones revertidas) y dejarlo solo con arranque/despliegue.
- Marcar `docs/spec_erp_afuego.md` como histórico en su primera línea.
- Mover el detalle de decisiones por fase del README a las fichas.

## Qué NO hace este esfuerzo
- No cambia cómo se ve ni cómo funciona el ERP por sí solo: los cambios de comportamiento se aprueban uno a uno.
- No toca tus datos.
