import type {
  FacturaBorradorDTO,
  FacturaConversionDTO,
  FacturaConvertirInput,
  FacturaLeerInput,
} from '@erp-afuego/shared';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../middleware/error.middleware.js';
import {
  alertasDeFactura,
  armarLineas,
  convertirLinea,
  marcarLineasYaEnFactura,
  nitCoincide,
  normalizarNumeroFactura,
} from './factura-calculos.js';
import {
  FacturaError,
  extraerFactura,
  obtenerXmlDelArchivo,
  type FacturaLeida,
} from './factura-electronica.js';

// Propuesta 005 (etapa 1): lee la factura electrónica y devuelve un BORRADOR.
// No guarda nada; el guardado es el de Compras (createCompraBatch).

export async function leerFacturaElectronica(input: FacturaLeerInput): Promise<FacturaBorradorDTO> {
  let factura: FacturaLeida;
  try {
    const buffer = Buffer.from(input.contenidoBase64, 'base64');
    factura = extraerFactura(obtenerXmlDelArchivo(buffer));
  } catch (error) {
    if (error instanceof FacturaError) throw new HttpError(422, error.message);
    throw error;
  }

  if (factura.tipo === 'NOTA_CREDITO') {
    throw new HttpError(
      422,
      'Este archivo es una nota crédito. Por ahora solo se cargan facturas de compra.',
    );
  }

  const [proveedores, articulos] = await Promise.all([
    prisma.proveedor.findMany(),
    prisma.articulo.findMany({ where: { active: true } }),
  ]);

  const proveedor = proveedores.find((p) => nitCoincide(p.identificacion, factura.proveedorNit));
  // Se compara sin espacios ni guiones: "FE24364" y "FE 24364" son la misma factura.
  const claveFactura = normalizarNumeroFactura(factura.numero);
  // Propuesta 006: líneas ya registradas de esta factura (para ofrecer agregar
  // solo las que faltan).
  const comprasDeLaFactura = proveedor
    ? (
        await prisma.compra.findMany({
          where: { proveedorId: proveedor.id },
          select: {
            facturaNumero: true,
            articuloId: true,
            fecha: true,
            condicionPago: true,
            fechaVencimiento: true,
          },
          orderBy: { createdAt: 'asc' },
        })
      ).filter((c) => normalizarNumeroFactura(c.facturaNumero) === claveFactura)
    : [];
  const yaRegistrada = comprasDeLaFactura.length > 0;
  const primera = comprasDeLaFactura[0];
  const facturaRegistrada = primera
    ? {
        facturaNumero: primera.facturaNumero,
        fecha: primera.fecha.toISOString(),
        condicionPago: primera.condicionPago,
        fechaVencimiento: primera.fechaVencimiento
          ? primera.fechaVencimiento.toISOString()
          : null,
      }
    : null;

  // Memoria (etapa 2): lo que ya se confirmó antes para este proveedor.
  const aliasesGuardados = proveedor
    ? await prisma.facturaAlias.findMany({ where: { proveedorId: proveedor.id } })
    : [];

  const lineas = armarLineas(
    factura,
    articulos.map((a) => ({
      id: a.id,
      name: a.name,
      unit: a.unit,
      lastPurchasePrice: Number(a.lastPurchasePrice),
    })),
    aliasesGuardados.map((a) => ({
      codigoProveedor: a.codigoProveedor,
      descripcion: a.descripcion,
      articuloId: a.articuloId,
      equivalencia: a.equivalencia === null ? null : Number(a.equivalencia),
    })),
    { cantidadesEnKg: proveedor?.cantidadesEnKg ?? false },
  );

  // Se desmarcan las líneas cuyo artículo ya está en la factura registrada.
  const yaEnFactura = marcarLineasYaEnFactura(
    lineas.map((l) => (l.articulo ? l.articulo.id : null)),
    comprasDeLaFactura.map((c) => c.articuloId),
  );

  const alertas = alertasDeFactura(factura, new Date());
  if (yaRegistrada) {
    alertas.unshift(
      `La factura ${factura.numero} de este proveedor ya está registrada en Compras: no se puede guardar otra vez. Solo puedes agregarle las líneas que falten.`,
    );
  }
  if (!proveedor) {
    alertas.push(
      `El proveedor ${factura.proveedorNombre} (NIT ${factura.proveedorNit}) no está registrado: créalo para continuar.`,
    );
  }

  return {
    nombreArchivo: input.nombreArchivo,
    numero: factura.numero,
    fecha: factura.fecha,
    condicionPago: factura.contado ? 'CONTADO' : 'CREDITO',
    fechaVencimiento: factura.contado ? null : factura.fechaVencimiento,
    proveedorNombre: factura.proveedorNombre,
    proveedorNit: factura.proveedorNit,
    proveedorId: proveedor ? proveedor.id : null,
    yaRegistrada,
    articulosEnFactura: [...new Set(comprasDeLaFactura.map((c) => c.articuloId))],
    facturaRegistrada,
    totalFactura: factura.totalFactura,
    sumaLineas: factura.sumaLineas,
    alertas,
    lineas: lineas.map((l, i) => ({
      yaEnFactura: yaEnFactura[i],
      descripcion: l.descripcion,
      codigoProveedor: l.codigoProveedor,
      cantidadFactura: l.cantidadFactura,
      codigoUnidadFactura: l.codigoUnidadFactura,
      costoLinea: l.costoLinea,
      esImpuestoSinLinea: l.esImpuestoSinLinea,
      articuloId: l.articulo ? l.articulo.id : null,
      articuloNombre: l.articulo ? l.articulo.name : null,
      articuloUnidad: l.articulo ? l.articulo.unit : null,
      recordado: l.recordado,
      equivalencia: l.equivalencia,
      cantidad: l.conversion ? l.conversion.cantidad : null,
      precioUnitario: l.conversion ? l.conversion.precioUnitario : null,
      ultimoPrecio: l.articulo && l.articulo.lastPurchasePrice > 0 ? l.articulo.lastPurchasePrice : null,
      alertas: l.conversion ? l.conversion.alertas : [],
      requiereConfirmacion: l.conversion ? l.conversion.requiereConfirmacion : true,
    })),
  };
}

/** Recalcula cantidad y precio de una línea cuando el usuario cambia el artículo. */
export async function convertirLineaDeFactura(
  input: FacturaConvertirInput,
): Promise<FacturaConversionDTO> {
  const articulo = await prisma.articulo.findUnique({ where: { id: input.articuloId } });
  if (!articulo) throw new HttpError(404, 'Artículo no encontrado');
  const ultimoPrecio = Number(articulo.lastPurchasePrice);
  // Misma regla que al armar el borrador: el proveedor puede facturar la
  // cantidad en kg aunque la unidad diga "unidad".
  const proveedor = input.proveedorId
    ? await prisma.proveedor.findUnique({ where: { id: input.proveedorId } })
    : null;
  const conversion = convertirLinea({
    costoLinea: input.costoLinea,
    cantidadFactura: input.cantidadFactura,
    codigoUnidadFactura: input.codigoUnidadFactura,
    descripcion: input.descripcion,
    unidadArticulo: articulo.unit,
    ultimoPrecio,
    cantidadesEnKg: proveedor?.cantidadesEnKg ?? false,
  });
  return {
    articuloUnidad: articulo.unit,
    cantidad: conversion.cantidad,
    precioUnitario: conversion.precioUnitario,
    ultimoPrecio: ultimoPrecio > 0 ? ultimoPrecio : null,
    alertas: conversion.alertas,
    requiereConfirmacion: conversion.requiereConfirmacion,
  };
}
