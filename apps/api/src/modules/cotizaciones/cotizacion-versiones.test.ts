import { describe, expect, it } from 'vitest';
import {
  compararCotizaciones,
  cotizacionLogisticaSchema,
  cotizacionModificarSchema,
  esLineaDescuento,
  type CotizacionComparable,
} from '@erp-afuego/shared';
import { calcularTotalesCotizacion } from './cotizacion.calculations.js';

// Propuesta 003 — modificar una cotización ya vendida: qué cambió entre versiones,
// descuentos como línea negativa y motivo obligatorio. Los números son el ejemplo
// de la propuesta (v1 $2.510.000 → v2 $2.950.000).

const v1: CotizacionComparable = {
  fecha: '2026-12-24',
  numeroPersonas: 40,
  lugar: 'Casa del cliente',
  taxRateId: null,
  items: [{ descripcion: 'Paella', cantidad: 40, valorUnitario: 50000 }],
  logistica: [
    { descripcion: 'Personal de servicio', cantidad: 3, valorUnitario: 130000 },
    { descripcion: 'Transporte', cantidad: 1, valorUnitario: 120000 },
  ],
};

describe('compararCotizaciones', () => {
  it('ejemplo de la propuesta: agrega Quesadilla y quita el Transporte (+$440.000)', () => {
    const v2: CotizacionComparable = {
      ...v1,
      items: [...v1.items, { descripcion: 'Quesadilla', cantidad: 40, valorUnitario: 14000 }],
      logistica: [v1.logistica[0]],
    };

    expect(calcularTotalesCotizacion(v1.items, v1.logistica, 0).subtotal).toBe(2510000);
    expect(calcularTotalesCotizacion(v2.items, v2.logistica, 0).subtotal).toBe(2950000);

    expect(compararCotizaciones(v1, v2)).toEqual([
      { tipo: 'AGREGADO', seccion: 'MENU', descripcion: 'Quesadilla', antes: null, despues: '40 × $14.000' },
      { tipo: 'QUITADO', seccion: 'LOGISTICA', descripcion: 'Transporte', antes: '1 × $120.000', despues: null },
    ]);
  });

  it('cambio de cantidad y de valor unitario → MODIFICADO con el antes y el después', () => {
    const v2: CotizacionComparable = {
      ...v1,
      items: [{ descripcion: 'Paella', cantidad: 50, valorUnitario: 48000 }],
    };
    expect(compararCotizaciones(v1, v2)).toEqual([
      { tipo: 'MODIFICADO', seccion: 'MENU', descripcion: 'Paella', antes: '40 × $50.000', despues: '50 × $48.000' },
    ]);
  });

  it('sin cambios no devuelve nada, aunque cambien mayúsculas o espacios de la descripción', () => {
    const igual: CotizacionComparable = {
      ...v1,
      items: [{ descripcion: '  PAELLA ', cantidad: 40, valorUnitario: 50000 }],
    };
    expect(compararCotizaciones(v1, igual)).toEqual([]);
  });

  it('datos generales: fecha, invitados, lugar e impuesto', () => {
    const v2: CotizacionComparable = {
      ...v1,
      fecha: '2026-12-26',
      numeroPersonas: 50,
      lugar: 'Finca',
      taxRateId: 'iva',
    };
    const cambios = compararCotizaciones(v1, v2, (id) => (id === 'iva' ? 'IVA 19%' : 'Sin impuesto'));
    expect(cambios).toEqual([
      { tipo: 'MODIFICADO', seccion: 'GENERAL', descripcion: 'Fecha del evento', antes: '24/12/2026', despues: '26/12/2026' },
      { tipo: 'MODIFICADO', seccion: 'GENERAL', descripcion: 'Invitados', antes: '40', despues: '50' },
      { tipo: 'MODIFICADO', seccion: 'GENERAL', descripcion: 'Lugar', antes: 'Casa del cliente', despues: 'Finca' },
      { tipo: 'MODIFICADO', seccion: 'GENERAL', descripcion: 'Impuesto', antes: 'Sin impuesto', despues: 'IVA 19%' },
    ]);
  });

  it('dos líneas con la misma descripción se emparejan en orden', () => {
    const antes: CotizacionComparable = {
      ...v1,
      logistica: [
        { descripcion: 'Mesero', cantidad: 1, valorUnitario: 100000 },
        { descripcion: 'Mesero', cantidad: 1, valorUnitario: 120000 },
      ],
    };
    const despues: CotizacionComparable = {
      ...v1,
      logistica: [{ descripcion: 'Mesero', cantidad: 1, valorUnitario: 100000 }],
    };
    expect(compararCotizaciones(antes, despues)).toEqual([
      { tipo: 'QUITADO', seccion: 'LOGISTICA', descripcion: 'Mesero', antes: '1 × $120.000', despues: null },
    ]);
  });
});

describe('Descuento como línea negativa (decisión 2)', () => {
  it('esLineaDescuento reconoce la palabra al inicio, sin importar mayúsculas', () => {
    expect(esLineaDescuento('Descuento')).toBe(true);
    expect(esLineaDescuento('  descuento por volumen')).toBe(true);
    expect(esLineaDescuento('Transporte')).toBe(false);
  });

  it('una línea "Descuento" admite valor negativo; cualquier otra no', () => {
    expect(
      cotizacionLogisticaSchema.safeParse({ descripcion: 'Descuento', cantidad: 1, valorUnitario: -100000 }).success,
    ).toBe(true);
    expect(
      cotizacionLogisticaSchema.safeParse({ descripcion: 'Transporte', cantidad: 1, valorUnitario: -100000 }).success,
    ).toBe(false);
    expect(
      cotizacionLogisticaSchema.safeParse({ descripcion: 'Transporte', cantidad: 1, valorUnitario: 100000 }).success,
    ).toBe(true);
  });

  it('el descuento resta del subtotal', () => {
    const totales = calcularTotalesCotizacion(
      [{ descripcion: 'Paella', cantidad: 40, valorUnitario: 50000 }],
      [{ descripcion: 'Descuento', cantidad: 1, valorUnitario: -100000 }],
      0,
    );
    expect(totales.subtotal).toBe(1900000);
  });
});

describe('cotizacionModificarSchema', () => {
  const cotizacion = {
    fecha: '2026-12-24',
    asunto: 'Paella',
    lugar: 'Casa',
    numeroPersonas: 40,
    clienteId: 'c1',
    items: [{ descripcion: 'Paella', cantidad: 40, valorUnitario: 50000, opcionMenuId: 'm1' }],
    vendedorId: 'v1',
  };

  it('exige el motivo (mínimo 5 letras)', () => {
    expect(cotizacionModificarSchema.safeParse({ motivo: '', cotizacion }).success).toBe(false);
    expect(cotizacionModificarSchema.safeParse({ motivo: 'abc', cotizacion }).success).toBe(false);
    expect(
      cotizacionModificarSchema.safeParse({ motivo: 'El cliente agregó invitados', cotizacion }).success,
    ).toBe(true);
  });
});
