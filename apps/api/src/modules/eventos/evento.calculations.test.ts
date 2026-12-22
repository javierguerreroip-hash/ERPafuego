import { calcularRankingVendedores } from '@erp-afuego/shared';
import {
 describe, expect, it } from 'vitest';
import { EVENTO_ARCHIVO_MAX_SIZE_BYTES } from '@erp-afuego/shared';
import {
  conservaIncluido,
  valoresConImpuestoIncluido,
  armarRankingOpciones,
  calcularCostoPorcentaje,
  calcularCostoTotal,
  calcularCostoUnitarioPromedio,
  calcularSubtotalConsumo,
  calcularUtilidadOperacional,
  calcularValorDespuesImpuestos,
  elegirCostoUnitario,
} from './evento.calculations.js';

describe('calcularCostoTotal', () => {
  it('suma los subtotales de todos los consumos', () => {
    expect(
      calcularCostoTotal([{ subtotal: 100000 }, { subtotal: 50000 }, { subtotal: 25000 }]),
    ).toBe(175000);
  });

  it('devuelve 0 cuando el evento no tiene consumos cargados', () => {
    expect(calcularCostoTotal([])).toBe(0);
  });

  it('redondea a 2 decimales', () => {
    expect(calcularCostoTotal([{ subtotal: 10.005 }, { subtotal: 10.005 }])).toBe(20.01);
  });
});

describe('calcularCostoPorcentaje', () => {
  it('calcula el costo como % de la venta', () => {
    expect(calcularCostoPorcentaje(40000, 100000)).toBe(40);
  });

  it('devuelve 0 si la venta es 0 (evita división por cero)', () => {
    expect(calcularCostoPorcentaje(1000, 0)).toBe(0);
  });
});

describe('calcularUtilidadOperacional', () => {
  it('calcula utilidad = venta antes de impuestos - costos, en $ y %', () => {
    const result = calcularUtilidadOperacional(100000, 40000);
    expect(result.valor).toBe(60000);
    expect(result.porcentaje).toBe(60);
  });

  it('puede dar utilidad negativa (pérdida) si los costos superan la venta', () => {
    const result = calcularUtilidadOperacional(50000, 80000);
    expect(result.valor).toBe(-30000);
    expect(result.porcentaje).toBe(-60);
  });

  it('devuelve 0% si la venta antes de impuestos es 0', () => {
    const result = calcularUtilidadOperacional(0, 0);
    expect(result.valor).toBe(0);
    expect(result.porcentaje).toBe(0);
  });
});

describe('calcularValorDespuesImpuestos', () => {
  it('aplica IVA del 19%', () => {
    expect(calcularValorDespuesImpuestos(100000, 0.19)).toBe(119000);
  });

  it('aplica IVA del 5%', () => {
    expect(calcularValorDespuesImpuestos(100000, 0.05)).toBe(105000);
  });

  it('aplica Impuesto al Consumo del 8%', () => {
    expect(calcularValorDespuesImpuestos(100000, 0.08)).toBe(108000);
  });

  it('sin tasa de impuesto (0), el valor no cambia', () => {
    expect(calcularValorDespuesImpuestos(100000, 0)).toBe(100000);
  });
});

describe('calcularSubtotalConsumo', () => {
  it('multiplica cantidad × costo unitario', () => {
    expect(calcularSubtotalConsumo(3, 15000)).toBe(45000);
  });

  it('funciona con cantidades fraccionarias (kg, litros, etc.)', () => {
    expect(calcularSubtotalConsumo(2.5, 8000)).toBe(20000);
  });

  it('devuelve 0 si el artículo aún no tiene precio de compra registrado', () => {
    expect(calcularSubtotalConsumo(10, 0)).toBe(0);
  });
});

describe('calcularCostoUnitarioPromedio', () => {
  it('promedia el último precio de compra con el costo del inventario inicial', () => {
    expect(calcularCostoUnitarioPromedio(10000, 12000)).toBe(11000);
  });

  it('usa solo el último precio de compra si el artículo no tiene inventario inicial registrado', () => {
    expect(calcularCostoUnitarioPromedio(10000, null)).toBe(10000);
  });

  it('redondea a 2 decimales', () => {
    expect(calcularCostoUnitarioPromedio(10000, 10001)).toBe(10000.5);
  });

  it('funciona cuando ambos precios son iguales (el promedio no cambia el costo)', () => {
    expect(calcularCostoUnitarioPromedio(8000, 8000)).toBe(8000);
  });

  it('usa el costo del inventario inicial tal cual si el artículo nunca tuvo compras (no promedia con $0)', () => {
    expect(calcularCostoUnitarioPromedio(0, 396000)).toBe(396000);
  });
});

