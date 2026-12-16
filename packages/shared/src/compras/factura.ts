import { z } from 'zod';
import type { CondicionPago } from './compra.js';

// Propuesta 005 (etapa 1): leer la factura electrónica (XML de la DIAN, sola
// o dentro del .zip tal como llega del correo) y devolver un BORRADOR de
// compra para que el usuario lo revise. Nada se guarda aquí: el guardado
// sigue siendo el de Compras (compraBatchSchema).

export const facturaLeerSchema = z.object({
  nombreArchivo: z.string().min(1).max(260),
  // Contenido del archivo (.zip o .xml) en base64.
  contenidoBase64: z.string().min(1, 'El archivo está vacío').max(8_000_000),
});

export type FacturaLeerInput = z.infer<typeof facturaLeerSchema>;

// Recalcula cantidad y precio de UNA línea cuando el usuario cambia el
// artículo del borrador (la unidad del artículo manda).
export const facturaConvertirSchema = z.object({
  articuloId: z.string().min(1),
  descripcion: z.string().max(500),
  cantidadFactura: z.number().positive(),
  codigoUnidadFactura: z.string().max(20).default(''),
  costoLinea: z.number().nonnegative(),
  // Proveedor elegido en el borrador: si tiene marcada "sus facturas traen la
  // cantidad en kg", el recálculo la aplica igual que al armar el borrador.
  proveedorId: z.string().optional(),
});

export type FacturaConvertirInput = z.infer<typeof facturaConvertirSchema>;

export interface FacturaConversionDTO {
  articuloUnidad: string;
  // null cuando falta información (ej. no se sabe cuánto pesa cada unidad).
  cantidad: number | null;
  precioUnitario: number | null;
  ultimoPrecio: number | null;
  alertas: string[];
  requiereConfirmacion: boolean;
}

export interface FacturaLineaBorradorDTO {
  descripcion: string;
  codigoProveedor: string;
  cantidadFactura: number;
  // Código de unidad que trae el XML (informativo: no es confiable).
  codigoUnidadFactura: string;
  // Valor de la línea con descuentos aplicados e impuestos incluidos.
  costoLinea: number;
  // Línea creada por el sistema para impuestos que la factura no asigna a
  // ninguna línea (ej. impuesto a la bolsa plástica).
  esImpuestoSinLinea: boolean;
  // Artículo SUGERIDO por parecido de nombre; el usuario confirma.
  articuloId: string | null;
  articuloNombre: string | null;
  articuloUnidad: string | null;
  // El artículo viene de compras anteriores de este proveedor (no es una
  // sugerencia por parecido de nombre).
  recordado: boolean;
  // Propuesta 006: el artículo de esta línea ya está en la factura registrada
  // (se desmarca para no repetirlo al agregar las líneas que faltan).
  yaEnFactura: boolean;
  // Equivalencia recordada (unidades del artículo por unidad de la factura).
  equivalencia: number | null;
  cantidad: number | null;
  precioUnitario: number | null;
  ultimoPrecio: number | null;
  alertas: string[];
  requiereConfirmacion: boolean;
}

export interface FacturaBorradorDTO {
  nombreArchivo: string;
  numero: string;
  fecha: string;
  condicionPago: CondicionPago;
  fechaVencimiento: string | null;
  proveedorNombre: string;
  proveedorNit: string;
  // null cuando el NIT no está en Proveedores.
  proveedorId: string | null;
  yaRegistrada: boolean;
  // Propuesta 006: datos de la factura ya registrada (null si no existe), para
  // agregarle las líneas que faltan con su mismo encabezado.
  // Artículos que ya tiene la factura registrada (para avisar si se repite uno).
  articulosEnFactura: string[];
  facturaRegistrada: {
    facturaNumero: string;
    fecha: string;
    condicionPago: CondicionPago;
    fechaVencimiento: string | null;
  } | null;
  totalFactura: number;
  sumaLineas: number;
  lineas: FacturaLineaBorradorDTO[];
  alertas: string[];
}

// Propuesta 005 (etapa 3): bandeja de facturas pendientes.
export type BandejaResultado = 'AGREGADA' | 'YA_EN_BANDEJA' | 'YA_REGISTRADA';

export interface BandejaItemDTO {
  id: string;
  nombreArchivo: string;
  facturaNumero: string;
  proveedorNombre: string;
  proveedorNit: string;
  // El proveedor ya existe en el ERP (si no, hay que crearlo al revisar).
  proveedorRegistrado: boolean;
  fecha: string;
  total: number;
  origen: 'MANUAL' | 'SCRIPT';
  createdAt: string;
}

export interface BandejaAgregarResultadoDTO {
  resultado: BandejaResultado;
  // Datos de la factura, para mostrarlos aunque no se haya guardado.
  facturaNumero: string;
  proveedorNombre: string;
  item: BandejaItemDTO | null;
}
