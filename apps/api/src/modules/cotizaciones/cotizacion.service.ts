import type { Cliente, Cotizacion, Prisma, TaxRate, User } from '@prisma/client';
import type {
  CotizacionAlternativaInput,
  CotizacionInput,
  CotizacionItemInput,
  CotizacionOpcionDTO,
  CotizacionLineaInput,
  EtapaNegocio,
} from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { calcularTotalesCotizacion } from './cotizacion.calculations.js';

type CotizacionWithRelations = Cotizacion & {
  taxRate: TaxRate | null;
  registeredBy: Pick<User, 'name'>;
  negocio: { etapa: EtapaNegocio } | null;
};

const includeRelations = {
  taxRate: true,
  registeredBy: { select: { name: true } },
  negocio: { select: { etapa: true } },
} as const;

function serialize(cotizacion: CotizacionWithRelations) {
  const items = cotizacion.items as unknown as CotizacionItemInput[];
  const logistica = cotizacion.logistica as unknown as CotizacionLineaInput[];
  const impuestoPorcentaje = cotizacion.taxRate ? Number(cotizacion.taxRate.rate) : 0;

  // Opciones normalizadas (propuesta 004): la 1 viene de las columnas de
  // siempre; las demás, de `alternativas`. Cada una con sus propios totales.
  const alternativas = (cotizacion.alternativas ?? []) as unknown as CotizacionAlternativaInput[];
  const opciones: CotizacionOpcionDTO[] = [
    {
      numero: 1,
      nombre: cotizacion.nombreOpcion1 || 'Opción 1',
      items,
      logistica,
      descripcion: cotizacion.descripcion,
      icono: (cotizacion.icono ?? null) as CotizacionOpcionDTO['icono'],
      totales: calcularTotalesCotizacion(items, logistica, impuestoPorcentaje),
    },
    ...alternativas.map((a, i) => ({
      numero: i + 2,
      nombre: a.nombre || `Opción ${i + 2}`,
      items: a.items,
      logistica: a.logistica ?? [],
      descripcion: a.descripcion ?? '',
      icono: (a.icono ?? null) as CotizacionOpcionDTO['icono'],
      totales: calcularTotalesCotizacion(a.items, a.logistica ?? [], impuestoPorcentaje),
    })),
  ];

  return {
    id: cotizacion.id,
    fecha: cotizacion.fecha.toISOString(),
    asunto: cotizacion.asunto,
    lugar: cotizacion.lugar,
    numeroPersonas: cotizacion.numeroPersonas,
    clienteId: cotizacion.clienteId,
    clienteNombre: cotizacion.clienteNombre,
    clienteIdentificacion: cotizacion.clienteIdentificacion,
    telefono: cotizacion.telefono,
    items,
    logistica,
    taxRateId: cotizacion.taxRateId,
    taxRateNombre: cotizacion.taxRate?.name ?? null,
    descripcion: cotizacion.descripcion,
    condicionesComerciales: cotizacion.condicionesComerciales,
    vendedorId: cotizacion.vendedorId,
    vendedorNombre: cotizacion.vendedorNombre,
    icono: cotizacion.icono as CotizacionInput['icono'],
    negocioId: cotizacion.negocioId,
    negocioEtapa: cotizacion.negocio?.etapa ?? null,
    totales: calcularTotalesCotizacion(items, logistica, impuestoPorcentaje),
    nombreOpcion1: cotizacion.nombreOpcion1,
    alternativas,
    opcionPrincipal: cotizacion.opcionPrincipal,
    opcionElegida: cotizacion.opcionElegida,
    opciones,
    registeredByName: cotizacion.registeredBy.name,
    createdAt: cotizacion.createdAt.toISOString(),
    updatedAt: cotizacion.updatedAt.toISOString(),
  };
}

export async function listCotizaciones() {
  const cotizaciones = await prisma.cotizacion.findMany({
    include: includeRelations,
    orderBy: { createdAt: 'desc' },
  });
  return cotizaciones.map(serialize);
}

export async function getCotizacion(id: string) {
  const cotizacion = await prisma.cotizacion.findUnique({
    where: { id },
    include: includeRelations,
  });
  if (!cotizacion) {
    throw new HttpError(404, 'Cotización no encontrada');
  }
  return serialize(cotizacion);
}

