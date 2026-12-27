import { z } from 'zod';

// Módulo 3 — Ventas y costos por evento (docs/spec_erp_afuego.md).
// "Valor antes de impuestos" siempre se digita manualmente (confirmado con
// el negocio: las cotizaciones reales se negocian, no siguen el precio de
// lista de la opción de menú de forma estricta). "Valor después de
// impuestos" se calcula a partir de la tasa de impuesto seleccionada
// (parámetro configurable). La utilidad operacional se calcula sobre el
// valor ANTES de impuestos (el IVA/impoconsumo cobrado no es ingreso real
// de la empresa).
// Opciones de menú de la venta (post-lanzamiento, 2026-10-27): un evento
// puede llevar varias, cada una con su propio número de personas/unidades.
// La primera es la opción "principal".
export const eventoOpcionSchema = z.object({
  opcionMenuId: z.string().min(1, 'Selecciona una opción de menú'),
  numeroPersonas: z.number().int().positive('Las personas de cada opción deben ser mayor a 0'),
});

export type EventoOpcionInput = z.infer<typeof eventoOpcionSchema>;

export const eventoSchema = z.object({
  fecha: z.string().min(1, 'La fecha es requerida'),
  clienteId: z.string().min(1, 'Selecciona un cliente'),
  opciones: z
    .array(eventoOpcionSchema)
    .min(1, 'Agrega al menos una opción de menú')
    .refine((ops) => new Set(ops.map((o) => o.opcionMenuId)).size === ops.length, {
      message: 'Hay una opción de menú repetida',
    }),
  numeroPersonas: z.number().int().positive('El número de personas debe ser mayor a 0'),
  valorAntesImpuestos: z.number().nonnegative('El valor no puede ser negativo'),
  taxRateId: z.string().nullable().optional(),
  vendedorId: z.string().min(1, 'Selecciona un vendedor'),
});

export type EventoInput = z.infer<typeof eventoSchema>;

export interface EventoOpcionDTO {
  opcionMenuId: string;
  opcionMenuNombre: string;
  numeroPersonas: number;
}

export interface EventoDTO {
  id: string;
  fecha: string;
  clienteId: string;
  clienteNombre: string;
  // Opción principal (la primera) y, en opcionMenuNombre, los nombres de
  // TODAS las opciones unidos con " + " para mostrarlos en tablas.
  opcionMenuId: string;
  opcionMenuNombre: string;
  opciones: EventoOpcionDTO[];
  numeroPersonas: number;
  valorAntesImpuestos: number;
  valorDespuesImpuestos: number;
  taxRateId: string | null;
  taxRateNombre: string | null;
  // Consumo separado desde adentro del precio (ficha 03).
  consumoIncluido: boolean;
  // Null solo en eventos creados antes de exigir vendedorId
  // (2026-09-22) que aún no se han editado.
  vendedorId: string | null;
  vendedorNombre: string | null;
  // Propuesta 001 · entrega 3: true si la venta nació de un negocio del CRM;
  // sus datos comerciales (cliente, fecha, valor, opciones, personas,
  // impuesto, vendedor) solo se editan desde el CRM.
  tieneNegocio: boolean;
  // Cotización de la que nació la venta (null en ventas sin cotización). Con
  // versión 2 o más, valorOriginal es el total de la versión 1.
  cotizacion: { version: number; valorOriginal: number | null } | null;
  costoTotal: number;
  costoTotalPorcentaje: number;
  utilidadOperacional: number;
  utilidadOperacionalPorcentaje: number;
  registeredByName: string;
  createdAt: string;
}

export const eventoConsumoSchema = z.object({
  articuloId: z.string().min(1, 'Selecciona un artículo'),
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
});

export type EventoConsumoInput = z.infer<typeof eventoConsumoSchema>;

export const eventoConsumoUpdateSchema = z.object({
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
});

export type EventoConsumoUpdateInput = z.infer<typeof eventoConsumoUpdateSchema>;

export interface EventoConsumoDTO {
  id: string;
  eventoId: string;
  articuloId: string;
  articuloNombre: string;
  articuloCodigo: string;
  quantity: number;
  unit: string;
  unitCost: number;
  subtotal: number;
  createdAt: string;
}

export interface EventoDetailDTO extends EventoDTO {
  consumos: EventoConsumoDTO[];
}

// Ranking de opciones de menú vendidas (post-lanzamiento, 2026-09-11):
// cuántas veces se vendió cada opción del catálogo (un evento = una
// unidad vendida) y a cuántas personas atendió, en el período elegido.
export interface RankingOpcionDTO {
  opcionMenuId: string;
  opcionMenuNombre: string;
  unidadesVendidas: number;
  personasAtendidas: number;
}

export interface RankingOpcionesReporteDTO {
  start: string;
  end: string;
  totalPersonasAtendidas: number;
  ranking: RankingOpcionDTO[];
}

// Adjuntos de la venta (post-lanzamiento, 2026-10-05): el detalle de lo
// que el vendedor vendió, para que Logística lo consulte desde la Agenda.
// Mismo mecanismo y mismo límite que los adjuntos de Cliente (base64
// dentro del JSON, guardado en la base de datos).
export const EVENTO_ARCHIVO_MAX_SIZE_BYTES = 3 * 1024 * 1024;

export const eventoArchivoUploadSchema = z.object({
  nombreArchivo: z.string().min(1, 'El nombre del archivo es requerido').max(255),
  mimeType: z.string().min(1, 'El tipo de archivo es requerido').max(150),
  contenidoBase64: z.string().min(1, 'El archivo está vacío'),
});

export type EventoArchivoUploadInput = z.infer<typeof eventoArchivoUploadSchema>;

export interface EventoArchivoDTO {
  id: string;
  eventoId: string;
  nombreArchivo: string;
  mimeType: string;
  size: number;
  uploadedByName: string;
  createdAt: string;
}

export interface EventoArchivoContenidoDTO extends EventoArchivoDTO {
  contenidoBase64: string;
}
