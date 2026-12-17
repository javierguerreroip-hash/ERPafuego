import { describe, expect, it } from 'vitest';
import {
  calcularDesviacionInventario,
  calcularFilaInventario,
  calcularInventarioFinal,
  consolidarInventario,
  fechaInicialDelMesSiguiente,
  fechaInicialQueGeneraElConteo,
  plazoCierreMes,
  puedeCargarCierre,
} from './inventario.calculations.js';

describe('calcularInventarioFinal', () => {
  it('inicial + compras - consumo', () => {
    expect(calcularInventarioFinal(100, 50, 30)).toBe(120);
  });

  it('funciona en $ igual que en cantidad física (misma fórmula)', () => {
    expect(calcularInventarioFinal(500000, 200000, 150000)).toBe(550000);
  });

  it('sin inventario inicial registrado (0) y sin compras, solo resta el consumo', () => {
    expect(calcularInventarioFinal(0, 0, 40)).toBe(-40);
  });

  it('sin ningún movimiento, el final es igual al inicial', () => {
    expect(calcularInventarioFinal(75, 0, 0)).toBe(75);
  });

  it('redondea a 2 decimales', () => {
    expect(calcularInventarioFinal(10.005, 10.005, 0)).toBe(20.01);
  });
});

describe('calcularDesviacionInventario', () => {
  it('físico mayor al teórico → desviación positiva (sobra frente a lo esperado)', () => {
    expect(calcularDesviacionInventario(120, 100)).toBe(20);
  });

  it('físico menor al teórico → desviación negativa (merma/pérdida)', () => {
    expect(calcularDesviacionInventario(80, 100)).toBe(-20);
  });

  it('sin desviación cuando físico y teórico coinciden', () => {
    expect(calcularDesviacionInventario(100, 100)).toBe(0);
  });

  it('redondea a 2 decimales', () => {
    expect(calcularDesviacionInventario(10.005, 0)).toBe(10.01);
  });
});