describe('elegirCostoUnitario', () => {
  it('ignora un inventario reciente con costo $0 y usa el último que sí tiene costo', () => {
    expect(
      elegirCostoUnitario({ lastPurchasePrice: 0, costosInventario: [0, 0, 48990], costosConsumo: [] }),
    ).toBe(48990);
  });

  it('promedia la compra con el inventario más reciente que tenga costo', () => {
    expect(
      elegirCostoUnitario({ lastPurchasePrice: 10000, costosInventario: [0, 12000], costosConsumo: [] }),
    ).toBe(11000);
  });

  it('sin compras ni inventario con costo, usa el último costo con que se cargó un consumo', () => {
    expect(
      elegirCostoUnitario({ lastPurchasePrice: 0, costosInventario: [0], costosConsumo: [48990, 40000] }),
    ).toBe(48990);
  });

  it('devuelve 0 solo cuando no hay ningún dato de costo', () => {
    expect(
      elegirCostoUnitario({ lastPurchasePrice: 0, costosInventario: [], costosConsumo: [] }),
    ).toBe(0);
  });

  it('con compra y sin inventario usa solo el precio de compra', () => {
    expect(
      elegirCostoUnitario({ lastPurchasePrice: 9000, costosInventario: [0], costosConsumo: [5000] }),
    ).toBe(9000);
  });
});

// ── Criterios de aceptación de la ficha 03 · Ventas y costos (etapa C) ────
describe('ficha 03 · consumo de un artículo según compras e inventario inicial', () => {
  it('sin compras y con inventario inicial a $X se consume a $X (no a $X/2 ni $0)', () => {
    expect(elegirCostoUnitario({ lastPurchasePrice: 0, costosInventario: [8_000], costosConsumo: [] })).toBe(8_000);
  });

  it('con inventario inicial a $0 y una compra a $P se consume a $P', () => {
    expect(elegirCostoUnitario({ lastPurchasePrice: 9_500, costosInventario: [0], costosConsumo: [] })).toBe(9_500);
  });

  it('con compra e inventario inicial con costo, se promedian', () => {
    expect(elegirCostoUnitario({ lastPurchasePrice: 10_000, costosInventario: [8_000], costosConsumo: [] })).toBe(9_000);
  });

  it('el subtotal del consumo es cantidad × ese costo unitario', () => {
    const costo = elegirCostoUnitario({ lastPurchasePrice: 0, costosInventario: [8_000], costosConsumo: [] });
    expect(calcularSubtotalConsumo(2.5, costo)).toBe(20_000);
  });
});

describe('ficha 03 · utilidad operacional de un evento', () => {
  it('utilidad = venta antes de impuestos − costos, en $ y en %', () => {
    const costos = calcularCostoTotal([{ subtotal: 400_000 }, { subtotal: 250_000 }]);
    expect(costos).toBe(650_000);
    const utilidad = calcularUtilidadOperacional(1_000_000, costos);
    expect(utilidad.valor).toBe(350_000);
    expect(utilidad.porcentaje).toBe(35);
  });

  it('el impuesto no entra en la utilidad: se calcula sobre el valor antes de impuestos', () => {
    // Venta $1.000.000 + IVA 19 % = $1.190.000; la utilidad sigue siendo sobre $1.000.000.
    expect(calcularValorDespuesImpuestos(1_000_000, 0.19)).toBe(1_190_000);
    expect(calcularUtilidadOperacional(1_000_000, 650_000).valor).toBe(350_000);
  });
});

