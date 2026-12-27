import { describe, expect, it } from 'vitest';
import {
  calcularEstadoCartera,
  calcularPorcentajesSaldo,
  calcularSaldoPendiente,
  calcularTotalesPorCobrar,
  generaCuentaPorPagar,
  hoyColombia,
} from './cartera.calculations.js';

describe('calcularSaldoPendiente', () => {
  it('CxC: valor facturado − anticipo − abonos', () => {
    expect(calcularSaldoPendiente(1000000, 300000 + 200000)).toBe(500000);
  });

  it('CxP: valor de la factura − abonos', () => {
    expect(calcularSaldoPendiente(500000, 500000)).toBe(0);
  });

  it('centavos sobrantes (menos de 1 peso) no dejan la fila vencida', () => {
    expect(calcularSaldoPendiente(2_800_000.44, 2_800_000)).toBe(0);
    expect(calcularSaldoPendiente(2_800_000, 2_800_000.4)).toBe(0);
    expect(calcularSaldoPendiente(500_000, 499_999)).toBe(1);
  });

  it('puede quedar en negativo si hay sobrepago (no se fuerza a 0)', () => {
    expect(calcularSaldoPendiente(500000, 600000)).toBe(-100000);
  });
});

describe('calcularEstadoCartera', () => {
  const hoy = new Date('2026-06-15T12:00:00Z');

  it('saldo en 0 → Pagada, sin importar la fecha de vencimiento', () => {
    const vencimientoPasado = new Date('2026-01-01T00:00:00Z');
    expect(calcularEstadoCartera(0, vencimientoPasado, hoy)).toBe('PAGADA');
  });

  it('saldo negativo (sobrepago) → Pagada', () => {
    expect(calcularEstadoCartera(-500, new Date('2026-01-01T00:00:00Z'), hoy)).toBe('PAGADA');
  });

  it('con saldo y vencimiento futuro → Pendiente', () => {
    const vencimientoFuturo = new Date('2026-07-01T00:00:00Z');
    expect(calcularEstadoCartera(500000, vencimientoFuturo, hoy)).toBe('PENDIENTE');
  });

  it('con saldo y vencimiento ya pasado → Vencida', () => {
    const vencimientoPasado = new Date('2026-05-01T00:00:00Z');
    expect(calcularEstadoCartera(500000, vencimientoPasado, hoy)).toBe('VENCIDA');
  });

  it('vencimiento es HOY mismo → todavía no cuenta como vencida', () => {
    const vencimientoHoy = new Date('2026-06-15T00:00:00Z');
    expect(calcularEstadoCartera(500000, vencimientoHoy, hoy)).toBe('PENDIENTE');
  });

  it('vencimiento fue ayer → ya es vencida', () => {
    const vencimientoAyer = new Date('2026-06-14T00:00:00Z');
    expect(calcularEstadoCartera(500000, vencimientoAyer, hoy)).toBe('VENCIDA');
  });
});

// ── Criterios de aceptación de la ficha 07 · Cartera (etapa C) ────────────
describe('ficha 07 · casos de aceptación', () => {
  const hoy = new Date('2026-12-17T12:00:00Z');

  it('venta de $1.000.000 con anticipo $300.000 y abono $200.000: saldo $500.000 y estado Pendiente', () => {
    const saldo = calcularSaldoPendiente(1_000_000, 300_000 + 200_000);
    expect(saldo).toBe(500_000);
    expect(calcularEstadoCartera(saldo, new Date('2026-12-30T00:00:00Z'), hoy)).toBe('PENDIENTE');
  });

  it('con la fecha del evento ya pasada y saldo > 0, el estado es Vencida', () => {
    const saldo = calcularSaldoPendiente(1_000_000, 500_000);
    expect(calcularEstadoCartera(saldo, new Date('2026-12-10T00:00:00Z'), hoy)).toBe('VENCIDA');
  });

  it('un abono que deja el saldo en 0 pone la fila en Pagada', () => {
    const saldo = calcularSaldoPendiente(1_000_000, 300_000 + 200_000 + 500_000);
    expect(saldo).toBe(0);
    expect(calcularEstadoCartera(saldo, new Date('2026-12-10T00:00:00Z'), hoy)).toBe('PAGADA');
  });

  it('una compra de contado no genera cuenta por pagar; una a crédito sí', () => {
    expect(generaCuentaPorPagar('CONTADO')).toBe(false);
    expect(generaCuentaPorPagar('CREDITO')).toBe(true);
  });
});

