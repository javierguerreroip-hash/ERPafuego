import { describe, expect, it } from 'vitest';
import { errorDePago, sumarPagosVigentes } from '@erp-afuego/shared';

describe('pagos de clientes (propuesta 008)', () => {
  it('un pago anulado no suma', () => {
    const pagos = [
      { valor: 800_000, anulado: false },
      { valor: 800_000, anulado: true },
      { valor: 1_000_000, anulado: false },
    ];
    expect(sumarPagosVigentes(pagos)).toBe(1_800_000);
  });

  it('"Pago total" solo se acepta por el saldo exacto', () => {
    expect(errorDePago('PAGO_TOTAL', 666_666.5, 666_666.5)).toBeNull();
    expect(errorDePago('PAGO_TOTAL', 600_000, 666_666)).not.toBeNull();
    expect(errorDePago('PAGO_TOTAL', 700_000, 666_666)).not.toBeNull();
  });

  it('anticipos y abonos aceptan cualquier valor', () => {
    expect(errorDePago('ANTICIPO', 900_000, 500_000)).toBeNull();
    expect(errorDePago('ABONO', 100_000, 500_000)).toBeNull();
  });
});
