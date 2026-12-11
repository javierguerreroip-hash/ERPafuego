import type {
  BandejaAgregarResultadoDTO,
  BandejaItemDTO,
  FacturaBorradorDTO,
  FacturaLeerInput,
} from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import { nitCoincide, normalizarNumeroFactura } from './factura-calculos.js';
import {
  FacturaError,
  extraerFactura,
  obtenerXmlDelArchivo,
  type FacturaLeida,
} from './factura-electronica.js';
import { leerFacturaElectronica } from './factura.service.js';

// Propuesta 005 (etapa 3): bandeja de facturas pendientes. Las facturas
// electrónicas (zip/xml) se cargan varias a la vez (o las envía el Apps Script)
// y esperan aquí hasta que alguien las revisa y las convierte en compra. La
// bandeja guarda el archivo; el borrador se arma al abrirla, así usa siempre lo
// último que el sistema recuerda.

type Origen = 'MANUAL' | 'SCRIPT';

function serialize(
  f: {
    id: string;
    nombreArchivo: string;
    facturaNumero: string;
    proveedorNombre: string;
    proveedorNit: string;
    fecha: Date;
    total: unknown;
    origen: string;
    createdAt: Date;
  },
  proveedorRegistrado: boolean,
): BandejaItemDTO {
  return {
    id: f.id,
    nombreArchivo: f.nombreArchivo,
    facturaNumero: f.facturaNumero,
    proveedorNombre: f.proveedorNombre,
    proveedorNit: f.proveedorNit,
    proveedorRegistrado,
    fecha: f.fecha.toISOString(),
    total: Number(f.total),
    origen: f.origen === 'SCRIPT' ? 'SCRIPT' : 'MANUAL',
    createdAt: f.createdAt.toISOString(),
  };
}

/** Pone una factura en la bandeja. No toca Compras. */
export async function agregarABandeja(
  input: FacturaLeerInput,
  origen: Origen = 'MANUAL',
): Promise<BandejaAgregarResultadoDTO> {
  let leida: FacturaLeida;
  try {
    const buffer = Buffer.from(input.contenidoBase64, 'base64');
    leida = extraerFactura(obtenerXmlDelArchivo(buffer));
  } catch (error) {
    if (error instanceof FacturaError) throw new HttpError(422, error.message);
    throw error;
  }
  if (leida.tipo === 'NOTA_CREDITO') {
    throw new HttpError(
      422,
      'Es una nota crédito. Por ahora solo se cargan facturas de compra.',
    );
  }

  const proveedores = await prisma.proveedor.findMany();
  const proveedor = proveedores.find((p) => nitCoincide(p.identificacion, leida.proveedorNit));
  const clave = normalizarNumeroFactura(leida.numero);
  const base = {
    facturaNumero: leida.numero,
    proveedorNombre: leida.proveedorNombre,
  };

  // ¿Ya está registrada como compra? (se compara sin espacios ni guiones)
  if (proveedor) {
    const registrados = await prisma.compra.findMany({
      where: { proveedorId: proveedor.id },
      select: { facturaNumero: true },
      distinct: ['facturaNumero'],
    });
    if (registrados.some((c) => normalizarNumeroFactura(c.facturaNumero) === clave)) {
      return { resultado: 'YA_REGISTRADA', ...base, item: null };
    }
  }

  const nombre = input.nombreArchivo;
  const datos = {
    nombreArchivo: nombre,
    mimeType: /\.xml$/i.test(nombre) ? 'application/xml' : 'application/zip',
    contenido: input.contenidoBase64,
    facturaNumero: leida.numero,
    proveedorNombre: leida.proveedorNombre,
    fecha: new Date(leida.fecha),
    total: leida.totalFactura,
    estado: 'PENDIENTE',
    origen,
  };

  const existente = await prisma.facturaPendiente.findUnique({
    where: { proveedorNit_claveFactura: { proveedorNit: leida.proveedorNit, claveFactura: clave } },
  });
  if (existente && existente.estado === 'PENDIENTE') {
    return { resultado: 'YA_EN_BANDEJA', ...base, item: serialize(existente, Boolean(proveedor)) };
  }

  // Si estaba descartada, o guardada y la compra se borró después, se reactiva.
  const guardada = existente
    ? await prisma.facturaPendiente.update({ where: { id: existente.id }, data: datos })
    : await prisma.facturaPendiente.create({
        data: { ...datos, proveedorNit: leida.proveedorNit, claveFactura: clave },
      });
  return { resultado: 'AGREGADA', ...base, item: serialize(guardada, Boolean(proveedor)) };
}

/** Facturas esperando revisión (sin el contenido del archivo). */
export async function listarBandeja(): Promise<BandejaItemDTO[]> {
  const [pendientes, proveedores] = await Promise.all([
    prisma.facturaPendiente.findMany({
      where: { estado: 'PENDIENTE' },
      select: {
        id: true,
        nombreArchivo: true,
        facturaNumero: true,
        proveedorNombre: true,
        proveedorNit: true,
        fecha: true,
        total: true,
        origen: true,
        createdAt: true,
      },
      orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.proveedor.findMany({ select: { identificacion: true } }),
  ]);
  return pendientes.map((f) =>
    serialize(
      f,
      proveedores.some((p) => nitCoincide(p.identificacion, f.proveedorNit)),
    ),
  );
}

/** Arma el borrador de una factura de la bandeja (igual que "Cargar factura"). */
export async function borradorDeBandeja(id: string): Promise<FacturaBorradorDTO> {
  const f = await prisma.facturaPendiente.findUnique({ where: { id } });
  if (!f || f.estado !== 'PENDIENTE') {
    throw new HttpError(404, 'Esa factura ya no está en la bandeja.');
  }
  return leerFacturaElectronica({ nombreArchivo: f.nombreArchivo, contenidoBase64: f.contenido });
}

/** Archivo de una factura de la bandeja, para guardarlo como respaldo de la compra. */
export async function archivoDeBandeja(id: string) {
  const f = await prisma.facturaPendiente.findUnique({ where: { id } });
  if (!f || f.estado !== 'PENDIENTE' || !f.contenido) {
    throw new HttpError(404, 'Esa factura ya no está en la bandeja.');
  }
  return { nombreArchivo: f.nombreArchivo, contenidoBase64: f.contenido };
}

/** La compra ya se guardó: la factura sale de la bandeja y se libera el archivo. */
export async function marcarGuardada(id: string) {
  await prisma.facturaPendiente.updateMany({
    where: { id },
    data: { estado: 'GUARDADA', contenido: '' },
  });
}

/** El usuario no quiere esta factura (no es de compra, es un duplicado…). */
export async function descartar(id: string) {
  const r = await prisma.facturaPendiente.updateMany({
    where: { id, estado: 'PENDIENTE' },
    data: { estado: 'DESCARTADA', contenido: '' },
  });
  if (r.count === 0) throw new HttpError(404, 'Esa factura ya no está en la bandeja.');
}
