import { esLineaDescuento, type CotizacionDTO, type CotizacionLineaInput } from './cotizacion.js';

// Propuesta 003 · etapa 3 — logística que de verdad se vendió: la de la opción
// que aceptó el cliente (o la principal si no quedó marcada), en la versión
// vigente. Las líneas "Descuento" son ajustes de precio, no logística.
export function logisticaVendida(
  cotizacion: Pick<CotizacionDTO, 'opciones' | 'opcionElegida' | 'opcionPrincipal'>,
): CotizacionLineaInput[] {
  const numero = cotizacion.opcionElegida ?? cotizacion.opcionPrincipal;
  const opcion = cotizacion.opciones.find((o) => o.numero === numero) ?? cotizacion.opciones[0];
  return (opcion?.logistica ?? []).filter((linea) => !esLineaDescuento(linea.descripcion));
}
