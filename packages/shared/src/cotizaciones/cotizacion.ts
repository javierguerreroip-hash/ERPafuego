import { z } from 'zod';
import type { EtapaNegocio } from '../crm/negocio.js';

// Módulo — Cotizaciones (post-lanzamiento, 2026-09-10). Genera el
// documento comercial exportable a PDF con el diseño de la plantilla de
// A Fuego, e integra con el CRM (Fase 10): al guardar una cotización se
// crea automáticamente un Negocio en etapa COTIZADO. Desde 2026-09-21,
// el cliente y el vendedor se seleccionan entre los ya creados en
// Clientes y Usuarios (mismos vendedores que el CRM) — ya no son texto
// libre ni una lista fija (ver decisión en el README).

// Ilustraciones esquemáticas (blanco y negro, sin fondo) que se pueden
// mostrar en el PDF de la cotización — mismo estilo que la plantilla de
// referencia. Los archivos viven en apps/web/public/cotizacion-icons/.
export const COTIZACION_ICONOS = [
  'costillas',
  'hamburguesa',
  'paella',
  'canapes',
  'sandwich',
  'desayuno',
  'mexicano',
  'asado',
] as const;

export type CotizacionIcono = (typeof COTIZACION_ICONOS)[number];

export const COTIZACION_ICONO_LABELS: Record<CotizacionIcono, string> = {
  costillas: 'Costillas',
  hamburguesa: 'Hamburguesa',
  paella: 'Paella',
  canapes: 'Canapés',
  sandwich: 'Sándwich',
  desayuno: 'Desayuno',
  mexicano: 'Mexicano',
  asado: 'Plato fuerte asado',
};

// Texto por defecto tomado literalmente de la plantilla de referencia —
// editable en el formulario, no fijo en el código.
export const COTIZACION_CONDICIONES_DEFAULT =
  'Forma de pago: 50% de anticipo y 50% el día del evento.\n' +
  'El servicio se realiza en menaje biodegradable.\n' +
  'Consignar a la cuenta de ahorros Bancolombia No. 43600001941, a nombre de Afuego Eventos S.A.S. - NIT 901530094-4.';

export const cotizacionLineaSchema = z.object({
  descripcion: z.string().min(1, 'La descripción es requerida').max(500),
  cantidad: z.number().positive('La cantidad debe ser mayor a 0'),
  valorUnitario: z.number().nonnegative('El valor unitario no puede ser negativo'),
});

export type CotizacionLineaInput = z.infer<typeof cotizacionLineaSchema>;

// Propuesta 003 (decisión 2): los descuentos se escriben como una línea de
// logística cuya descripción empieza por "Descuento", con valor negativo.
// Cualquier otra línea sigue sin admitir valores negativos.
export function esLineaDescuento(descripcion: string): boolean {
  return descripcion.trim().toLowerCase().startsWith('descuento');
}

export const cotizacionLogisticaSchema = cotizacionLineaSchema
  .extend({ valorUnitario: z.number() })
  .superRefine((linea, ctx) => {
    if (linea.valorUnitario < 0 && !esLineaDescuento(linea.descripcion)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['valorUnitario'],
        message: 'El valor unitario no puede ser negativo (solo las líneas "Descuento" lo admiten)',
      });
    }
  });

// Ítem de menú (propuesta 001, 2026-11-23): además de la descripción, guarda
// QUÉ opción de menú es (su identificador) para que al ganar el negocio la
// venta y la agenda se armen solas, sin volver a preguntar. La cantidad es
// editable (personas o unidades, según el menú). Cotizaciones anteriores no
// lo tienen (opcional) y se enlazan por nombre al editarlas.
export const cotizacionItemSchema = cotizacionLineaSchema.extend({
  opcionMenuId: z.string().min(1).nullable().optional(),
});

export type CotizacionItemInput = z.infer<typeof cotizacionItemSchema>;

// Propuesta 004 (2026-12-06): una cotización puede traer de 1 a 5 OPCIONES para
// el mismo evento. La Opción 1 sigue en los campos de siempre (items,
// logistica, descripcion, icono); las opciones 2 a 5 van en `alternativas`.
export const COTIZACION_MAX_OPCIONES = 5;

// Ítems de menú de una opción: al menos uno y al menos uno enlazado a una
// opción de menú (propuesta 001).
const cotizacionItemsSchema = z
  .array(cotizacionItemSchema)
  .min(1, 'Agrega al menos un ítem')
  .refine((items) => items.some((i) => Boolean(i.opcionMenuId)), {
    message: 'Elige al menos una opción de menú en los ítems',
  });

export const cotizacionAlternativaSchema = z.object({
  nombre: z.string().max(80).default(''),
  items: cotizacionItemsSchema,
  logistica: z.array(cotizacionLogisticaSchema).default([]),
  descripcion: z.string().max(10000).default(''),
  icono: z.enum(COTIZACION_ICONOS).nullable().optional(),
});

export type CotizacionAlternativaInput = z.infer<typeof cotizacionAlternativaSchema>;

