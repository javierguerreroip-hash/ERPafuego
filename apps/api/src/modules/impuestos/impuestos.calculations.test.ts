import { describe, expect, it } from 'vitest';
import {
  bimestreDe,
  clasificarImpuesto,
  liquidarBimestre,
  tarifaSimple,
  type ParametrosCalculo,
} from './impuestos.calculations.js';

const P2027: ParametrosCalculo = {
  uvt: 55_673,
  icaPorMil: 11.5,
  tramos: [
    { hastaUvt: 1000, tarifa: 0.034 },
    { hastaUvt: 2500, tarifa: 0.038 },
    { hastaUvt: 5000, tarifa: 0.055 },
    { hastaUvt: 16666, tarifa: 0.063 },
    { hastaUvt: null, tarifa: 0.085 },
  ],
};
const consumo = (base: number) => ({ base, impuesto: base * 0.08, impuestoNombre: 'Impuesto al Consumo 8%' });
const iva = (base: number) => ({ base, impuesto: base * 0.19, impuestoNombre: 'IVA 19%' });

describe('proyección de impuestos (ficha 09)', () => {
  it('discrimina IPO, IVA y SIMPLE, con el ICA dentro del SIMPLE', () => {
    expect(liquidarBimestre([consumo(50_000_000), iva(10_000_000)], P2027, 0.08)).toEqual({
      ingresos: 60_000_000,
      ipo: 4_000_000,
      ipoIncluido: 0,
      iva: 1_900_000,
      otros: 0,
      tarifaSimple: 0.038,
      simple: 2_280_000,
      ica: 690_000,
      simpleSinIca: 1_590_000,
      total: 8_180_000,
    });
  });

  it('la tarifa del tramo aplica a todo el ingreso y cambia en el límite en UVT', () => {
    expect(tarifaSimple(999 * 55_673, P2027)).toBe(0.034);
    expect(tarifaSimple(1000 * 55_673, P2027)).toBe(0.038);
    expect(tarifaSimple(20_000 * 55_673, P2027)).toBe(0.085);
  });

  it('cambiar la UVT o una tarifa cambia el resultado', () => {
    expect(tarifaSimple(60_000_000, { ...P2027, uvt: 70_000 })).toBe(0.034);
  });

  it('una venta sin impuesto ya trae el consumo dentro del precio', () => {
    const venta = { base: 1_000_000, impuesto: 0, impuestoNombre: null };
    expect(clasificarImpuesto(venta)).toBe('SIN');
    const r = liquidarBimestre([venta], P2027, 0.08);
    expect([r.ingresos, r.ipo, r.ipoIncluido, r.iva]).toEqual([925_926, 74_074, 74_074, 0]);
    expect([r.simple, r.total]).toEqual([31_481, 105_555]);
  });

  it('sin ventas todo da cero', () => {
    expect(liquidarBimestre([], P2027, 0.08).total).toBe(0);
  });

  it('ubica cada mes en su bimestre', () => {
    expect(bimestreDe(new Date('2027-01-01T00:00:00Z'))).toBe(1);
    expect(bimestreDe(new Date('2027-02-28T00:00:00Z'))).toBe(1);
    expect(bimestreDe(new Date('2027-12-31T00:00:00Z'))).toBe(6);
  });
});
