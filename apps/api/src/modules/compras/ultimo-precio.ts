import type { prisma } from '../../lib/prisma.js';

// El "último precio de compra" de un artículo es el de la compra con la FECHA
// más reciente (a igual fecha, la registrada de último). Cargar hoy una factura
// antigua no lo cambia (regla del dueño, 2026-12-27). Lo usan el guardado y la
// eliminación de compras. Sin compras queda en 0.
export async function actualizarUltimoPrecio(
  tx: Pick<typeof prisma, 'compra' | 'articulo'>,
  articuloId: string,
): Promise<void> {
  const masReciente = await tx.compra.findFirst({
    where: { articuloId },
    orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
  });
  await tx.articulo.update({
    where: { id: articuloId },
    data: { lastPurchasePrice: masReciente ? masReciente.unitPrice : 0 },
  });
}
