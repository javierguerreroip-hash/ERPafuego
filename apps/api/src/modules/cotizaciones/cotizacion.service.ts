import { valoresConImpuestoIncluido } from '../eventos/evento.calculations.js';
import type { Cliente, Cotizacion, Prisma, TaxRate, User } from '@prisma/client';
import type {
  CotizacionAlternativaInput,
  CotizacionCambioDTO,
  CotizacionDTO,
  CotizacionInput,
  CotizacionItemInput,
  CotizacionModificarInput,
  CotizacionOpcionDTO,
  CotizacionLineaInput,
  CotizacionVersionDTO,
  EtapaNegocio,
} from '@erp-afuego/shared';
import { compararCotizaciones } from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { hoyColombia } from '../cartera/cartera.calculations.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { registrarCambio } from '../auditoria/auditoria.service.js';
import { datosVentaDeCotizacion } from '../crm/negocio.service.js';
import { calcularValorDespuesImpuestos } from '../eventos/evento.calculations.js';
import { calcularTotalesCotizacion } from './cotizacion.calculations.js';

type CotizacionWithRelations = Cotizacion & {
  taxRate: TaxRate | null;
  registeredBy: Pick<User, 'name'>;
  negocio: { etapa: EtapaNegocio } | null;
  versiones: { totalDespues: Prisma.Decimal }[];
};

