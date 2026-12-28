export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}

// Los campos "solo fecha" del backend (fechaEvento, fechaCompra,
// fechaVencimiento…) llegan como ISO con hora UTC medianoche (ej.
// "2026-09-26T00:00:00.000Z"). Formatearlos con el huso horario local del
// navegador (Colombia es UTC-5) los corre un día atrás — se fuerza a leer
// los componentes de fecha en UTC para mostrar exactamente el día
// guardado, sin importar el huso del navegador.
export function formatDateOnly(iso: string, options?: Intl.DateTimeFormatOptions): string {
  return new Date(iso).toLocaleDateString('es-CO', { timeZone: 'UTC', ...options });
}

// Fecha de hoy (AAAA-MM-DD) en Colombia (UTC-5, sin horario de verano). No usar
// toISOString() directo: después de las 7 p. m. daría la fecha de mañana.
export function hoyISO(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

// Cantidad con coma decimal ("1,125 Kilos"): con punto se lee como miles.
export function formatCantidad(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : value.toLocaleString('es-CO', { maximumFractionDigits: 3 });
}