// El cliente y el vendedor de una cotización solo pueden ser los ya
// creados en Clientes y Usuarios — no se escriben libremente (misma
// decisión aplicada al CRM, 2026-09-21).
async function findClienteOrThrow(clienteId: string): Promise<Cliente> {
  const cliente = await prisma.cliente.findUnique({ where: { id: clienteId } });
  if (!cliente || !cliente.active) {
    throw new HttpError(
      404,
      'Cliente no encontrado o inactivo. Créalo primero en el módulo de Clientes.',
    );
  }
  return cliente;
}

async function findVendedorOrThrow(vendedorId: string): Promise<User> {
  const vendedor = await prisma.user.findUnique({ where: { id: vendedorId } });
  if (!vendedor || !vendedor.active) {
    throw new HttpError(404, 'Vendedor no encontrado o inactivo');
  }
  return vendedor;
}

// Las opciones de menú enlazadas en los ítems deben existir (propuesta 001):
// de ellas se arma la venta al ganar el negocio.
async function assertOpcionesMenuExisten(items: CotizacionItemInput[]) {
  const ids = [...new Set(items.map((i) => i.opcionMenuId).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;
  const encontradas = await prisma.opcionMenu.count({ where: { id: { in: ids } } });
  if (encontradas !== ids.length) {
    throw new HttpError(404, 'Una de las opciones de menú elegidas ya no existe. Vuelve a elegirla.');
  }
}

// Todos los ítems de todas las opciones de la cotización (la 1 y las alternativas).
function todosLosItems(input: CotizacionInput): CotizacionItemInput[] {
  return [...input.items, ...input.alternativas.flatMap((a) => a.items)];
}

// Ítems y logística de la opción PRINCIPAL: es la que cuenta como valor del
// negocio en el CRM mientras está "Cotizado".
function opcionPrincipalDe(input: CotizacionInput) {
  if (input.opcionPrincipal === 1) return { items: input.items, logistica: input.logistica };
  const alt = input.alternativas[input.opcionPrincipal - 2];
  return { items: alt.items, logistica: alt.logistica };
}

// Crea la cotización y, en la misma transacción, un Negocio en etapa
// COTIZADO vinculado a ella — así toda cotización queda visible de
// inmediato en el CRM (integración pedida por el negocio, 2026-09-10).
// Desde 2026-09-21 el vendedorId del Negocio es el mismo vendedor
// seleccionado para firmar la cotización (antes era siempre quien la
// registraba en el sistema) — así la trazabilidad del CRM muestra al
// vendedor real, no a quien digitó la cotización.
export async function createCotizacion(input: CotizacionInput, registeredById: string) {
  await assertOpcionesMenuExisten(todosLosItems(input));
  if (input.taxRateId) {
    const taxRate = await prisma.taxRate.findUnique({ where: { id: input.taxRateId } });
    if (!taxRate) {
      throw new HttpError(404, 'Tarifa de impuesto no encontrada');
    }
  }

  const cliente = await findClienteOrThrow(input.clienteId);
  const vendedor = await findVendedorOrThrow(input.vendedorId);

  // El valor del negocio en el CRM es el de la opción PRINCIPAL (propuesta 004).
  const principal = opcionPrincipalDe(input);
  const totales = calcularTotalesCotizacion(
    principal.items,
    principal.logistica,
    0, // el % real se aplica al serializar; aquí solo se necesita el subtotal antes de impuestos
  );

  const cotizacion = await prisma.$transaction(async (tx) => {
    const negocio = await tx.negocio.create({
      data: {
        clienteId: cliente.id,
        clienteNombre: cliente.name,
        clienteIdentificacion: cliente.identificacion,
        telefono: cliente.telefono,
        nombreEvento: input.asunto,
        fechaEvento: new Date(input.fecha),
        valorAntesImpuestos: totales.subtotal,
        vendedorId: vendedor.id,
      },
    });

    return tx.cotizacion.create({
      data: {
        fecha: new Date(input.fecha),
        asunto: input.asunto,
        lugar: input.lugar,
        numeroPersonas: input.numeroPersonas,
        clienteId: cliente.id,
        clienteNombre: cliente.name,
        clienteIdentificacion: cliente.identificacion,
        telefono: cliente.telefono,
        items: input.items,
        logistica: input.logistica,
        taxRateId: input.taxRateId ?? null,
        descripcion: input.descripcion,
        condicionesComerciales: input.condicionesComerciales,
        vendedorId: vendedor.id,
        vendedorNombre: vendedor.name,
        icono: input.icono ?? null,
        nombreOpcion1: input.nombreOpcion1,
        alternativas: input.alternativas as unknown as Prisma.InputJsonValue,
        opcionPrincipal: input.opcionPrincipal,
        negocioId: negocio.id,
        registeredById,
      },
      include: includeRelations,
    });
  });

  return serialize(cotizacion);
}

// Edición de una cotización ya hecha (post-lanzamiento, 2026-10-10).
// - Si su negocio del CRM sigue "Cotizado" (o no tiene negocio), se edita
//   todo y el negocio se sincroniza en la misma transacción (cliente,
//   evento, fecha, valor antes de impuestos y vendedor) — igual que al
//   crearla, para que CRM y cotización no se contradigan.
// - Si el negocio ya fue Ganado o Perdido, solo se edita el DOCUMENTO
//   (fecha, lugar, ítems, descripción, condiciones...): el cliente y el
//   vendedor no se pueden cambiar y el negocio/venta NO se tocan — los
//   cambios de una venta ya ganada se hacen desde el CRM ("editar negocio
//   ganado"), que sí actualiza Ventas y Agenda.
export async function updateCotizacion(id: string, input: CotizacionInput) {
  await assertOpcionesMenuExisten(todosLosItems(input));
  const existing = await prisma.cotizacion.findUnique({
    where: { id },
    include: includeRelations,
  });
  if (!existing) {
    throw new HttpError(404, 'Cotización no encontrada');
  }

  if (input.taxRateId) {
    const taxRate = await prisma.taxRate.findUnique({ where: { id: input.taxRateId } });
    if (!taxRate) {
      throw new HttpError(404, 'Tarifa de impuesto no encontrada');
    }
  }

  // Una vez elegida la opción que aceptó el cliente, no se pueden quitar
  // opciones (cambiaría la posición de la elegida).
  const alternativasActuales = (existing.alternativas ?? []) as unknown as unknown[];
  if (existing.opcionElegida !== null && input.alternativas.length < alternativasActuales.length) {
    throw new HttpError(
      409,
      'Esta cotización ya tiene una opción elegida por el cliente: no se pueden quitar opciones.',
    );
  }

  const etapa = existing.negocio?.etapa ?? null;
  const negocioCerrado = etapa !== null && etapa !== 'COTIZADO';

  if (negocioCerrado) {
    const cambioCliente = existing.clienteId !== null && input.clienteId !== existing.clienteId;
    const cambioVendedor = existing.vendedorId !== null && input.vendedorId !== existing.vendedorId;
    if (cambioCliente || cambioVendedor) {
      throw new HttpError(
        409,
        'Esta cotización ya fue ganada o perdida en el CRM: no se puede cambiar el cliente ni el vendedor.',
      );
    }
  }

  const cliente = negocioCerrado ? null : await findClienteOrThrow(input.clienteId);
  const vendedor = negocioCerrado ? null : await findVendedorOrThrow(input.vendedorId);

  const principal = opcionPrincipalDe(input);
  const totales = calcularTotalesCotizacion(principal.items, principal.logistica, 0);

  const actualizada = await prisma.$transaction(async (tx) => {
    if (cliente && vendedor && existing.negocioId) {
      await tx.negocio.update({
        where: { id: existing.negocioId },
        data: {
          clienteId: cliente.id,
          clienteNombre: cliente.name,
          clienteIdentificacion: cliente.identificacion,
          telefono: cliente.telefono,
          nombreEvento: input.asunto,
          fechaEvento: new Date(input.fecha),
          valorAntesImpuestos: totales.subtotal,
          vendedorId: vendedor.id,
        },
      });
    }

    return tx.cotizacion.update({
      where: { id },
      data: {
        fecha: new Date(input.fecha),
        asunto: input.asunto,
        lugar: input.lugar,
        numeroPersonas: input.numeroPersonas,
        ...(cliente && vendedor
          ? {
              clienteId: cliente.id,
              clienteNombre: cliente.name,
              clienteIdentificacion: cliente.identificacion,
              telefono: cliente.telefono,
              vendedorId: vendedor.id,
              vendedorNombre: vendedor.name,
            }
          : {}),
        items: input.items,
        logistica: input.logistica,
        taxRateId: input.taxRateId ?? null,
        descripcion: input.descripcion,
        condicionesComerciales: input.condicionesComerciales,
        icono: input.icono ?? null,
        nombreOpcion1: input.nombreOpcion1,
        alternativas: input.alternativas as unknown as Prisma.InputJsonValue,
        opcionPrincipal: input.opcionPrincipal,
      },
      include: includeRelations,
    });
  });

  return serialize(actualizada);
}