export const cotizacionSchema = z.object({
  fecha: z.string().min(1, 'La fecha es requerida'),
  asunto: z.string().min(1, 'El asunto es requerido').max(200),
  lugar: z.string().min(1, 'El lugar es requerido').max(200),
  numeroPersonas: z.number().int().positive('El número de invitados debe ser mayor a 0'),
  clienteId: z.string().min(1, 'Selecciona un cliente'),
  items: cotizacionItemsSchema,
  logistica: z.array(cotizacionLogisticaSchema).default([]),
  taxRateId: z.string().nullable().optional(),
  // Bloque "DESCRIPCIÓN" del PDF: se precarga con la descripción de las
  // opciones de menú elegidas (editable).
  descripcion: z.string().max(10000, 'La descripción es demasiado larga (máximo 10.000 caracteres)').default(''),
  condicionesComerciales: z.string().max(2000).default(COTIZACION_CONDICIONES_DEFAULT),
  vendedorId: z.string().min(1, 'Selecciona un vendedor'),
  icono: z.enum(COTIZACION_ICONOS).nullable().optional(),
  // Nombre de la Opción 1 (vacío = "Opción 1"), opciones 2 a 5 y cuál cuenta
  // como principal para el CRM mientras el negocio está "Cotizado".
  nombreOpcion1: z.string().max(80).default(''),
  alternativas: z
    .array(cotizacionAlternativaSchema)
    .max(COTIZACION_MAX_OPCIONES - 1, `Máximo ${COTIZACION_MAX_OPCIONES} opciones por cotización`)
    .default([]),
  opcionPrincipal: z.number().int().min(1).max(COTIZACION_MAX_OPCIONES).default(1),
}).superRefine((d, ctx) => {
  if (d.opcionPrincipal > 1 + d.alternativas.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['opcionPrincipal'],
      message: 'La opción principal elegida no existe',
    });
  }
});

export type CotizacionInput = z.infer<typeof cotizacionSchema>;

export interface CotizacionTotales {
  subtotalItems: number;
  subtotalLogistica: number;
  subtotal: number;
  impuestoValor: number;
  impuestoPorcentaje: number;
  total: number;
}

// Una opción de la cotización ya normalizada (la 1 viene de los campos de
// siempre; las demás, de `alternativas`) con sus propios totales.
export interface CotizacionOpcionDTO {
  numero: number;
  nombre: string;
  items: CotizacionItemInput[];
  logistica: CotizacionLineaInput[];
  descripcion: string;
  icono: CotizacionIcono | null;
  totales: CotizacionTotales;
}

export interface CotizacionDTO {
  id: string;
  fecha: string;
  asunto: string;
  lugar: string;
  numeroPersonas: number;
  // Null solo en cotizaciones creadas antes de exigir clienteId/vendedorId
  // (2026-09-21) — toda cotización nueva los trae.
  clienteId: string | null;
  clienteNombre: string;
  clienteIdentificacion: string;
  telefono: string;
  items: CotizacionItemInput[];
  logistica: CotizacionLineaInput[];
  taxRateId: string | null;
  taxRateNombre: string | null;
  descripcion: string;
  condicionesComerciales: string;
  vendedorId: string | null;
  vendedorNombre: string;
  icono: CotizacionIcono | null;
  // Totales de la Opción 1 (los campos items/logistica son los de la Opción 1).
  totales: CotizacionTotales;
  nombreOpcion1: string;
  alternativas: CotizacionAlternativaInput[];
  opcionPrincipal: number;
  // Opción que aceptó el cliente al ganar el negocio (null = aún sin elegir o
  // cotización de una sola opción).
  opcionElegida: number | null;
  // Propuesta 003: número de la versión vigente (1 = la original; sube con cada
  // modificación de la cotización ya vendida).
  version: number;
  // Total antes de impuestos de la versión 1; null si nunca se modificó después de vender.
  valorOriginal: number | null;
  // TODAS las opciones normalizadas, en orden, con sus totales.
  opciones: CotizacionOpcionDTO[];
  negocioId: string | null;
  // Etapa del negocio del CRM ligado a la cotización (null si no tiene).
  negocioEtapa: EtapaNegocio | null;
  registeredByName: string;
  createdAt: string;
  updatedAt: string;
}

// Propuesta 003 (2026-12-14): modificar una cotización ya vendida. El motivo
// es obligatorio. Con varias opciones solo cambia la opción vendida; las demás
// quedan congeladas (el servidor conserva las que ya había).
export const cotizacionModificarSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, 'Escribe el motivo del cambio (mínimo 5 letras)')
    .max(500, 'El motivo es demasiado largo (máximo 500 caracteres)'),
  cotizacion: cotizacionSchema,
});

export type CotizacionModificarInput = z.infer<typeof cotizacionModificarSchema>;

export type CotizacionCambioTipo = 'AGREGADO' | 'QUITADO' | 'MODIFICADO';
export type CotizacionCambioSeccion = 'MENU' | 'LOGISTICA' | 'GENERAL';

// Una diferencia entre dos versiones: qué línea o dato, y cómo era / cómo quedó.
export interface CotizacionCambioDTO {
  tipo: CotizacionCambioTipo;
  seccion: CotizacionCambioSeccion;
  descripcion: string;
  antes: string | null;
  despues: string | null;
}

export interface CotizacionVersionDTO {
  id: string;
  numero: number;
  motivo: string;
  // true = la v1 se reconstruyó al primer cambio (la cotización ya estaba vendida).
  reconstruida: boolean;
  // Valor antes de impuestos de la opción vendida. totalAntes es null en la v1.
  totalAntes: number | null;
  totalDespues: number;
  cambios: CotizacionCambioDTO[];
  // Opción vendida cuando se guardó esta versión (null = cotización de una opción).
  opcionElegida: number | null;
  // Copia completa del documento tal como quedó en esta versión.
  cotizacion: CotizacionDTO;
  creadaPorNombre: string;
  createdAt: string;
}
