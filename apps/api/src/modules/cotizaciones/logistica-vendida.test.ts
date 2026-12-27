import { describe, expect, it } from 'vitest';
import { logisticaVendida, type CotizacionDTO } from '@erp-afuego/shared';

const linea = (descripcion: string, valorUnitario = 100_000) => ({ descripcion, cantidad: 2, valorUnitario });
const opcion = (numero: number, logistica: ReturnType<typeof linea>[]) =>
  ({ numero, logistica }) as unknown as CotizacionDTO['opciones'][number];

const opciones = [opcion(1, [linea('Transporte')]), opcion(2, [linea('Meseros'), linea('Descuento especial', -50_000)])];

describe('logística vendida (propuesta 003 · etapa 3)', () => {
  it('toma la de la opción elegida y deja fuera los descuentos', () => {
    const lineas = logisticaVendida({ opciones, opcionElegida: 2, opcionPrincipal: 1 });
    expect(lineas.map((l) => l.descripcion)).toEqual(['Meseros']);
  });

  it('sin opción marcada usa la principal', () => {
    const lineas = logisticaVendida({ opciones, opcionElegida: null, opcionPrincipal: 1 });
    expect(lineas.map((l) => l.descripcion)).toEqual(['Transporte']);
  });
});