// ── Tarjetas por cobrar (ficha 07, 2026-12-22) ────────────────────────────
describe('calcularTotalesPorCobrar', () => {
  const hoy = new Date('2026-12-22T10:00:00Z');
  const fila = (dia: string, saldoPendiente: number) => ({
    fechaEvento: `${dia}T00:00:00.000Z`,
    saldoPendiente,
  });
  const filas = [
    fila('2026-11-10', 500_000), // noviembre, vencido
    fila('2026-12-03', 200_000), // diciembre, vencido
    fila('2026-12-03', -933_334), // pago de más: ni suma ni resta
    fila('2026-12-22', 100_000), // hoy: ejecutado, aún no vencido
    fila('2026-12-30', 700_000), // futuro del mismo mes
    fila('2027-01-15', 900_000), // futuro de otro mes
  ];

  it('en Total: ejecutados (pendientes y vencidos) separados de los futuros', () => {
    expect(calcularTotalesPorCobrar(filas, hoy)).toEqual({
      totalPorCobrar: 800_000,
      totalPorCobrarVencido: 700_000,
      totalPorCobrarFuturo: 1_600_000,
    });
  });

  it('por mes: solo los eventos de ese mes', () => {
    expect(calcularTotalesPorCobrar(filas, hoy, '2026-12')).toEqual({
      totalPorCobrar: 300_000,
      totalPorCobrarVencido: 200_000,
      totalPorCobrarFuturo: 700_000,
    });
    expect(calcularTotalesPorCobrar(filas, hoy, '2026-11').totalPorCobrar).toBe(500_000);
  });

  it('un mes sin ventas da todo en cero', () => {
    expect(calcularTotalesPorCobrar(filas, hoy, '2026-01')).toEqual({
      totalPorCobrar: 0,
      totalPorCobrarVencido: 0,
      totalPorCobrarFuturo: 0,
    });
  });

  it('usa el día de Colombia: a las 9 p. m. el evento de hoy no está vencido', () => {
    const nueveDeLaNoche = hoyColombia(new Date('2026-12-23T02:00:00Z'));
    const r = calcularTotalesPorCobrar([fila('2026-12-22', 100_000)], nueveDeLaNoche);
    expect(r.totalPorCobrar).toBe(100_000);
    expect(r.totalPorCobrarVencido).toBe(0);
    expect(calcularEstadoCartera(100_000, new Date('2026-12-22T00:00:00Z'), nueveDeLaNoche)).toBe('PENDIENTE');
  });
});

// ── % del saldo para revisar retenciones (ficha 07, 2026-12-22) ───────────
describe('calcularPorcentajesSaldo', () => {
  it('con impuesto da los dos porcentajes, con dos decimales', () => {
    expect(calcularPorcentajesSaldo(35_000, 1_000_000, 1_080_000)).toEqual({
      porcentajeSaldoBase: 3.5,
      porcentajeSaldoTotal: 3.24,
    });
  });

  it('sin saldo o con pago de más no hay porcentaje', () => {
    const vacio = { porcentajeSaldoBase: null, porcentajeSaldoTotal: null };
    expect(calcularPorcentajesSaldo(0, 1_000_000, 1_080_000)).toEqual(vacio);
    expect(calcularPorcentajesSaldo(-133_334, 1_666_666, 1_666_666)).toEqual(vacio);
  });
});
