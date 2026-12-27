import { z } from 'zod';
import type { CondicionPago } from '../compras/compra.js';

// Módulo — Cartera: Cuentas por Cobrar (CxC) y por Pagar (CxP)
// (docs/spec_erp_afuego.md). Estado siempre se calcula, nunca se edita
// manualmente.
export const ESTADOS_CARTERA = ['PENDIENTE', 'PAGADA', 'VENCIDA'] as const;

export type EstadoCartera = (typeof ESTADOS_CARTERA)[number];

export const ESTADO_CARTERA_LABELS: Record<EstadoCartera, string> = {
  PENDIENTE: 'Pendiente',
  PAGADA: 'Pagada',
  VENCIDA: 'Vencida',
};

// Propuesta 008: tipo de un pago de cliente.
export const TIPOS_PAGO = ['ANTICIPO', 'ABONO', 'PAGO_TOTAL'] as const;

export type TipoPagoCliente = (typeof TIPOS_PAGO)[number];

export const TIPO_PAGO_LABELS: Record<TipoPagoCliente, string> = {
  ANTICIPO: 'Anticipo',
  ABONO: 'Abono',
  PAGO_TOTAL: 'Pago total',
};

// Solo cuentan los pagos no anulados.
export function sumarPagosVigentes(pagos: { valor: number; anulado: boolean }[]): number {
  return Math.round(pagos.reduce((s, p) => (p.anulado ? s : s + p.valor), 0) * 100) / 100;
}

// Un "Pago total" tiene que ser exactamente el saldo que falta.
export function errorDePago(tipo: TipoPagoCliente, valor: number, saldo: number): string | null {
  if (tipo === 'PAGO_TOTAL' && Math.abs(valor - saldo) > 0.01) {
    return 'Un "Pago total" debe ser igual al saldo pendiente. Si es otro valor, márcalo como Abono o Anticipo.';
  }
  return null;
}

export const anularPagoSchema = z.object({
  motivo: z.string().trim().min(5, 'Escribe el motivo (mínimo 5 letras)').max(300),
});

export const abonoSchema = z.object({
  tipoPago: z.enum(TIPOS_PAGO).optional(),
  valor: z.number().positive('El abono debe ser mayor a 0'),
  fecha: z.string().min(1, 'La fecha es requerida'),
});

export type AbonoInput = z.infer<typeof abonoSchema>;

export interface AbonoDTO {
  id: string;
  valor: number;
  fecha: string;
  registeredByName: string;
  createdAt: string;
  tipoPago: TipoPagoCliente;
  // null si el pago está vigente.
  anulacion: { motivo: string; porNombre: string; fecha: string } | null;
}

// CxC: un registro por cada Evento (ver decisión en el README — todo
// Evento del Módulo 3 se considera "facturado" para efectos de cartera,
// no existe un paso de facturación separado en el sistema). Vencimiento =
// fecha del evento.
export interface CuentaPorCobrarDTO {
  eventoId: string;
  clienteNombre: string;
  opcionMenuNombre: string;
  fechaEvento: string;
  valorTotalFacturado: number;
  anticipo: number;
  saldoPendiente: number;
  // % del saldo sobre el valor antes de impuestos y sobre el total; null sin saldo.
  porcentajeSaldoBase: number | null;
  porcentajeSaldoTotal: number | null;
  fechaVencimiento: string;
  estado: EstadoCartera;
  abonos: AbonoDTO[];
}

// CxP: un registro por cada factura (proveedor + número de factura),
// agrupando todas las líneas de Compra que la componen — solo para
// compras a crédito (una compra de contado ya está saldada).
export interface CuentaPorPagarDTO {
  id: string;
  proveedorId: string;
  proveedorNombre: string;
  facturaNumero: string;
  fechaCompra: string;
  valorFactura: number;
  condicionPago: CondicionPago;
  fechaVencimiento: string | null;
  saldoPendiente: number;
  estado: EstadoCartera;
  abonos: AbonoDTO[];
}

export interface CarteraTotalesDTO {
  totalPorCobrar: number;
  totalPorCobrarVencido: number;
  totalPorCobrarFuturo: number;
  totalPorPagar: number;
  totalPorPagarVencido: number;
}
