import { formatCOP } from '../lib/format';

// Propuesta 003 · etapa 3: avisa que lo vendido cambió después de ganar el
// negocio. No muestra nada mientras la cotización siga en su versión 1.
export function EtiquetaVersion({
  cotizacion,
}: {
  cotizacion: { version: number; valorOriginal: number | null } | null | undefined;
}) {
  if (!cotizacion || cotizacion.version < 2) return null;
  return (
    <p className="text-xs font-medium text-blue-700">
      Cotización v{cotizacion.version}
      {cotizacion.valorOriginal !== null && ` (original ${formatCOP(cotizacion.valorOriginal)})`}
    </p>
  );
}
