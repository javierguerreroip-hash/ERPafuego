import { z } from 'zod';

// Módulo 2 — Registro de compras (docs/spec_erp_afuego.md).
// Cada compra se registra "ítem por ítem", pero varios ítems pueden
// compartir una misma factura de proveedor. Por eso el formulario captura
// un encabezado de factura (proveedor, fecha, número, condición de pago,
// vencimiento) una sola vez y una lista de ítems (artículo, cantidad,
// precio unitario) — el backend crea un registro de Compra por cada ítem,
// todos con los mismos datos de factura, dentro de una única transacción.
export const CONDICIONES_PAGO = ['CONTADO', 'CREDITO'] as const;

export type CondicionPago = (typeof CONDICIONES_PAGO)[number];

export const CONDICION_PAGO_LABELS: Record<CondicionPago, string> = {
  CONTADO: 'Contado',
  CREDITO: 'Crédito',
};

export const compraItemSchema = z.object({
  articuloId: z.string().min(1, 'Selecciona un artículo'),
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
  unitPrice: z.number().nonnegative('El precio unitario no puede ser negativo'),
});

export type CompraItemInput = z.infer<typeof compraItemSchema>;

// Propuesta 005 (etapa 2): lo que el usuario confirmó al cargar una factura
// electrónica y que el sistema recuerda por proveedor.
export const compraAprendizajeSchema = z.object({
  codigoProveedor: z.string().max(100).default(''),
  // Texto de la línea tal como viene en la factura.
  descripcion: z.string().min(1).max(500),
  articuloId: z.string().min(1),
  // Cantidad en la unidad del artículo por cada unidad de la factura; null si
  // la conversión automática estaba bien.
  equivalencia: z.number().positive().nullable().default(null),
});

export type CompraAprendizajeInput = z.infer<typeof compraAprendizajeSchema>;

// Archivo de la factura (.zip o .xml) que se guarda como respaldo.
export const compraArchivoSchema = z.object({
  nombreArchivo: z.string().min(1).max(260),
  contenidoBase64: z.string().min(1).max(8_000_000),
});

export const compraBatchSchema = z
  .object({
    proveedorId: z.string().min(1, 'Selecciona un proveedor'),
    fecha: z.string().min(1, 'La fecha es requerida'),
    facturaNumero: z.string().min(1, 'El número de factura es requerido').max(100),
    condicionPago: z.enum(CONDICIONES_PAGO),
    fechaVencimiento: z.string().nullable().optional(),
    items: z.array(compraItemSchema).min(1, 'Agrega al menos un ítem'),
    aprendizajes: z.array(compraAprendizajeSchema).max(300).optional(),
    archivo: compraArchivoSchema.optional(),
    // Propuesta 005 (etapa 3): si la compra viene de la bandeja, el archivo se
    // toma de allí y la factura queda marcada como guardada.
    bandejaId: z.string().optional(),
  })
  .refine((data) => data.condicionPago !== 'CREDITO' || Boolean(data.fechaVencimiento), {
    message: 'La fecha de vencimiento es requerida cuando la condición de pago es a crédito',
    path: ['fechaVencimiento'],
  });

export type CompraBatchInput = z.infer<typeof compraBatchSchema>;

// Propuesta 006: agregar líneas a una factura YA registrada. El encabezado
// (fecha, condición de pago, vencimiento) no se envía: se toma de la factura.
export const compraAgregarLineasSchema = z.object({
  proveedorId: z.string().min(1, 'Selecciona un proveedor'),
  // Número de factura exactamente como está registrado.
  facturaNumero: z.string().min(1, 'El número de factura es requerido').max(100),
  items: z.array(compraItemSchema).min(1, 'Agrega al menos un ítem'),
  aprendizajes: z.array(compraAprendizajeSchema).max(300).optional(),
  bandejaId: z.string().optional(),
});

// Propuesta 006: estado de pago de una factura (para avisar antes de agregarle líneas).
export interface FacturaEstadoDTO {
  esCredito: boolean;
  valorFactura: number;
  abonado: number;
  saldoPendiente: number;
  // A crédito y sin saldo pendiente (ya estaba pagada).
  pagada: boolean;
}

export type CompraAgregarLineasInput = z.infer<typeof compraAgregarLineasSchema>;

export interface CompraDTO {
  id: string;
  articuloId: string;
  articuloNombre: string;
  articuloCodigo: string;
  proveedorId: string;
  proveedorNombre: string;
  fecha: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalValue: number;
  facturaNumero: string;
  condicionPago: CondicionPago;
  fechaVencimiento: string | null;
  registeredByName: string;
  // true si la factura tiene su archivo (zip/xml) guardado como respaldo.
  tieneArchivo: boolean;
  createdAt: string;
}
