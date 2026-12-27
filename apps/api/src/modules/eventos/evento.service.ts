import type { Prisma } from '@prisma/client';
import { CATEGORIAS_MONITOREO, type EventoConsumoInput, type EventoInput } from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { costoUnitarioDeArticulo } from '../../lib/costo-unitario.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { nombreOpcionesEvento, opcionesOrdenadas } from './evento-opciones.js';
import {
  conservaIncluido,
  valoresConImpuestoIncluido,
  armarRankingOpciones,
  calcularCostoPorcentaje,
  calcularCostoTotal,
  calcularSubtotalConsumo,
  calcularUtilidadOperacional,
  calcularValorDespuesImpuestos,
} from './evento.calculations.js';

const includeSummary = {
  cliente: true,
  opcionMenu: true,
  opciones: { include: { opcionMenu: true }, orderBy: { createdAt: 'asc' as const } },
  taxRate: true,
  vendedor: true,
  registeredBy: true,
  consumos: true,
  negocio: {
    select: {
      id: true,
      cotizacion: {
        select: {
          version: true,
          versiones: { select: { totalDespues: true }, orderBy: { numero: 'asc' }, take: 1 },
        },
      },
    },
  },
} satisfies Prisma.EventoInclude;

type EventoWithSummary = Prisma.EventoGetPayload<{ include: typeof includeSummary }>;

