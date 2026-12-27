import type { EstadoCartera } from '@erp-afuego/shared';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toDateOnlyUTC(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Saldo pendiente (docs/spec_erp_afuego.md):
// CxC = Valor total facturado − Anticipo − Abonos.
// CxP = Valor de la factura − Abonos.
// Misma fórmula (valorTotal − deducciones) para ambas — solo cambia qué
// se pasa como deducciones.
// Una diferencia de menos de 1 peso (centavos que la pantalla no muestra) es
// saldo 0: en pesos no se puede cobrar ni pagar.
export function calcularSaldoPendiente(valorTotal: number, deducciones: number): number {
  const saldo = round2(valorTotal - deducciones);
  return Math.abs(saldo) < 1 ? 0 : saldo;
}

// Estado siempre calculado, nunca editable manualmente. "Vencida" solo
// aplica si todavía hay saldo Y la fecha de vencimiento ya pasó — se
// compara a nivel de día completo (un vencimiento hoy mismo NO cuenta
// como vencido todavía).
export function calcularEstadoCartera(
  saldoPendiente: number,
  fechaVencimiento: Date,
  hoy: Date = new Date(),
): EstadoCartera {
  if (saldoPendiente <= 0) return 'PAGADA';
  if (toDateOnlyUTC(hoy) > toDateOnlyUTC(fechaVencimiento)) return 'VENCIDA';
  return 'PENDIENTE';
}

// Solo una compra a CRÉDITO genera cuenta por pagar; una de contado ya está
// pagada y no entra a la cartera (ficha 07).
export function generaCuentaPorPagar(condicionPago: string): boolean {
  return condicionPago === 'CREDITO';
}

// "Hoy" en hora de Colombia (UTC-5, sin horario de verano), para leerse con
// getters UTC: un evento de hoy no debe verse vencido desde las 7 p. m.
export function hoyColombia(ahora: Date = new Date()): Date {
  return new Date(ahora.getTime() - 5 * 3600 * 1000);
}

// Tarjetas "por cobrar" (ficha 07, 2026-12-22). `mes` (AAAA-MM) filtra por la
// fecha del evento; sin él se suma toda la historia. Un saldo en 0 o negativo
// (pago de más) no suma ni resta.
export function calcularTotalesPorCobrar(
  filas: { fechaEvento: string; saldoPendiente: number }[],
  hoy: Date,
  mes?: string,
) {
  const diaHoy = hoy.toISOString().slice(0, 10);
  const conSaldo = filas
    .filter((f) => !mes || f.fechaEvento.slice(0, 7) === mes)
    .filter((f) => f.saldoPendiente > 0)
    .map((f) => ({ dia: f.fechaEvento.slice(0, 10), saldo: f.saldoPendiente }));
  const sumar = (lista: typeof conSaldo) =>
    Math.round(lista.reduce((total, f) => total + f.saldo, 0) * 100) / 100;

  return {
    // Eventos ya realizados (hoy incluido): pendientes + vencidos.
    totalPorCobrar: sumar(conSaldo.filter((f) => f.dia <= diaHoy)),
    totalPorCobrarVencido: sumar(conSaldo.filter((f) => f.dia < diaHoy)),
    totalPorCobrarFuturo: sumar(conSaldo.filter((f) => f.dia > diaHoy)),
  };
}

// % que representa el saldo pendiente (ficha 07, 2026-12-22), para que
// contabilidad revise si corresponde a retenciones. "Base" es el valor antes de
// impuestos (sobre ella se calculan retención en la fuente e ICA). Sin saldo
// por cobrar no hay porcentaje.
export function calcularPorcentajesSaldo(saldo: number, valorBase: number, valorTotal: number) {
  const porcentaje = (sobre: number) =>
    saldo > 0 && sobre > 0 ? Math.round((saldo / sobre) * 10_000) / 100 : null;
  return { porcentajeSaldoBase: porcentaje(valorBase), porcentajeSaldoTotal: porcentaje(valorTotal) };
}
