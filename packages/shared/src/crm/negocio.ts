import { z } from 'zod';

// Módulo — CRM de Ventas (docs/spec_erp_afuego.md). El cliente de un
// negocio se selecciona entre los ya creados en el Módulo 1 (Clientes) —
// no se puede escribir uno nuevo desde el CRM (decisión 2026-09-21, para
// evitar duplicados/errores de digitación). clienteNombre/
// clienteIdentificacion/telefono en el DTO son una copia tomada del
// Cliente al crear/editar el negocio (se recalculan si cambias el
// cliente seleccionado).
export const ETAPAS_NEGOCIO = ['COTIZADO', 'GANADO', 'PERDIDO'] as const;

export type EtapaNegocio = (typeof ETAPAS_NEGOCIO)[number];

export const ETAPA_NEGOCIO_LABELS: Record<EtapaNegocio, string> = {
  COTIZADO: 'Cotizado',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
};

export const negocioSchema = z.object({
  clienteId: z.string().min(1, 'Selecciona un cliente'),
  nombreEvento: z.string().min(1, 'Describe el evento').max(200),
  fechaEvento: z.string().min(1, 'La fecha del evento es requerida'),
  valorAntesImpuestos: z.number().nonnegative('El valor no puede ser negativo'),
  vendedorId: z.string().min(1, 'Selecciona un vendedor'),
});

export type NegocioInput = z.infer<typeof negocioSchema>;

export interface NegocioOpcionDTO {
  opcionMenuId: string;
  opcionMenuNombre: string;
  // Personas o unidades de esta opción (como en la cotización).
  numeroPersonas: number;
}

export interface NegocioDTO {
  id: string;
  // Null solo en negocios creados antes de exigir clienteId
  // (2026-09-21) que aún no se han editado — todo negocio nuevo lo trae.
  clienteId: string | null;
  clienteNombre: string;
  clienteIdentificacion: string;
  telefono: string;
  nombreEvento: string;
  fechaEvento: string;
  valorAntesImpuestos: number;
  vendedorId: string;
  etapa: EtapaNegocio;
  eventoId: string | null;
  vendedorNombre: string;
  // Solo tienen valor cuando el negocio está Ganado (vienen de la Venta y
  // la Agenda vinculadas) — null en Cotizado/Perdido.
  numeroPersonas: number | null;
  // Propuesta 001 · entrega 3: solo con valor cuando el negocio está Ganado
  // (vienen de la Venta): opciones de menú con su cantidad e impuesto.
  opciones: NegocioOpcionDTO[];
  taxRateId: string | null;
  horaServicio: string | null;
  direccion: string | null;
  // Dirección registrada del cliente (sugerencia para la dirección del evento).
  clienteDireccion: string;
  createdAt: string;
  updatedAt: string;
}

// Edición de un negocio ya Ganado: por cambios que pide el cliente
// después de aprobar (cambia el número de invitados, el valor, la
// fecha, la hora o el lugar). Actualiza a la vez el Negocio, la Venta
// (Evento del Módulo 3) y la Agenda operativa — igual que "ganar" un
// negocio actualiza varios módulos en una sola transacción.
// Propuesta 001 · entrega 3 (2026-11-23): también se editan desde aquí las
// opciones de menú, el impuesto y el vendedor — el CRM es el único lugar
// donde se cambian los datos comerciales de una venta ganada. Los tres campos
// son opcionales (si no vienen, no se tocan).
export const negocioGanadoOpcionSchema = z.object({
  opcionMenuId: z.string().min(1, 'Selecciona una opción de menú'),
  numeroPersonas: z.number().int().positive('La cantidad de cada opción debe ser mayor a 0'),
});

export const negocioGanadoUpdateSchema = z.object({
  valorAntesImpuestos: z.number().nonnegative('El valor no puede ser negativo'),
  numeroPersonas: z.number().int().positive('El número de personas debe ser mayor a 0'),
  opciones: z
    .array(negocioGanadoOpcionSchema)
    .min(1, 'Deja al menos una opción de menú')
    .refine((ops) => new Set(ops.map((o) => o.opcionMenuId)).size === ops.length, {
      message: 'No repitas la misma opción de menú',
    })
    .optional(),
  taxRateId: z.string().nullable().optional(),
  vendedorId: z.string().min(1).optional(),
  fechaEvento: z.string().min(1, 'La fecha del evento es requerida'),
  horaServicio: z.string().max(20).default(''),
  direccion: z.string().max(300).default(''),
});

export type NegocioGanadoUpdateInput = z.infer<typeof negocioGanadoUpdateSchema>;

// Propuesta 003 · etapa 3: en un negocio ganado que nació de una cotización, el
// CRM solo cambia datos operativos; lo comercial se modifica en la cotización.
export const negocioOperativoSchema = z.object({
  horaServicio: z.string().max(20).default(''),
  direccion: z.string().max(300).default(''),
});

export type NegocioOperativoInput = z.infer<typeof negocioOperativoSchema>;

// Vendedores disponibles para asignar en el CRM: usuarios activos con rol
// Administrador o Ventas (Operación y Cocina/Nómina no venden).
export interface VendedorDisponibleDTO {
  id: string;
  name: string;
}

// Resumen del CRM por período (post-lanzamiento, 2026-09-11): valor y
// cantidad de negocios por etapa (Cotizado/Ganado/Perdido) — cubre "todo
// lo cotizado" — y la eficiencia comercial (Ganado ÷ total cotizado).
export interface CrmResumenEtapaDTO {
  etapa: EtapaNegocio;
  cantidad: number;
  valor: number;
}

export interface CrmResumenDTO {
  start: string;
  end: string;
  porEtapa: CrmResumenEtapaDTO[];
  totalCotizado: number;
  totalGanado: number;
  eficiencia: number;
}

// Datos que faltan para poder crear el Evento del Módulo 3 al ganar un
// negocio — el CRM no los captura (ver decisión documentada en el README).
// Propuesta 001 · entrega 2 (2026-11-23): "Ganar" ya no pregunta nada cuando el
// negocio nació de una cotización: opciones de menú, personas e impuesto salen
// de ella. Estos datos solo se envían como RESPALDO, para negocios históricos
// sin cotización (o sin opción de menú reconocible).
export const ganarNegocioSchema = z
  .object({
    opcionMenuId: z.string().min(1, 'Selecciona una opción de menú').optional(),
    numeroPersonas: z.number().int().positive('El número de personas debe ser mayor a 0').optional(),
    taxRateId: z.string().nullable().optional(),
    // Propuesta 004 · etapa 3: con varias opciones en la cotización, cuál aceptó
    // el cliente (1 = Opción 1…).
    opcionElegida: z.number().int().min(1).max(5).optional(),
  })
  .refine((d) => !d.opcionMenuId || d.numeroPersonas !== undefined, {
    message: 'El número de personas es requerido',
    path: ['numeroPersonas'],
  });

export type GanarNegocioInput = z.infer<typeof ganarNegocioSchema>;
