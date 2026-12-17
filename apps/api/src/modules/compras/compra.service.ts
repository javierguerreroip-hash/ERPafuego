import type { Prisma } from '@prisma/client';
import type {
  CompraAgregarLineasInput,
  CompraBatchInput,
  FacturaEstadoDTO,
} from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { archivoDeBandeja, marcarGuardada } from './bandeja.service.js';
import { normalizarNumeroFactura, normalizarTexto } from './factura-calculos.js';
import { generaCuentaPorPagar } from '../cartera/cartera.calculations.js';

const includeRelations = {
  articulo: true,
  proveedor: true,
  registeredBy: true,
} satisfies Prisma.CompraInclude;

type CompraWithRelations = Prisma.CompraGetPayload<{ include: typeof includeRelations }>;

function serialize(compra: CompraWithRelations, tieneArchivo = false) {
  return {
    id: compra.id,
    articuloId: compra.articuloId,
    articuloNombre: compra.articulo.name,
    articuloCodigo: compra.articulo.code,
    proveedorId: compra.proveedorId,
    proveedorNombre: compra.proveedor.name,
    fecha: compra.fecha.toISOString(),
    quantity: Number(compra.quantity),
    unit: compra.unit,
    unitPrice: Number(compra.unitPrice),
    totalValue: Number(compra.totalValue),
    facturaNumero: compra.facturaNumero,
    condicionPago: compra.condicionPago,
    fechaVencimiento: compra.fechaVencimiento ? compra.fechaVencimiento.toISOString() : null,
    registeredByName: compra.registeredBy.name,
    tieneArchivo,
    createdAt: compra.createdAt.toISOString(),
  };
}

