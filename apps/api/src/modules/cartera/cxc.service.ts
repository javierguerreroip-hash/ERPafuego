import type { Abono, User } from '@prisma/client';
import { nombreOpcionesEvento } from '../eventos/evento-opciones.js';
import { errorDePago, sumarPagosVigentes } from '@erp-afuego/shared';
import type { AbonoInput } from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import {
  calcularEstadoCartera,
  calcularPorcentajesSaldo,
  calcularSaldoPendiente,
  hoyColombia,
} from './cartera.calculations.js';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function serializeAbono(
  abono: Abono & { registeredBy: Pick<User, 'name'>; anuladoBy: Pick<User, 'name'> | null },
) {
  return {
    id: abono.id,
    valor: Number(abono.valor),
    fecha: abono.fecha.toISOString(),
    registeredByName: abono.registeredBy.name,
    createdAt: abono.createdAt.toISOString(),
    tipoPago: abono.tipoPago,
    anulacion: abono.anuladoAt
      ? {
          motivo: abono.motivoAnulacion ?? '',
          porNombre: abono.anuladoBy?.name ?? '',
          fecha: abono.anuladoAt.toISOString(),
        }
      : null,
  };
}

export async function listCxC(filters: {
  clienteId?: string;
  estado?: string;
  start?: Date;
  end?: Date;
}) {
  const eventos = await prisma.evento.findMany({
    where: {
      clienteId: filters.clienteId,
      fecha: filters.start && filters.end ? { gte: filters.start, lte: filters.end } : undefined,
    },
    include: {
      cliente: true,
      opcionMenu: true,
      opciones: { include: { opcionMenu: true } },
      agenda: true,
      abonos: { include: { registeredBy: true, anuladoBy: true }, orderBy: { fecha: 'desc' } },
    },
    orderBy: { fecha: 'desc' },
  });

  const hoy = hoyColombia();
  const resultados = eventos.map((evento) => {
    const valorTotalFacturado = Number(evento.valorDespuesImpuestos);
    const anticipo = evento.agenda ? Number(evento.agenda.anticipo) : 0;
    const totalAbonos = sumarPagosVigentes(
      evento.abonos.map((a) => ({ valor: Number(a.valor), anulado: a.anuladoAt !== null })),
    );
    const saldoPendiente = calcularSaldoPendiente(valorTotalFacturado, round2(anticipo + totalAbonos));

    return {
      eventoId: evento.id,
      clienteNombre: evento.cliente.name,
      opcionMenuNombre: nombreOpcionesEvento(evento),
      fechaEvento: evento.fecha.toISOString(),
      valorTotalFacturado,
      anticipo,
      saldoPendiente,
      ...calcularPorcentajesSaldo(
        saldoPendiente,
        Number(evento.valorAntesImpuestos),
        valorTotalFacturado,
      ),
      fechaVencimiento: evento.fecha.toISOString(),
      estado: calcularEstadoCartera(saldoPendiente, evento.fecha, hoy),
      abonos: evento.abonos.map(serializeAbono),
    };
  });

  return filters.estado ? resultados.filter((r) => r.estado === filters.estado) : resultados;
}

export async function addAbonoCxC(eventoId: string, input: AbonoInput, registeredById: string) {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    include: { agenda: true, abonos: true },
  });
  if (!evento) {
    throw new HttpError(404, 'Evento no encontrado');
  }
  const tipoPago = input.tipoPago ?? 'ABONO';
  const pagado =
    Number(evento.agenda?.anticipo ?? 0) +
    sumarPagosVigentes(evento.abonos.map((a) => ({ valor: Number(a.valor), anulado: a.anuladoAt !== null })));
  const error = errorDePago(tipoPago, input.valor, round2(Number(evento.valorDespuesImpuestos) - pagado));
  if (error) {
    throw new HttpError(422, error);
  }
  await prisma.abono.create({
    data: {
      tipo: 'CXC',
      tipoPago,
      eventoId,
      valor: input.valor,
      fecha: new Date(input.fecha),
      registeredById,
    },
  });
}
