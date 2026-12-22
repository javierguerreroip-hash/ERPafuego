import { z } from 'zod';

// Pantalla de Impuestos (ficha 09): proyección por bimestre en el Régimen Simple.

export const BIMESTRE_LABELS = ['Ene–feb', 'Mar–abr', 'May–jun', 'Jul–ago', 'Sep–oct', 'Nov–dic'] as const;

const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida');

export const parametrosImpuestosSchema = z.object({
  uvt: z.number().positive('La UVT debe ser mayor a 0'),
  icaPorMil: z.number().min(0).max(30, 'El ICA se escribe en "por mil" (ej. 11,5)'),
  // Tramos por ingresos del bimestre en UVT. hastaUvt null = sin tope.
  tramos: z
    .array(z.object({ hastaUvt: z.number().positive().nullable(), tarifa: z.number().min(0).max(0.5) }))
    .min(1),
  // Fecha límite de cada uno de los 6 bimestres.
  fechas: z.array(fechaIso).length(6),
  nota: z.string().max(600).default(''),
});
export type ParametrosImpuestosInput = z.infer<typeof parametrosImpuestosSchema>;

export const pagoImpuestoSchema = z.object({
  fecha: fechaIso,
  valor: z.number().positive('El valor pagado debe ser mayor a 0'),
});
export type PagoImpuestoInput = z.infer<typeof pagoImpuestoSchema>;

export interface LiquidacionImpuestosDTO {
  ingresos: number;
  iva: number;
  ipo: number;
  // Parte del IPO que va incluida en el precio de ventas sin impuesto.
  ipoIncluido: number;
  otros: number;
  tarifaSimple: number;
  // SIMPLE total (incluye ICA).
  simple: number;
  ica: number;
  simpleSinIca: number;
  total: number;
}

export interface VentaImpuestoDTO {
  eventoId: string;
  fecha: string;
  clienteNombre: string;
  base: number;
  impuestoNombre: string | null;
  impuesto: number;
  porRealizar: boolean;
  // Venta sin impuesto: consumo que va dentro de su precio al facturarla.
  consumoIncluido: number;
}

export interface BimestreImpuestosDTO {
  bimestre: number; // 1 a 6
  fechaLimite: string;
  porPagar: LiquidacionImpuestosDTO;
  proyectado: LiquidacionImpuestosDTO;
  ventasSinImpuesto: number;
  ventas: VentaImpuestoDTO[];
  pago: { fecha: string; valor: number; registradoPor: string } | null;
}

export interface ReporteImpuestosDTO {
  anio: number;
  hoy: string;
  parametros: ParametrosImpuestosInput | null;
  bimestres: BimestreImpuestosDTO[];
}