const includeRelations = {
  taxRate: true,
  registeredBy: { select: { name: true } },
  negocio: { select: { etapa: true } },
  // La versión 1 guarda el valor original (etiqueta "Cotización vN (original $X)").
  versiones: { select: { totalDespues: true }, orderBy: { numero: 'asc' }, take: 1 },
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
    version: cotizacion.version,
    valorOriginal:
      cotizacion.version > 1 && cotizacion.versiones[0] ? Number(cotizacion.versiones[0].totalDespues) : null,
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

  // Propuesta 003: una cotización ya vendida no se edita directamente (el
  // negocio, la venta y la agenda quedarían desactualizados y sin historial).
  if (existing.negocio?.etapa === 'GANADO') {
    throw new HttpError(
      409,
      'Esta cotización ya fue vendida: usa "Modificar cotización vendida". Así queda el historial de versiones y se actualizan el CRM, la venta y la agenda.',
    );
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

// ---------------------------------------------------------------------------
// Propuesta 003 (2026-12-14) — modificar una cotización ya vendida.
// ---------------------------------------------------------------------------

interface OpcionEditable {
  nombre: string;
  items: CotizacionItemInput[];
  logistica: CotizacionLineaInput[];
  descripcion: string;
  icono: CotizacionAlternativaInput['icono'];
}

// Los datos de UNA opción dentro de lo que envía la pantalla (la 1 viene de los
// campos de siempre; las demás, de `alternativas`).
function opcionDeInput(input: CotizacionInput, numero: number): OpcionEditable | null {
  if (numero === 1) {
    return {
      nombre: input.nombreOpcion1,
      items: input.items,
      logistica: input.logistica,
      descripcion: input.descripcion,
      icono: input.icono ?? null,
    };
  }
  const alt = input.alternativas[numero - 2];
  if (!alt) return null;
  return {
    nombre: alt.nombre,
    items: alt.items,
    logistica: alt.logistica,
    descripcion: alt.descripcion,
    icono: alt.icono ?? null,
  };
}

// Crea una versión nueva de una cotización ya vendida (negocio "Ganado") y, en
// UNA sola transacción, actualiza el negocio (valor y fecha), la venta (valor,
// opciones de menú, personas, impuesto y fecha) y deja el historial de la
// versión: copia completa del documento, motivo, quién y qué cambió. La agenda
// toma fecha y opciones de la venta, y Cartera, Dashboard y Estado de
// Resultados leen el valor de la venta en vivo: no necesitan tocarse aparte.
// Los consumos, costos, abonos y anticipo NO se tocan.
//
// Reglas (propuesta 003): el motivo es obligatorio; cliente y vendedor no
// cambian; con varias opciones solo se modifica la opción vendida (las demás
// quedan congeladas como historial); si el evento ya pasó o el nuevo valor
// queda por debajo de lo ya pagado, solo lo hace el Administrador.
export async function modificarCotizacionVendida(
  id: string,
  entrada: CotizacionModificarInput,
  usuario: { id: string; role: string },
) {
  const { motivo, cotizacion: input } = entrada;

  const existing = await prisma.cotizacion.findUnique({ where: { id }, include: includeRelations });
  if (!existing) {
    throw new HttpError(404, 'Cotización no encontrada');
  }
  if (!existing.negocioId || existing.negocio?.etapa !== 'GANADO') {
    throw new HttpError(
      409,
      'Solo se modifica así una cotización ya vendida (negocio Ganado). Las demás se editan normalmente.',
    );
  }
  const negocioId = existing.negocioId;
  const negocio = await prisma.negocio.findUnique({ where: { id: negocioId } });
  if (!negocio?.eventoId) {
    throw new HttpError(409, 'El negocio de esta cotización no tiene una venta asociada.');
  }
  const evento = await prisma.evento.findUnique({
    where: { id: negocio.eventoId },
    include: { agenda: true, abonos: { where: { anuladoAt: null } } },
  });
  if (!evento) {
    throw new HttpError(404, 'La venta asociada a esta cotización no existe');
  }

  const clienteCambia = existing.clienteId !== null && input.clienteId !== existing.clienteId;
  const vendedorCambia = existing.vendedorId !== null && input.vendedorId !== existing.vendedorId;
  if (clienteCambia || vendedorCambia) {
    throw new HttpError(409, 'El cliente y el vendedor no se pueden cambiar en una cotización vendida.');
  }

  // Opción vendida: la que aceptó el cliente (o la única).
  const alternativasActuales = (existing.alternativas ?? []) as unknown as CotizacionAlternativaInput[];
  const totalOpciones = 1 + alternativasActuales.length;
  const numeroOpcion = totalOpciones > 1 ? (existing.opcionElegida ?? existing.opcionPrincipal) : 1;
  const nueva = opcionDeInput(input, numeroOpcion);
  if (!nueva) {
    throw new HttpError(422, 'La opción vendida no viene en la cotización enviada.');
  }
  await assertOpcionesMenuExisten(nueva.items);

  const impuestos = await prisma.taxRate.findMany({ select: { id: true, name: true, rate: true } });
  const impuesto = input.taxRateId ? impuestos.find((t) => t.id === input.taxRateId) : undefined;
  if (input.taxRateId && !impuesto) {
    throw new HttpError(404, 'Tarifa de impuesto no encontrada');
  }

  const documentoAntes = serialize(existing);
  const opcionAntes = documentoAntes.opciones[numeroOpcion - 1];
  const subtotalAntes = opcionAntes.totales.subtotal;
  const subtotalNuevo = calcularTotalesCotizacion(nueva.items, nueva.logistica, 0).subtotal;
  if (subtotalNuevo <= 0) {
    throw new HttpError(422, 'El total de la cotización debe ser mayor a 0.');
  }
  const valorDespuesNuevo = impuesto
    ? calcularValorDespuesImpuestos(subtotalNuevo, Number(impuesto.rate))
    : subtotalNuevo;

  // Controles: evento pasado o abonos por encima del nuevo valor → solo Administrador.
  const pagado =
    Number(evento.agenda?.anticipo ?? 0) + evento.abonos.reduce((suma, a) => suma + Number(a.valor), 0);
  // "Hoy" de Colombia: un evento de hoy no cuenta como pasado desde las 7 p. m.
  const ahora = hoyColombia();
  const inicioHoy = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()));
  const fechaPasada = evento.fecha < inicioHoy;
  const sobrepago = pagado - valorDespuesNuevo > 0.005;
  if (usuario.role !== 'ADMINISTRADOR' && (fechaPasada || sobrepago)) {
    throw new HttpError(
      403,
      fechaPasada
        ? 'El evento ya pasó: solo el Administrador puede modificar su cotización.'
        : 'El nuevo valor queda por debajo de lo ya pagado por el cliente: solo el Administrador puede hacer este cambio.',
    );
  }

  // Qué cambió (se guarda con la versión y se muestra en el historial).
  const nombreImpuesto = (taxId: string | null) =>
    taxId ? (impuestos.find((t) => t.id === taxId)?.name ?? 'Otro impuesto') : 'Sin impuesto';
  const cambios: CotizacionCambioDTO[] = compararCotizaciones(
    {
      fecha: documentoAntes.fecha,
      numeroPersonas: documentoAntes.numeroPersonas,
      lugar: documentoAntes.lugar,
      taxRateId: documentoAntes.taxRateId,
      items: opcionAntes.items,
      logistica: opcionAntes.logistica,
    },
    {
      fecha: input.fecha,
      numeroPersonas: input.numeroPersonas,
      lugar: input.lugar,
      taxRateId: input.taxRateId ?? null,
      items: nueva.items,
      logistica: nueva.logistica,
    },
    nombreImpuesto,
  );
  const textosCambian =
    nueva.descripcion !== opcionAntes.descripcion ||
    nueva.nombre.trim() !== (opcionAntes.nombre === `Opción ${numeroOpcion}` ? '' : opcionAntes.nombre.trim()) ||
    (nueva.icono ?? null) !== opcionAntes.icono ||
    input.condicionesComerciales !== existing.condicionesComerciales ||
    input.asunto !== existing.asunto;
  if (cambios.length === 0 && !textosCambian) {
    throw new HttpError(409, 'No hay cambios para guardar.');
  }
  if (textosCambian) {
    cambios.push({
      tipo: 'MODIFICADO',
      seccion: 'GENERAL',
      descripcion: 'Textos del documento (asunto, descripción, condiciones, nombre o ilustración)',
      antes: null,
      despues: null,
    });
  }

  // Columnas nuevas: la opción 1 vive en las columnas de siempre; las demás en `alternativas`.
  const jsonDe = (valor: unknown) => valor as unknown as Prisma.InputJsonValue;
  const alternativasNuevas = alternativasActuales.map((a, i) =>
    i === numeroOpcion - 2
      ? {
          nombre: nueva.nombre,
          items: nueva.items,
          logistica: nueva.logistica,
          descripcion: nueva.descripcion,
          icono: nueva.icono,
        }
      : a,
  );

  // La venta se rearma con la versión nueva (misma regla que al ganar el negocio).
  const datosVenta = await datosVentaDeCotizacion(
    {
      items: (numeroOpcion === 1 ? nueva.items : existing.items) as unknown as Prisma.JsonValue,
      logistica: (numeroOpcion === 1 ? nueva.logistica : existing.logistica) as unknown as Prisma.JsonValue,
      alternativas: (numeroOpcion === 1 ? alternativasActuales : alternativasNuevas) as unknown as Prisma.JsonValue,
      opcionPrincipal: existing.opcionPrincipal,
      numeroPersonas: input.numeroPersonas,
      taxRateId: input.taxRateId ?? null,
      lugar: input.lugar,
    },
    numeroOpcion,
  );
  if (!datosVenta) {
    throw new HttpError(422, 'Ningún ítem es una opción de menú reconocible: elige al menos una en los ítems.');
  }

  const numeroNuevo = existing.version + 1;
  const eventoId = evento.id;
  // Venta facturada con consumo incluido (ficha 03): si la nueva versión no
  // trae impuesto, el total es el de la cotización y el consumo se separa de ahí.
  const incluido =
    evento.consumoIncluido && !impuesto && evento.taxRateId
      ? await prisma.taxRate.findUnique({ where: { id: evento.taxRateId } })
      : null;
  const valoresVenta = incluido
    ? { ...valoresConImpuestoIncluido(subtotalNuevo, Number(incluido.rate)), taxRateId: incluido.id, consumoIncluido: true }
    : {
        valorAntesImpuestos: subtotalNuevo,
        valorDespuesImpuestos: valorDespuesNuevo,
        taxRateId: input.taxRateId ?? null,
        consumoIncluido: false,
      };
  const actualizada = await prisma.$transaction(async (tx) => {
    // La cotización ya estaba vendida antes de existir las versiones: la v1 se
    // reconstruye con lo que había justo antes del primer cambio.
    const versionesPrevias = await tx.cotizacionVersion.count({ where: { cotizacionId: id } });
    if (versionesPrevias === 0) {
      await tx.cotizacionVersion.create({
        data: {
          cotizacionId: id,
          numero: existing.version,
          motivo: 'Versión original (al ganar el negocio)',
          reconstruida: true,
          snapshot: jsonDe(documentoAntes),
          totalAntes: null,
          totalDespues: subtotalAntes,
          cambios: [],
          creadaPorId: existing.registeredById,
        },
      });
    }

    const guardada = await tx.cotizacion.update({
      where: { id },
      data: {
        fecha: new Date(input.fecha),
        asunto: input.asunto,
        lugar: input.lugar,
        numeroPersonas: input.numeroPersonas,
        taxRateId: input.taxRateId ?? null,
        condicionesComerciales: input.condicionesComerciales,
        ...(numeroOpcion === 1
          ? {
              items: jsonDe(nueva.items),
              logistica: jsonDe(nueva.logistica),
              descripcion: nueva.descripcion,
              icono: nueva.icono ?? null,
              nombreOpcion1: nueva.nombre,
            }
          : { alternativas: jsonDe(alternativasNuevas) }),
        version: numeroNuevo,
      },
      include: includeRelations,
    });

    await tx.negocio.update({
      where: { id: negocioId },
      data: {
        nombreEvento: input.asunto,
        fechaEvento: new Date(input.fecha),
        valorAntesImpuestos: valoresVenta.valorAntesImpuestos,
      },
    });

    await tx.evento.update({
      where: { id: eventoId },
      data: {
        fecha: new Date(input.fecha),
        numeroPersonas: datosVenta.numeroPersonas,
        ...valoresVenta,
        // La primera opción es la principal (Evento.opcionMenuId).
        opcionMenuId: datosVenta.opciones[0].opcionMenuId,
        opciones: { deleteMany: {}, create: datosVenta.opciones },
      },
    });

    await tx.cotizacionVersion.create({
      data: {
        cotizacionId: id,
        numero: numeroNuevo,
        motivo,
        reconstruida: false,
        snapshot: jsonDe(serialize(guardada)),
        totalAntes: subtotalAntes,
        totalDespues: subtotalNuevo,
        cambios: jsonDe(cambios),
        creadaPorId: usuario.id,
      },
    });

    return guardada;
  });

  await registrarCambio({
    modelo: 'Cotizacion',
    registroId: id,
    registroNombre: existing.asunto,
    accion: 'UPDATE',
    detalle: {
      version: numeroNuevo,
      motivo,
      valorAntes: subtotalAntes,
      valorDespues: subtotalNuevo,
      cambios: cambios.length,
    },
    userId: usuario.id,
  });

  return serialize(actualizada);
}

// Historial de versiones de una cotización (la más reciente primero). Vacío si
// nunca se modificó después de vender.
export async function listVersiones(cotizacionId: string): Promise<CotizacionVersionDTO[]> {
  const existe = await prisma.cotizacion.findUnique({ where: { id: cotizacionId }, select: { id: true } });
  if (!existe) {
    throw new HttpError(404, 'Cotización no encontrada');
  }
  const versiones = await prisma.cotizacionVersion.findMany({
    where: { cotizacionId },
    orderBy: { numero: 'desc' },
    include: { creadaPor: { select: { name: true } } },
  });
  return versiones.map((v) => {
    const documento = v.snapshot as unknown as CotizacionDTO;
    return {
      id: v.id,
      numero: v.numero,
      motivo: v.motivo,
      reconstruida: v.reconstruida,
      totalAntes: v.totalAntes === null ? null : Number(v.totalAntes),
      totalDespues: Number(v.totalDespues),
      cambios: v.cambios as unknown as CotizacionCambioDTO[],
      opcionElegida: documento.opcionElegida,
      cotizacion: documento,
      creadaPorNombre: v.creadaPor.name,
      createdAt: v.createdAt.toISOString(),
    };
  });
}