export async function listCompras(filters: {
  articuloId?: string;
  proveedorId?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const compras = await prisma.compra.findMany({
    where: {
      articuloId: filters.articuloId,
      proveedorId: filters.proveedorId,
      fecha:
        filters.startDate && filters.endDate
          ? { gte: filters.startDate, lte: filters.endDate }
          : undefined,
    },
    include: includeRelations,
    orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
  });

  // Qué facturas tienen su archivo (zip/xml) guardado como respaldo.
  const proveedorIds = [...new Set(compras.map((c) => c.proveedorId))];
  const archivos = proveedorIds.length
    ? await prisma.facturaArchivo.findMany({
        where: { proveedorId: { in: proveedorIds } },
        select: { proveedorId: true, facturaNumero: true },
      })
    : [];
  const conArchivo = new Set(archivos.map((a) => `${a.proveedorId}|${a.facturaNumero}`));
  return compras.map((c) => serialize(c, conArchivo.has(`${c.proveedorId}|${c.facturaNumero}`)));
}

export async function createCompraBatch(
  input: CompraBatchInput,
  registeredById: string,
  // Propuesta 006: al agregar líneas a una factura ya registrada, el número
  // repetido es lo esperado y no se bloquea.
  opciones: { agregarAFacturaExistente?: boolean } = {},
) {
  const proveedor = await prisma.proveedor.findUnique({ where: { id: input.proveedorId } });
  if (!proveedor) {
    throw new HttpError(404, 'Proveedor no encontrado');
  }

  // No se puede repetir un número de factura para el mismo proveedor —
  // evita registrar la misma factura dos veces por error. No aplica entre
  // proveedores distintos (cada uno numera sus facturas de forma
  // independiente). Los varios ítems de ESTA factura (input.items) sí
  // comparten el mismo número entre sí — eso es correcto, es una sola
  // factura con varias líneas.
  // La comparación ignora espacios, guiones y mayúsculas: "FE24364" y
  // "FE 24364" son la misma factura (corregido 2026-12-11: antes se comparaba
  // letra por letra y una factura se podía registrar dos veces).
  const clave = normalizarNumeroFactura(input.facturaNumero);
  const numerosDelProveedor = opciones.agregarAFacturaExistente
    ? []
    : await prisma.compra.findMany({
    where: { proveedorId: input.proveedorId },
    select: { facturaNumero: true },
    distinct: ['facturaNumero'],
  });
  const facturaExistente = numerosDelProveedor.find((c) =>
    clave
      ? normalizarNumeroFactura(c.facturaNumero) === clave
      : c.facturaNumero === input.facturaNumero,
  );
  if (facturaExistente) {
    const escritaComo =
      facturaExistente.facturaNumero === input.facturaNumero
        ? ''
        : ` (escrita como "${facturaExistente.facturaNumero}")`;
    throw new HttpError(
      409,
      `Ya existe una compra registrada con la factura "${input.facturaNumero}"${escritaComo} para este proveedor.`,
    );
  }

  const fecha = new Date(input.fecha);
  const fechaVencimiento =
    input.condicionPago === 'CREDITO' && input.fechaVencimiento
      ? new Date(input.fechaVencimiento)
      : null;

  // Se valida que todos los artículos existan ANTES de abrir la
  // transacción, con una sola consulta (findMany) en vez de un
  // findUnique por ítem — una factura con varios ítems (o el mismo
  // artículo repetido, como puede pasar en una factura real) hacía que
  // la transacción encadenara demasiadas idas y vueltas a la base de
  // datos en serie y superara el límite de tiempo por defecto de Prisma
  // para transacciones interactivas (5s), fallando con un error genérico
  // — detectado 2026-09-28 con una factura de 12 ítems.
  const articuloIds = [...new Set(input.items.map((item) => item.articuloId))];
  const articulos = await prisma.articulo.findMany({ where: { id: { in: articuloIds } } });
  const articulosMap = new Map(articulos.map((a) => [a.id, a]));
  for (const item of input.items) {
    if (!articulosMap.has(item.articuloId)) {
      throw new HttpError(404, `Artículo no encontrado: ${item.articuloId}`);
    }
  }

  // Si la compra viene de la bandeja, el archivo de respaldo se toma de allí.
  const archivo =
    input.archivo ?? (input.bandejaId ? await archivoDeBandeja(input.bandejaId) : undefined);

  const created = await prisma.$transaction(
    async (tx) => {
      const compras = [];
      for (const item of input.items) {
        const articulo = articulosMap.get(item.articuloId)!;
        const totalValue = Math.round(item.quantity * item.unitPrice * 100) / 100;

        const compra = await tx.compra.create({
          data: {
            articuloId: item.articuloId,
            proveedorId: input.proveedorId,
            fecha,
            quantity: item.quantity,
            unit: articulo.unit,
            unitPrice: item.unitPrice,
            totalValue,
            facturaNumero: input.facturaNumero,
            condicionPago: input.condicionPago,
            fechaVencimiento,
            registeredById,
          },
          include: includeRelations,
        });

        await tx.articulo.update({
          where: { id: item.articuloId },
          data: { lastPurchasePrice: item.unitPrice },
        });

        compras.push(compra);
      }

      // Respaldo del archivo de la factura (propuesta 005, etapa 2).
      if (archivo) {
        const nombre = archivo.nombreArchivo;
        const datos = {
          nombreArchivo: nombre,
          mimeType: /\.xml$/i.test(nombre) ? 'application/xml' : 'application/zip',
          tamano: Math.floor((archivo.contenidoBase64.length * 3) / 4),
          contenido: archivo.contenidoBase64,
        };
        await tx.facturaArchivo.upsert({
          where: {
            proveedorId_facturaNumero: {
              proveedorId: input.proveedorId,
              facturaNumero: input.facturaNumero,
            },
          },
          create: { proveedorId: input.proveedorId, facturaNumero: input.facturaNumero, ...datos },
          update: datos,
        });
      }

      // Cartera (Fase 12): una compra a crédito genera automáticamente su
      // Cuenta por Pagar (agrupada por proveedor + número de factura, no
      // por línea) — upsert porque varias compras pueden compartir la
      // misma factura.
      if (generaCuentaPorPagar(input.condicionPago)) {
        await tx.cuentaPorPagar.upsert({
          where: {
            proveedorId_facturaNumero: {
              proveedorId: input.proveedorId,
              facturaNumero: input.facturaNumero,
            },
          },
          update: {},
          create: { proveedorId: input.proveedorId, facturaNumero: input.facturaNumero },
        });
      }

      return compras;
    },
    // 20s en vez de los 5s por defecto — con margen amplio para facturas
    // con muchos ítems (ver comentario arriba).
    { timeout: 20000 },
  );

  await recordarAprendizajes(input);
  // La factura sale de la bandeja (si venía de allí).
  if (input.bandejaId) await marcarGuardada(input.bandejaId);

  return created.map((c) => serialize(c, Boolean(archivo)));
}

// Propuesta 005 (etapa 2): recuerda, por proveedor, el artículo y la
// equivalencia que el usuario confirmó al cargar la factura. Es ayuda para la
// próxima vez: si falla, la compra ya quedó guardada y no se revierte.
async function recordarAprendizajes(input: CompraBatchInput) {
  if (!input.aprendizajes || input.aprendizajes.length === 0) return;
  const porClave = new Map<string, NonNullable<CompraBatchInput['aprendizajes']>[number]>();
  for (const a of input.aprendizajes) {
    porClave.set(normalizarTexto(a.descripcion), a); // si se repite, gana la última
  }
  try {
    for (const [descripcion, a] of porClave) {
      await prisma.facturaAlias.upsert({
        where: { proveedorId_descripcion: { proveedorId: input.proveedorId, descripcion } },
        create: {
          proveedorId: input.proveedorId,
          codigoProveedor: a.codigoProveedor,
          descripcion,
          articuloId: a.articuloId,
          equivalencia: a.equivalencia,
        },
        update: {
          codigoProveedor: a.codigoProveedor,
          articuloId: a.articuloId,
          equivalencia: a.equivalencia,
        },
      });
    }
  } catch (error) {
    console.error('No se pudo recordar el aprendizaje de la factura', error);
  }
}

/**
 * Propuesta 006: agrega líneas a una factura ya registrada, con el encabezado
 * de esa factura (proveedor, número, fecha, condición y vencimiento). No toca
 * las líneas existentes; si es a crédito, su cuenta por pagar crece sola porque
 * se calcula con la suma de las líneas.
 */
export async function agregarLineasAFactura(
  input: CompraAgregarLineasInput,
  registeredById: string,
) {
  const base = await prisma.compra.findFirst({
    where: { proveedorId: input.proveedorId, facturaNumero: input.facturaNumero },
    orderBy: { createdAt: 'asc' },
  });
  if (!base) {
    throw new HttpError(404, 'Esa factura no está registrada: usa "Nueva compra".');
  }
  const created = await createCompraBatch(
    {
      proveedorId: input.proveedorId,
      fecha: base.fecha.toISOString(),
      facturaNumero: base.facturaNumero,
      condicionPago: base.condicionPago,
      fechaVencimiento: base.fechaVencimiento ? base.fechaVencimiento.toISOString() : null,
      items: input.items,
      aprendizajes: input.aprendizajes,
    },
    registeredById,
    { agregarAFacturaExistente: true },
  );
  if (input.bandejaId) await marcarGuardada(input.bandejaId);
  const tieneArchivo =
    (await prisma.facturaArchivo.count({
      where: { proveedorId: input.proveedorId, facturaNumero: base.facturaNumero },
    })) > 0;
  return created.map((c) => ({ ...c, tieneArchivo }));
}

/**
 * Propuesta 006: estado de pago de una factura, para avisar antes de agregarle
 * líneas. Una factura de contado no tiene cuenta por pagar.
 */
export async function getEstadoFactura(
  proveedorId: string,
  facturaNumero: string,
): Promise<FacturaEstadoDTO> {
  const compras = await prisma.compra.findMany({ where: { proveedorId, facturaNumero } });
  if (compras.length === 0) throw new HttpError(404, 'Factura no encontrada');
  const valorFactura = Math.round(compras.reduce((s, c) => s + Number(c.totalValue), 0) * 100) / 100;
  const cuenta = await prisma.cuentaPorPagar.findUnique({
    where: { proveedorId_facturaNumero: { proveedorId, facturaNumero } },
    include: { abonos: true },
  });
  if (!cuenta) {
    return { esCredito: false, valorFactura, abonado: 0, saldoPendiente: 0, pagada: false };
  }
  const abonado = Math.round(cuenta.abonos.reduce((s, a) => s + Number(a.valor), 0) * 100) / 100;
  const saldoPendiente = Math.max(0, Math.round((valorFactura - abonado) * 100) / 100);
  return { esCredito: true, valorFactura, abonado, saldoPendiente, pagada: saldoPendiente <= 0 };
}

/** Archivo de respaldo de una factura (zip/xml) para descargarlo. */
export async function getFacturaArchivo(proveedorId: string, facturaNumero: string) {
  const archivo = await prisma.facturaArchivo.findUnique({
    where: { proveedorId_facturaNumero: { proveedorId, facturaNumero } },
  });
  if (!archivo) throw new HttpError(404, 'Esta factura no tiene archivo guardado.');
  return {
    nombreArchivo: archivo.nombreArchivo,
    mimeType: archivo.mimeType,
    contenidoBase64: archivo.contenido,
  };
}

// Borrado real de una compra — pedido por el negocio para poder corregir
// compras de prueba/mal digitadas (solo Administrador, ver
// compra.routes.ts). Recalcula el "último precio de compra" del
// artículo tomando la compra más reciente que quede (o $0 si no queda
// ninguna) y, si era a crédito y era la última compra de esa factura,
// limpia la Cuenta por Pagar asociada — mismo criterio que ya se usó
// manualmente por SQL para corregir las compras de un proveedor.
export async function deleteCompra(id: string) {
  const compra = await prisma.compra.findUnique({ where: { id } });
  if (!compra) {
    throw new HttpError(404, 'Compra no encontrada');
  }

  if (generaCuentaPorPagar(compra.condicionPago)) {
    const otrasCompras = await prisma.compra.count({
      where: {
        proveedorId: compra.proveedorId,
        facturaNumero: compra.facturaNumero,
        id: { not: id },
      },
    });
    if (otrasCompras === 0) {
      const cxp = await prisma.cuentaPorPagar.findUnique({
        where: {
          proveedorId_facturaNumero: {
            proveedorId: compra.proveedorId,
            facturaNumero: compra.facturaNumero,
          },
        },
      });
      if (cxp) {
        const abonos = await prisma.abono.count({ where: { cuentaPorPagarId: cxp.id } });
        if (abonos > 0) {
          throw new HttpError(
            409,
            'No se puede eliminar: la factura de este proveedor ya tiene abonos/pagos registrados en Cartera.',
          );
        }
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.compra.delete({ where: { id } });

    const ultimaRestante = await tx.compra.findFirst({
      where: { articuloId: compra.articuloId },
      orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
    });
    await tx.articulo.update({
      where: { id: compra.articuloId },
      data: { lastPurchasePrice: ultimaRestante ? ultimaRestante.unitPrice : 0 },
    });

    if (generaCuentaPorPagar(compra.condicionPago)) {
      const quedanCompras = await tx.compra.count({
        where: { proveedorId: compra.proveedorId, facturaNumero: compra.facturaNumero },
      });
      if (quedanCompras === 0) {
        await tx.cuentaPorPagar.deleteMany({
          where: { proveedorId: compra.proveedorId, facturaNumero: compra.facturaNumero },
        });
      }
    }

    // Si era la última línea de la factura, su archivo de respaldo ya no hace falta.
    const quedan = await tx.compra.count({
      where: { proveedorId: compra.proveedorId, facturaNumero: compra.facturaNumero },
    });
    if (quedan === 0) {
      await tx.facturaArchivo.deleteMany({
        where: { proveedorId: compra.proveedorId, facturaNumero: compra.facturaNumero },
      });
    }
  });
}
