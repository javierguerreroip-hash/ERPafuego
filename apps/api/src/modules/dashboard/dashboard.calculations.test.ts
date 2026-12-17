import { describe, expect, it } from 'vitest';
import { resolverFuenteCmv } from './dashboard.calculations.js';

// Propuesta 002 / ficha 04: el CMV del Dashboard sale del Juego de
// Inventarios solo cuando el período ya tiene conteo #2; antes es un parcial.
describe('resolverFuenteCmv', () => {
  it('sin ningún conteo #2 en el período, el CMV es un parcial de consumos de eventos', () => {
    const r = resolverFuenteCmv([
      { inventarioFinalFisicoRegistrado: false, inventarioInicialValue: 50_000, comprasValue: 10_000 },
    ]);
    expect(r.hayConteoDos).toBe(false);
    expect(r.fuente).toBe('CONSUMOS_EVENTOS');
    expect(r.articulosSinConteo).toBe(0);
  });

  it('con conteo #2 cargado, el CMV sale del Juego de Inventarios', () => {
    const r = resolverFuenteCmv([
      { inventarioFinalFisicoRegistrado: true, inventarioInicialValue: 50_000, comprasValue: 10_000 },
    ]);
    expect(r.fuente).toBe('JUEGO_INVENTARIOS');
    expect(r.articulosSinConteo).toBe(0);
  });

  it('avisa cuántos artículos con movimiento quedaron sin conteo #2', () => {
    const r = resolverFuenteCmv([
      { inventarioFinalFisicoRegistrado: true, inventarioInicialValue: 50_000, comprasValue: 0 },
      { inventarioFinalFisicoRegistrado: false, inventarioInicialValue: 20_000, comprasValue: 0 },
      { inventarioFinalFisicoRegistrado: false, inventarioInicialValue: 0, comprasValue: 5_000 },
      // Sin inicial ni compras: no cuenta como pendiente.
      { inventarioFinalFisicoRegistrado: false, inventarioInicialValue: 0, comprasValue: 0 },
    ]);
    expect(r.fuente).toBe('JUEGO_INVENTARIOS');
    expect(r.articulosSinConteo).toBe(2);
  });

  it('un período sin artículos usa el parcial', () => {
    expect(resolverFuenteCmv([]).fuente).toBe('CONSUMOS_EVENTOS');
  });
});
