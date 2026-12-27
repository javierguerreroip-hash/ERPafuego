import { errorDePago, sumarPagosVigentes, type AbonoInput } from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { registrarCambio } from '../auditoria/auditoria.service.js';

// Editar un abono (post-lanzamiento, 2026-09-29) — pedido para poder
// corregir un valor o una fecha mal digitados, sin tener que borrar y
// volver a crear nada (no existe borrado de abonos). El modelo Abono es
// el mismo para CxC y CxP (columna "tipo"), así que un solo endpoint
// alcanza para los dos — solo Administrador puede editarlo (ver
// cartera.routes.ts), a diferencia de registrar un abono nuevo, que
// sigue abierto a Administrador/Operación/Ventas.
export async function updateAbono(abonoId: string, input: AbonoInput) {
  const abono = await prisma.abono.findUnique({ where: { id: abonoId } });
  if (!abono) {
    throw new HttpError(404, 'Abono no encontrado');
  }

  if (abono.anuladoAt) {
    throw new HttpError(409, 'Este pago está anulado: no se puede editar.');
  }

  const tipoPago = abono.tipo === 'CXC' ? (input.tipoPago ?? abono.tipoPago) : abono.tipoPago;
  // Solo se revisa el "Pago total" si cambia el valor o el tipo (cambiar la
  // fecha de uno antiguo no debe fallar porque la venta cambió después).
  if (abono.eventoId && (input.valor !== Number(abono.valor) || tipoPago !== abono.tipoPago)) {
    const evento = await prisma.evento.findUnique({
      where: { id: abono.eventoId },
      include: { agenda: true, abonos: true },
    });
    if (evento) {
      const otros = sumarPagosVigentes(
        evento.abonos
          .filter((a) => a.id !== abonoId)
          .map((a) => ({ valor: Number(a.valor), anulado: a.anuladoAt !== null })),
      );
      const saldo = Number(evento.valorDespuesImpuestos) - Number(evento.agenda?.anticipo ?? 0) - otros;
      const error = errorDePago(tipoPago, input.valor, Math.round(saldo * 100) / 100);
      if (error) {
        throw new HttpError(422, error);
      }
    }
  }

  await prisma.abono.update({
    where: { id: abonoId },
    data: { valor: input.valor, fecha: new Date(input.fecha), tipoPago },
  });
}

// Anular un pago de cliente (propuesta 008): queda visible con su motivo y deja
// de sumar. No se borra y no se puede reactivar. Solo Administrador.
export async function anularPago(abonoId: string, motivo: string, userId: string) {
  const abono = await prisma.abono.findUnique({
    where: { id: abonoId },
    include: { evento: { include: { cliente: true } } },
  });
  if (!abono) {
    throw new HttpError(404, 'Pago no encontrado');
  }
  if (abono.tipo !== 'CXC') {
    throw new HttpError(409, 'Solo se anulan pagos de clientes (cuentas por cobrar).');
  }
  if (abono.anuladoAt) {
    throw new HttpError(409, 'Este pago ya estaba anulado.');
  }

  await prisma.abono.update({
    where: { id: abonoId },
    data: { anuladoAt: new Date(), motivoAnulacion: motivo, anuladoById: userId },
  });
  await registrarCambio({
    modelo: 'Abono',
    registroId: abonoId,
    registroNombre: abono.evento?.cliente.name ?? 'Pago de cliente',
    accion: 'UPDATE',
    detalle: { anulado: true, valor: Number(abono.valor), motivo },
    userId,
  });
}