describe('fechaInicialDelMesSiguiente', () => {
  it('devuelve el 1 del mes siguiente cuando la fecha es fin de mes', () => {
    const r = fechaInicialDelMesSiguiente(new Date('2026-09-30T00:00:00.000Z'));
    expect(r?.toISOString()).toBe('2026-10-01T00:00:00.000Z');
  });

  it('cruza el año en diciembre', () => {
    const r = fechaInicialDelMesSiguiente(new Date('2026-12-31T00:00:00.000Z'));
    expect(r?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('respeta febrero (año bisiesto y no bisiesto)', () => {
    expect(fechaInicialDelMesSiguiente(new Date('2028-02-29T00:00:00.000Z'))?.toISOString()).toBe(
      '2028-03-01T00:00:00.000Z',
    );
    expect(fechaInicialDelMesSiguiente(new Date('2027-02-28T00:00:00.000Z'))?.toISOString()).toBe(
      '2027-03-01T00:00:00.000Z',
    );
    expect(fechaInicialDelMesSiguiente(new Date('2028-02-28T00:00:00.000Z'))).toBeNull();
  });

  it('devuelve null si la fecha no es el último día del mes', () => {
    expect(fechaInicialDelMesSiguiente(new Date('2026-09-29T00:00:00.000Z'))).toBeNull();
    expect(fechaInicialDelMesSiguiente(new Date('2026-09-01T00:00:00.000Z'))).toBeNull();
  });
});

describe('plazoCierreMes', () => {
  const finSeptiembre = new Date('2026-09-30T00:00:00.000Z');

  it('permite hasta 7 días después del fin de mes, inclusive', () => {
    const plazo = plazoCierreMes(finSeptiembre, new Date('2026-10-07T03:00:00.000Z'), 7);
    expect(plazo?.hasta.toISOString()).toBe('2026-10-07T00:00:00.000Z');
    expect(plazo?.vencido).toBe(false);
  });

  it('vence el día 8', () => {
    const plazo = plazoCierreMes(finSeptiembre, new Date('2026-10-08T00:00:00.000Z'), 7);
    expect(plazo?.vencido).toBe(true);
  });

  it('no está vencido durante el mismo mes', () => {
    expect(plazoCierreMes(finSeptiembre, new Date('2026-09-25T12:00:00.000Z'), 7)?.vencido).toBe(false);
  });

  it('cruza de mes correctamente (cierre de diciembre)', () => {
    const plazo = plazoCierreMes(new Date('2026-12-31T00:00:00.000Z'), new Date('2027-01-05T00:00:00.000Z'), 7);
    expect(plazo?.hasta.toISOString()).toBe('2027-01-07T00:00:00.000Z');
    expect(plazo?.vencido).toBe(false);
  });

  it('devuelve null si la fecha no es fin de mes', () => {
    expect(plazoCierreMes(new Date('2026-09-15T00:00:00.000Z'), new Date('2026-10-20T00:00:00.000Z'), 7)).toBeNull();
  });
});

// ── Criterios de aceptación de la ficha 04 · Inventario (etapa C) ────────
const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('ficha 04 · conteos de cierre y encadenamiento de períodos', () => {
  it('el conteo #1 de fin de mes NO crea inventario inicial del mes siguiente', () => {
    expect(fechaInicialQueGeneraElConteo(1, dia('2026-09-30'))).toBeNull();
  });

  it('el conteo #2 de fin de mes crea el inicial del día 1 del mes siguiente', () => {
    expect(fechaInicialQueGeneraElConteo(2, dia('2026-09-30'))?.toISOString()).toBe(
      '2026-10-01T00:00:00.000Z',
    );
  });

  it('un conteo #2 de mitad de mes (20 de septiembre) no genera inventario inicial', () => {
    expect(fechaInicialQueGeneraElConteo(2, dia('2026-09-20'))).toBeNull();
  });

  it('el conteo #2 de diciembre abre enero del año siguiente', () => {
    expect(fechaInicialQueGeneraElConteo(2, dia('2026-12-31'))?.toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });
});

describe('ficha 04 · plazo de cierre por rol', () => {
  const cierreSeptiembre = dia('2026-09-30');

  it('Operación no puede cargar el cierre de septiembre el 10 de octubre; el Administrador sí', () => {
    const plazo = plazoCierreMes(cierreSeptiembre, dia('2026-10-10'), 7);
    expect(plazo?.vencido).toBe(true);
    expect(puedeCargarCierre(plazo, 'OPERACION')).toBe(false);
    expect(puedeCargarCierre(plazo, 'VENTAS')).toBe(false);
    expect(puedeCargarCierre(plazo, 'ADMINISTRADOR')).toBe(true);
  });

  it('dentro del plazo (hasta el 7 de octubre) cualquier rol autorizado puede cargarlo', () => {
    const plazo = plazoCierreMes(cierreSeptiembre, dia('2026-10-07'), 7);
    expect(plazo?.vencido).toBe(false);
    expect(puedeCargarCierre(plazo, 'OPERACION')).toBe(true);
  });

  it('una fecha que no es fin de mes no tiene plazo y siempre se puede cargar', () => {
    const plazo = plazoCierreMes(dia('2026-09-20'), dia('2026-10-30'), 7);
    expect(plazo).toBeNull();
    expect(puedeCargarCierre(plazo, 'OPERACION')).toBe(true);
  });
});

describe('ficha 04 · fila de inventario por artículo', () => {
  const base = {
    inicial: { quantity: 10, value: 100_000 },
    compra: { quantity: 5, value: 60_000 },
    consumo: { quantity: 3, value: 33_000 },
  };

  it('con #1 pero sin #2: el físico queda "sin registrar" y no cuenta como final', () => {
    const fila = calcularFilaInventario({
      ...base,
      conteo1: { quantity: 11, value: 125_000 },
      conteo2: null,
    });
    expect(fila.inventarioFinalFisicoRegistrado).toBe(false);
    expect(fila.inventarioFinalFisicoQuantity).toBe(0);
    expect(fila.inventarioFinalFisicoValue).toBe(0);
    // El #1 sí se muestra, comparado contra el teórico (12 und / $127.000).
    expect(fila.conteo1Quantity).toBe(11);
    expect(fila.conteo1DesviacionQuantity).toBe(-1);
    expect(fila.conteo1DesviacionValue).toBe(-2_000);
  });

  it('con #1 y #2: solo el #2 es el inventario final físico', () => {
    const fila = calcularFilaInventario({
      ...base,
      conteo1: { quantity: 11, value: 125_000 },
      conteo2: { quantity: 12, value: 127_000 },
    });
    expect(fila.inventarioFinalFisicoRegistrado).toBe(true);
    expect(fila.inventarioFinalFisicoQuantity).toBe(12);
    expect(fila.inventarioFinalFisicoValue).toBe(127_000);
    expect(fila.desviacionQuantity).toBe(0);
    expect(fila.desviacionValue).toBe(0);
  });

  it('el final teórico es inicial + compras − consumo, en cantidad y en $', () => {
    const fila = calcularFilaInventario({ ...base, conteo1: null, conteo2: null });
    expect(fila.inventarioFinalTeoricoQuantity).toBe(12);
    expect(fila.inventarioFinalTeoricoValue).toBe(127_000);
  });

  it('un artículo sin inventario inicial se marca como no registrado y parte de 0', () => {
    const fila = calcularFilaInventario({
      inicial: null,
      compra: { quantity: 4, value: 40_000 },
      consumo: { quantity: 1, value: 10_000 },
      conteo1: null,
      conteo2: null,
    });
    expect(fila.inventarioInicialRegistrado).toBe(false);
    expect(fila.inventarioFinalTeoricoQuantity).toBe(3);
    expect(fila.inventarioFinalTeoricoValue).toBe(30_000);
  });

  it('merma: físico menor al teórico da desviación negativa en cantidad y en $', () => {
    const fila = calcularFilaInventario({
      ...base,
      conteo1: null,
      conteo2: { quantity: 10, value: 105_000 },
    });
    expect(fila.desviacionQuantity).toBe(-2);
    expect(fila.desviacionValue).toBe(-22_000);
  });
});

describe('ficha 04 · consolidado del inventario', () => {
  it('suma en $ todas las filas y la desviación consolidada es la suma de las desviaciones', () => {
    const a = calcularFilaInventario({
      inicial: { quantity: 10, value: 100_000 },
      compra: { quantity: 5, value: 60_000 },
      consumo: { quantity: 3, value: 33_000 },
      conteo1: null,
      conteo2: { quantity: 11, value: 120_000 },
    });
    const b = calcularFilaInventario({
      inicial: { quantity: 2, value: 20_000 },
      compra: { quantity: 0, value: 0 },
      consumo: { quantity: 1, value: 10_000 },
      conteo1: null,
      conteo2: { quantity: 1, value: 10_000 },
    });
    const consolidado = consolidarInventario([a, b]);
    expect(consolidado.inventarioInicialValue).toBe(120_000);
    expect(consolidado.comprasValue).toBe(60_000);
    expect(consolidado.consumoValue).toBe(43_000);
    expect(consolidado.inventarioFinalTeoricoValue).toBe(137_000);
    expect(consolidado.inventarioFinalFisicoValue).toBe(130_000);
    expect(consolidado.desviacionValue).toBe(-7_000);
    // El consolidado sigue la misma fórmula que cada fila.
    expect(consolidado.inventarioFinalTeoricoValue).toBe(
      calcularInventarioFinal(consolidado.inventarioInicialValue, consolidado.comprasValue, consolidado.consumoValue),
    );
  });
});