describe('ficha 03 · ranking de opciones de menú', () => {
  const paella = { name: 'Paella Valenciana' };
  const parrilla = { name: 'Parrilla 5 Momentos' };

  it('un evento con dos opciones suma 1 a cada una y no duplica el total de personas', () => {
    const r = armarRankingOpciones([
      {
        numeroPersonas: 30,
        opcionMenuId: 'p',
        opcionMenu: paella,
        opciones: [
          { opcionMenuId: 'p', numeroPersonas: 20, opcionMenu: paella },
          { opcionMenuId: 'g', numeroPersonas: 10, opcionMenu: parrilla },
        ],
      },
    ]);
    expect(r.totalPersonasAtendidas).toBe(30);
    expect(r.ranking).toHaveLength(2);
    expect(r.ranking.find((x) => x.opcionMenuId === 'p')).toMatchObject({ unidadesVendidas: 1, personasAtendidas: 20 });
    expect(r.ranking.find((x) => x.opcionMenuId === 'g')).toMatchObject({ unidadesVendidas: 1, personasAtendidas: 10 });
  });

  it('ordena de mayor a menor número de unidades vendidas', () => {
    const evento = (id: string, nombre: string, personas: number) => ({
      numeroPersonas: personas,
      opcionMenuId: id,
      opcionMenu: { name: nombre },
      opciones: [{ opcionMenuId: id, numeroPersonas: personas, opcionMenu: { name: nombre } }],
    });
    const r = armarRankingOpciones([
      evento('g', 'Parrilla 5 Momentos', 10),
      evento('p', 'Paella Valenciana', 20),
      evento('p', 'Paella Valenciana', 15),
    ]);
    expect(r.ranking.map((x) => x.opcionMenuId)).toEqual(['p', 'g']);
    expect(r.ranking[0]).toMatchObject({ unidadesVendidas: 2, personasAtendidas: 35 });
    expect(r.totalPersonasAtendidas).toBe(45);
  });

  it('un evento sin líneas cuenta su opción principal con las personas del evento', () => {
    const r = armarRankingOpciones([
      { numeroPersonas: 12, opcionMenuId: 'p', opcionMenu: paella, opciones: [] },
    ]);
    expect(r.ranking).toEqual([
      { opcionMenuId: 'p', opcionMenuNombre: 'Paella Valenciana', unidadesVendidas: 1, personasAtendidas: 12 },
    ]);
  });

  it('sin eventos el ranking queda vacío', () => {
    expect(armarRankingOpciones([])).toEqual({ totalPersonasAtendidas: 0, ranking: [] });
  });
});

describe('ficha 03 · límite de adjuntos', () => {
  it('el límite de un adjunto de venta es de 3 MB', () => {
    expect(EVENTO_ARCHIVO_MAX_SIZE_BYTES).toBe(3 * 1024 * 1024);
  });
});

describe('ficha 03 · consumo incluido en el precio', () => {
  const venta = { consumoIncluido: true, valorAntesImpuestos: 925_925.93, taxRateId: 'ipo' };

  it('separa la base desde adentro y no cambia el total', () => {
    expect(valoresConImpuestoIncluido(1_000_000, 0.08)).toEqual({
      valorAntesImpuestos: 925_925.93,
      valorDespuesImpuestos: 1_000_000,
    });
  });

  it('se conserva al guardar sin cambiar valor ni impuesto', () => {
    expect(conservaIncluido(venta, 925_925.93, 'ipo')).toBe(true);
    expect(conservaIncluido(venta, 1_200_000, 'ipo')).toBe(false);
    expect(conservaIncluido(venta, 925_925.93, null)).toBe(false);
  });
});

describe('ficha 03 · ranking de ventas por vendedor', () => {
  const venta = (vendedorNombre: string | null, valorAntesImpuestos: number) => ({ vendedorNombre, valorAntesImpuestos });

  it('suma por vendedor, ordena por valor y calcula participación y promedio', () => {
    const r = calcularRankingVendedores([venta('Ana', 100), venta('Beto', 600), venta('Ana', 200), venta(null, 100)]);
    expect(r.map((x) => [x.vendedor, x.ventas, x.valor, x.porcentaje, x.promedio])).toEqual([
      ['Beto', 1, 600, 60, 600],
      ['Ana', 2, 300, 30, 150],
      ['Sin vendedor', 1, 100, 10, 100],
    ]);
  });

  it('sin ventas no hay filas', () => {
    expect(calcularRankingVendedores([])).toEqual([]);
  });
});
