# Propuesta 007 · Cartera: "Total por cobrar" por período y sin eventos futuros

**Fecha:** 2026-12-22 · **Módulos:** Cartera (CxC) · **Estado:** APROBADA EN PARTE el 2026-12-22 y construida: selector **Total / Mes** (no Día, Semana ni Personalizado), "Total por cobrar" solo con eventos ejecutados y una tarjeta nueva **"Por cobrar futuro"**. Los avisos de abono de más, "Saldo a favor", la marca "Por ejecutar" y el anticipo en el historial no se han aprobado.

## Petición del dueño
> En la tarjeta que dice "total por cobrar" aplícale los filtros por mes y que se puedan personalizar, para ver qué se debe cobrar por mes; y que no sume eventos que no se hayan ejecutado, es decir, eventos futuros.

## Cómo está hoy
- Las tarjetas suman **toda** la historia, sin importar el filtro.
- Incluyen eventos que todavía no se han hecho.
- La tabla sí sigue el filtro de período (por fecha del evento), así que tarjetas y tabla no coinciden.

## Reglas propuestas

### 1. La tarjeta sigue el filtro de período
- **"Total por cobrar"** y **"Por cobrar vencido"** se calculan con las ventas cuya **fecha del evento** cae en el período elegido: Día, Semana, Quincena, Mes o **Personalizado** (desde / hasta).
- Si además se elige un **cliente**, las dos tarjetas muestran solo lo de ese cliente. El filtro de estado y el buscador no cambian las tarjetas.

### 2. Solo eventos ya ejecutados
- Una venta suma solo si su **fecha del evento es hoy o anterior** (hora de Colombia).
- Los eventos futuros **no suman**. Siguen visibles en la tabla con la marca **"Por ejecutar"**, para poder registrarles abonos.
- Un período totalmente futuro muestra $0 en la tarjeta.

### 3. Ver toda la deuda acumulada
- Se agrega la opción de período **"Todo hasta hoy"**, para ver lo que se debe cobrar de todos los meses y no perder deudas viejas al filtrar un mes.

### 4. Saldos a favor y abonos de más
- Un saldo **negativo** (el cliente pagó de más) **no se resta** del total por cobrar. Se muestra aparte como **"Saldo a favor de clientes"**, solo cuando exista.
- Al registrar o editar un abono **mayor que el saldo**, el ERP avisa cuánto sobra y pide confirmar.
- En el historial de abonos aparece primero el **anticipo** registrado en la Agenda ("Anticipo (Agenda)"), para no volver a registrarlo como abono.

### 5. Lo que no cambia
- Las tarjetas de **por pagar**, el cálculo del saldo de cada fila, los permisos y los abonos ya registrados.

## Decisiones por confirmar
Entre paréntesis, la recomendación.

1. ¿El evento de **hoy** cuenta como ejecutado? (Sí.)
2. ¿Los eventos futuros **siguen en la tabla** con la marca "Por ejecutar"? (Sí.)
3. ¿Se agrega **"Todo hasta hoy"**? (Sí.)
4. ¿Los saldos a favor se muestran **aparte** y no restan? (Sí.)
5. ¿**Aviso** al abonar de más y **anticipo visible** en el historial? (Sí a los dos.)
6. ¿Las tarjetas de **por pagar** se quedan como están? (Sí. Se pueden revisar después.)

## Criterios de aceptación
- [ ] Con el filtro en noviembre, "Total por cobrar" es la suma de los saldos positivos de los eventos ejecutados de noviembre.
- [ ] Un evento con fecha futura no suma en ninguna de las dos tarjetas y aparece como "Por ejecutar".
- [ ] "Personalizado" del 1 al 15 suma solo los eventos de esas fechas.
- [ ] "Todo hasta hoy" incluye deudas de meses anteriores.
- [ ] Una venta con saldo negativo no reduce el total y aparece en "Saldo a favor de clientes".
- [ ] Abonar más que el saldo muestra un aviso antes de guardar.
