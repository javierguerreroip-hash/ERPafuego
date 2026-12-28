import { describe, expect, it } from 'vitest';
import { actualizarUltimoPrecio } from './ultimo-precio.js';

type CompraFalsa = { fecha: string; createdAt: string; unitPrice: number };

// Base de datos falsa: ordena como lo pide la consulta y anota el precio guardado.
async function precioResultante(compras: CompraFalsa[]) {
  let guardado: number | null = null;
  const tx = {
    compra: {
      findFirst: async ({ orderBy }: { orderBy: Record<string, 'desc'>[] }) => {
        const campos = orderBy.map((o) => Object.keys(o)[0] as 'fecha' | 'createdAt');
        const orden = [...compras].sort((a, b) => {
          for (const c of campos) if (a[c] !== b[c]) return a[c] < b[c] ? 1 : -1;
          return 0;
        });
        return orden[0] ?? null;
      },
    },
    articulo: {
      update: async ({ data }: { data: { lastPurchasePrice: number } }) => {
        guardado = data.lastPurchasePrice;
      },
    },
  };
  await actualizarUltimoPrecio(tx as never, 'articulo');
  return guardado;
}

describe('último precio de compra', () => {
  it('cargar después una factura antigua no reemplaza el precio más reciente', async () => {
    const precio = await precioResultante([
      { fecha: '2026-12-26', createdAt: '2026-12-27T19:00', unitPrice: 49680 },
      { fecha: '2026-12-09', createdAt: '2026-12-27T20:00', unitPrice: 36883 },
    ]);
    expect(precio).toBe(49680);
  });

  it('con la misma fecha manda la registrada de último', async () => {
    const precio = await precioResultante([
      { fecha: '2026-12-26', createdAt: '2026-12-27T08:00', unitPrice: 100 },
      { fecha: '2026-12-26', createdAt: '2026-12-27T09:00', unitPrice: 200 },
    ]);
    expect(precio).toBe(200);
  });

  it('sin compras queda en 0', async () => {
    expect(await precioResultante([])).toBe(0);
  });
});