const includeDetail = {
  ...includeSummary,
  consumos: { include: { articulo: true }, orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.EventoInclude;

type EventoWithDetail = Prisma.EventoGetPayload<{ include: typeof includeDetail }>;

function serializeSummary(evento: EventoWithSummary) {
  const valorAntesImpuestos = Number(evento.valorAntesImpuestos);
  const costoTotal = calcularCostoTotal(
    evento.consumos.map((c) => ({ subtotal: Number(c.subtotal) })),
  );
  const utilidad = calcularUtilidadOperacional(valorAntesImpuestos, costoTotal);

  return {
    id: evento.id,
    fecha: evento.fecha.toISOString(),
    clienteId: evento.clienteId,
    clienteNombre: evento.cliente.name,
    opcionMenuId: evento.opcionMenuId,
    opcionMenuNombre: nombreOpcionesEvento(evento),
    opciones: opcionesOrdenadas(evento).map((o) => ({
      opcionMenuId: o.opcionMenuId,
      opcionMenuNombre: o.opcionMenu.name,
      numeroPersonas: o.numeroPersonas,
    })),
    numeroPersonas: evento.numeroPersonas,
    valorAntesImpuestos,
    valorDespuesImpuestos: Number(evento.valorDespuesImpuestos),
    taxRateId: evento.taxRateId,
    taxRateNombre: evento.taxRate?.name ?? null,
    consumoIncluido: evento.consumoIncluido,
    vendedorId: evento.vendedorId,
    vendedorNombre: evento.vendedor?.name ?? null,
    tieneNegocio: evento.negocio !== null,
    cotizacion: evento.negocio?.cotizacion
      ? {
          version: evento.negocio.cotizacion.version,
          valorOriginal:
            evento.negocio.cotizacion.version > 1 && evento.negocio.cotizacion.versiones[0]
              ? Number(evento.negocio.cotizacion.versiones[0].totalDespues)
              : null,
        }
      : null,
    costoTotal,
    costoTotalPorcentaje: calcularCostoPorcentaje(costoTotal, valorAntesImpuestos),
    utilidadOperacional: utilidad.valor,
    utilidadOperacionalPorcentaje: utilidad.porcentaje,
    registeredByName: evento.registeredBy.name,
    createdAt: evento.createdAt.toISOString(),
  };
}

function serializeConsumo(consumo: EventoWithDetail['consumos'][number]) {
  return {
    id: consumo.id,
    eventoId: consumo.eventoId,
    articuloId: consumo.articuloId,
    articuloNombre: consumo.articulo.name,
    articuloCodigo: consumo.articulo.code,
    quantity: Number(consumo.quantity),
    unit: consumo.unit,
    unitCost: Number(consumo.unitCost),
    subtotal: Number(consumo.subtotal),
    createdAt: consumo.createdAt.toISOString(),
  };
}

function serializeDetail(evento: EventoWithDetail) {
  return {
    ...serializeSummary(evento),
    consumos: evento.consumos.map(serializeConsumo),
  };
}

export async function listEventos() {
  const eventos = await prisma.evento.findMany({
    include: includeSummary,
    orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
  });
  return eventos.map(serializeSummary);
}

export async function getEvento(id: string) {
  const evento = await prisma.evento.findUnique({ where: { id }, include: includeDetail });
  if (!evento) {
    throw new HttpError(404, 'Evento no encontrado');
  }
  return serializeDetail(evento);
}

// Trazabilidad: quién vendió el evento, no solo quién lo digitó en el
// sistema (registeredById) — mismo criterio que Negocio/Cotización.
async function findVendedorOrThrow(vendedorId: string) {
  const vendedor = await prisma.user.findUnique({ where: { id: vendedorId } });
  if (!vendedor || !vendedor.active) {
    throw new HttpError(404, 'Vendedor no encontrado o inactivo');
  }
  return vendedor;
}

async function resolveValorDespuesImpuestos(
  valorAntesImpuestos: number,
  taxRateId: string | null | undefined,
) {
  if (!taxRateId) {
    return { valorDespuesImpuestos: valorAntesImpuestos, taxRateId: null };
  }
  const taxRate = await prisma.taxRate.findUnique({ where: { id: taxRateId } });
  if (!taxRate) {
    throw new HttpError(404, 'Tarifa de impuesto no encontrada');
  }
  return {
    valorDespuesImpuestos: calcularValorDespuesImpuestos(valorAntesImpuestos, Number(taxRate.rate)),
    taxRateId,
  };
}

// Propuesta 001 · entrega 3 (2026-11-23): las ventas ya no se crean a mano.
// Toda venta nace de un negocio del CRM al marcarlo "Ganado" (que se crea con
// una cotización) — así Ventas, CRM y Dashboard no pueden contradecirse.
export const MENSAJE_VENTA_SOLO_DESDE_CRM =
  'Las ventas ya no se crean aquí: se crean automáticamente al marcar "Ganado" un negocio del CRM, que nace de una cotización.';

export async function createEvento(input: EventoInput, registeredById: string) {
  const cliente = await prisma.cliente.findUnique({ where: { id: input.clienteId } });
  if (!cliente) {
    throw new HttpError(404, 'Cliente no encontrado');
  }
  await assertOpcionesExisten(input.opciones.map((o) => o.opcionMenuId));
  const vendedor = await findVendedorOrThrow(input.vendedorId);

  const { valorDespuesImpuestos, taxRateId } = await resolveValorDespuesImpuestos(
    input.valorAntesImpuestos,
    input.taxRateId,
  );

  const evento = await prisma.evento.create({
    data: {
      fecha: new Date(input.fecha),
      clienteId: input.clienteId,
      // La primera opción es la principal.
      opcionMenuId: input.opciones[0].opcionMenuId,
      opciones: { create: input.opciones },
      numeroPersonas: input.numeroPersonas,
      valorAntesImpuestos: input.valorAntesImpuestos,
      taxRateId,
      valorDespuesImpuestos,
      vendedorId: vendedor.id,
      registeredById,
    },
    include: includeSummary,
  });
  return serializeSummary(evento);
}

export async function updateEvento(id: string, input: EventoInput) {
  await findEventoOrThrow(id);
  const anterior = await prisma.evento.findUniqueOrThrow({ where: { id } });
  // Los datos comerciales de una venta que viene de un negocio se editan solo
  // desde el CRM ("Editar cambios del cliente"), que actualiza negocio, venta
  // y agenda a la vez. Solo las ventas históricas sin negocio siguen
  // editándose aquí.
  const negocioLigado = await prisma.negocio.findUnique({ where: { eventoId: id }, select: { id: true } });
  if (negocioLigado) {
    throw new HttpError(
      409,
      'Esta venta viene de un negocio del CRM: sus datos comerciales (fecha, valor, opciones de menú, personas, impuesto y vendedor) se cambian desde Cotizaciones, con "Modificar cotización vendida" (si no tiene cotización, desde el CRM).',
    );
  }

  const cliente = await prisma.cliente.findUnique({ where: { id: input.clienteId } });
  if (!cliente) {
    throw new HttpError(404, 'Cliente no encontrado');
  }
  await assertOpcionesExisten(input.opciones.map((o) => o.opcionMenuId));
  const vendedor = await findVendedorOrThrow(input.vendedorId);

  const { valorDespuesImpuestos, taxRateId } = await resolveValorDespuesImpuestos(
    input.valorAntesImpuestos,
    input.taxRateId,
  );

  // Las opciones de menú se reemplazan completas (deleteMany + createMany)
  // en la misma transacción que la actualización del evento.
  const evento = await prisma.$transaction(
    async (tx) => {
      await tx.eventoOpcionMenu.deleteMany({ where: { eventoId: id } });
      await tx.eventoOpcionMenu.createMany({
        data: input.opciones.map((o) => ({ eventoId: id, ...o })),
      });
      return tx.evento.update({
        where: { id },
        data: {
          fecha: new Date(input.fecha),
          clienteId: input.clienteId,
          opcionMenuId: input.opciones[0].opcionMenuId,
          numeroPersonas: input.numeroPersonas,
          valorAntesImpuestos: input.valorAntesImpuestos,
          taxRateId,
          ...(conservaIncluido(anterior, input.valorAntesImpuestos, taxRateId)
            ? { valorDespuesImpuestos: anterior.valorDespuesImpuestos }
            : { valorDespuesImpuestos, consumoIncluido: false }),
          vendedorId: vendedor.id,
        },
        include: includeSummary,
      });
    },
    { timeout: 20000 },
  );

  // Trazabilidad: si cambia el vendedor de la venta, la Agenda lo sigue.
  // updateMany porque la venta puede no tener registro de Agenda.
  await prisma.agendaEvento.updateMany({
    where: { eventoId: id },
    data: { vendedorId: vendedor.id },
  });

  return serializeSummary(evento);
}

// Facturar una venta sin impuesto con el consumo incluido en su precio
// (ficha 03): el total no cambia, se separan la base y el impuesto.
export async function incluirConsumo(id: string) {
  const venta = await prisma.evento.findUnique({ where: { id } });
  if (!venta) {
    throw new HttpError(404, 'Evento no encontrado');
  }
  if (venta.taxRateId) {
    throw new HttpError(409, 'Esta venta ya tiene un impuesto relacionado.');
  }
  const consumo = await prisma.taxRate.findFirst({
    where: { active: true, name: { contains: 'consumo', mode: 'insensitive' } },
  });
  if (!consumo) {
    throw new HttpError(409, 'Falta el "Impuesto al Consumo" activo en Parámetros Fiscales.');
  }
  const valores = valoresConImpuestoIncluido(Number(venta.valorDespuesImpuestos), Number(consumo.rate));
  await cambiarImpuestoDeVenta(id, { ...valores, taxRateId: consumo.id, consumoIncluido: true });
}

export async function quitarConsumoIncluido(id: string) {
  const venta = await prisma.evento.findUnique({ where: { id } });
  if (!venta?.consumoIncluido) {
    throw new HttpError(409, 'Esta venta no tiene el consumo incluido.');
  }
  const total = Number(venta.valorDespuesImpuestos);
  await cambiarImpuestoDeVenta(id, {
    valorAntesImpuestos: total,
    valorDespuesImpuestos: total,
    taxRateId: null,
    consumoIncluido: false,
  });
}

// La venta y su negocio del CRM deben mostrar el mismo valor antes de impuestos.
async function cambiarImpuestoDeVenta(
  id: string,
  data: {
    valorAntesImpuestos: number;
    valorDespuesImpuestos: number;
    taxRateId: string | null;
    consumoIncluido: boolean;
  },
) {
  await prisma.$transaction(async (tx) => {
    await tx.evento.update({ where: { id }, data });
    await tx.negocio.updateMany({
      where: { eventoId: id },
      data: { valorAntesImpuestos: data.valorAntesImpuestos },
    });
  });
}

export async function addConsumo(eventoId: string, input: EventoConsumoInput) {
  await findEventoOrThrow(eventoId);
  const articulo = await prisma.articulo.findUnique({ where: { id: input.articuloId } });
  if (!articulo) {
    throw new HttpError(404, 'Artículo no encontrado');
  }
  if (CATEGORIAS_MONITOREO.includes(articulo.category)) {
    throw new HttpError(
      400,
      'Esta categoría es solo de monitoreo de compras — no se registra como consumo de un evento.',
    );
  }

  // Costo del consumo (pedido por el negocio, ver elegirCostoUnitario en
  // evento.calculations.ts): promedio entre el último precio de compra y el
  // costo del inventario más reciente que tenga costo; si no hay ninguno,
  // el último costo con el que ya se cargó este artículo — nunca $0 si hay
  // algún dato registrado.
  const unitCost = await costoUnitarioDeArticulo(articulo);
  const subtotal = calcularSubtotalConsumo(input.quantity, unitCost);

  const consumo = await prisma.eventoConsumo.create({
    data: {
      eventoId,
      articuloId: input.articuloId,
      quantity: input.quantity,
      unit: articulo.unit,
      unitCost,
      subtotal,
    },
    include: { articulo: true },
  });
  return serializeConsumo(consumo);
}

export async function updateConsumoQuantity(eventoId: string, consumoId: string, quantity: number) {
  const consumo = await prisma.eventoConsumo.findFirst({ where: { id: consumoId, eventoId } });
  if (!consumo) {
    throw new HttpError(404, 'Consumo no encontrado');
  }
  const subtotal = calcularSubtotalConsumo(quantity, Number(consumo.unitCost));
  const updated = await prisma.eventoConsumo.update({
    where: { id: consumoId },
    data: { quantity, subtotal },
    include: { articulo: true },
  });
  return serializeConsumo(updated);
}

export async function removeConsumo(eventoId: string, consumoId: string) {
  const consumo = await prisma.eventoConsumo.findFirst({ where: { id: consumoId, eventoId } });
  if (!consumo) {
    throw new HttpError(404, 'Consumo no encontrado');
  }
  await prisma.eventoConsumo.delete({ where: { id: consumoId } });
}

// Borrado real de una venta completa — pedido por el negocio para poder
// corregir errores. Se bloquea si ya tiene abonos/pagos registrados en
// Cartera (borrar eso corrompería el histórico de pagos reales). Si el
// evento vino de un negocio ganado en el CRM, ese negocio vuelve a
// "Cotizado" en vez de quedar apuntando a un evento inexistente — así se
// puede corregir y volver a ganar. La Agenda y los consumos del evento
// se eliminan en cascada porque solo existen para describir ese evento.
export async function deleteEvento(id: string) {
  await findEventoOrThrow(id);

  const abonos = await prisma.abono.count({ where: { eventoId: id, anuladoAt: null } });
  if (abonos > 0) {
    throw new HttpError(
      409,
      'No se puede eliminar: este evento ya tiene abonos/pagos registrados en Cartera.',
    );
  }

  await prisma.$transaction(async (tx) => {
    // Los pagos anulados no se borran: solo se sueltan de la venta que se elimina.
    await tx.abono.updateMany({ where: { eventoId: id, anuladoAt: { not: null } }, data: { eventoId: null } });
    await tx.agendaEvento.deleteMany({ where: { eventoId: id } });
    await tx.negocio.updateMany({
      where: { eventoId: id },
      data: { eventoId: null, etapa: 'COTIZADO' },
    });
    await tx.evento.delete({ where: { id } });
  });
}

// Ranking de opciones de menú vendidas: cada línea de opción de un evento
// cuenta como una unidad vendida de esa opción (un evento con 2 opciones suma
// 1 a cada una), con las personas de ESA línea. El total de personas
// atendidas sigue siendo la suma de personas de los eventos (no de las líneas,
// para no duplicar a quien come dos opciones). Mismo criterio de fecha que el
// resto del ERP, de mayor a menor.
export async function getRankingOpciones(start: Date, end: Date) {
  const eventos = await prisma.evento.findMany({
    where: { fecha: { gte: start, lte: end } },
    select: {
      numeroPersonas: true,
      opcionMenuId: true,
      opcionMenu: { select: { name: true } },
      opciones: { select: { opcionMenuId: true, numeroPersonas: true, opcionMenu: { select: { name: true } } } },
    },
  });

  const { totalPersonasAtendidas, ranking } = armarRankingOpciones(eventos);

  return {
    start: start.toISOString(),
    end: end.toISOString(),
    totalPersonasAtendidas,
    ranking,
  };
}

async function assertOpcionesExisten(ids: string[]) {
  const unicos = [...new Set(ids)];
  const encontradas = await prisma.opcionMenu.count({ where: { id: { in: unicos } } });
  if (encontradas !== unicos.length) {
    throw new HttpError(404, 'Opción de menú no encontrada');
  }
}

async function findEventoOrThrow(id: string) {
  const evento = await prisma.evento.findUnique({ where: { id } });
  if (!evento) {
    throw new HttpError(404, 'Evento no encontrado');
  }
  return evento;
}
