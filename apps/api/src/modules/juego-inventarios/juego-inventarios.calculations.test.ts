import { describe, expect, it } from 'vitest';
import { calcularCMV, calcularFilaCMV, consolidarCMV } from './juego-inventarios.calculations.js';
import { calcularUtilidadNeta } from '../estado-resultados/estado-resultados.calculations.js';

describe('calcularCMV', () => {
  it('inicial + compras − inventario final físico/real', () => {
    expect(calcularCMV(1000000, 500000, 300000)).toBe(1200000);
  });

  it('a mayor inventario final físico, menor CMV (queda más mercancía sin vender/usar)', () => {
    expect(calcularCMV(1000000, 500000, 700000)).toBe(800000);
  });

  it('sin inventario inicial ni compras, el CMV es negativo del final (caso extremo)', () => {
    expect(calcularCMV(0, 0, 100000)).toBe(-100000);
  });
});

// ── Criterios de aceptación de la ficha 04 · Juego de Inventarios (etapa C) ─
describe('ficha 04 · CMV por artículo', () => {
  it('con conteo #2: CMV = inicial + compras − conteo #2', () => {
    const fila = calcularFilaCMV({
      inicialValue: 100_000,
      comprasValue: 60_000,
      conteo2: { quantity: 11, value: 120_000 },
    });
    expect(fila.inventarioFinalFisicoRegistrado).toBe(true);
    expect(fila.cmvValue).toBe(40_000);
  });

  it('sin conteo #2 el físico cuenta como 0 y el artículo se marca sin registrar', () => {
    const fila = calcularFilaCMV({ inicialValue: 100_000, comprasValue: 60_000, conteo2: null });
    expect(fila.inventarioFinalFisicoRegistrado).toBe(false);
    expect(fila.inventarioFinalFisicoValue).toBe(0);
    expect(fila.cmvValue).toBe(160_000);
  });
});

describe('ficha 04 · consolidado del CMV y su uso en el Estado de Resultados', () => {
  const filas = [
    { inicialValue: 100_000, comprasValue: 60_000, conteo2: { quantity: 11, value: 120_000 } },
    { inicialValue: 20_000, comprasValue: 0, conteo2: { quantity: 1, value: 10_000 } },
    { inicialValue: 0, comprasValue: 15_000, conteo2: null },
  ].map((f) => ({
    inventarioInicialValue: f.inicialValue,
    comprasValue: f.comprasValue,
    ...calcularFilaCMV(f),
  }));

  it('el CMV consolidado es la suma de los CMV de cada artículo', () => {
    const consolidado = consolidarCMV(filas);
    expect(consolidado.inventarioInicial).toBe(120_000);
    expect(consolidado.compras).toBe(75_000);
    expect(consolidado.inventarioFinalFisico).toBe(130_000);
    expect(consolidado.cmv).toBe(65_000);
    expect(consolidado.cmv).toBe(filas.reduce((suma, f) => suma + f.cmvValue, 0));
  });

  it('la utilidad neta del Estado de Resultados usa ese mismo CMV', () => {
    const { cmv } = consolidarCMV(filas);
    const utilidad = calcularUtilidadNeta(1_000_000, cmv, 200_000, 150_000);
    // 1.000.000 − 65.000 − 200.000 − 150.000
    expect(utilidad.valor).toBe(585_000);
    expect(utilidad.porcentaje).toBe(58.5);
  });
});
