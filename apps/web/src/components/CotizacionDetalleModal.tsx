import { useState } from 'react';
import type { CotizacionDTO, CotizacionLineaInput } from '@erp-afuego/shared';
import { Modal } from './Modal';
import { generarPdfCotizacion } from '../lib/cotizacion-pdf';
import { formatCOP, formatDateOnly } from '../lib/format';

// Detalle de solo lectura de la cotización de la que nació un negocio del
// CRM (propuesta 001, 2026-11-23): así se ve toda la información sin salir
// del CRM. Para cambiarla se edita la cotización en su módulo.
function LineasTabla({ titulo, lineas }: { titulo: string; lineas: CotizacionLineaInput[] }) {
  if (lineas.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{titulo}</h3>
      <table className="w-full text-left text-xs">
        <thead className="text-neutral-400">
          <tr>
            <th className="py-1 font-medium">Descripción</th>
            <th className="py-1 text-right font-medium">Cant.</th>
            <th className="py-1 text-right font-medium">Vr. unitario</th>
            <th className="py-1 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((l, i) => (
            <tr key={i} className="border-t">
              <td className="py-1 pr-2 text-neutral-800">{l.descripcion}</td>
              <td className="py-1 text-right">{l.cantidad}</td>
              <td className="py-1 text-right">{formatCOP(l.valorUnitario)}</td>
              <td className="py-1 text-right">{formatCOP(l.cantidad * l.valorUnitario)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CotizacionDetalleModal({
  cotizacion,
  onClose,
}: {
  cotizacion: CotizacionDTO;
  onClose: () => void;
}) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload(soloElegida = false) {
    setDownloading(true);
    try {
      await generarPdfCotizacion(cotizacion, soloElegida);
    } finally {
      setDownloading(false);
    }
  }

  const varias = cotizacion.opciones.length > 1;

  return (
    <Modal title="Cotización del negocio" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <p><span className="text-neutral-400">Asunto: </span>{cotizacion.asunto}</p>
          <p><span className="text-neutral-400">Cliente: </span>{cotizacion.clienteNombre}</p>
          <p><span className="text-neutral-400">Fecha del evento: </span>{formatDateOnly(cotizacion.fecha)}</p>
          <p><span className="text-neutral-400">Lugar: </span>{cotizacion.lugar}</p>
          <p><span className="text-neutral-400">Invitados: </span>{cotizacion.numeroPersonas}</p>
          <p><span className="text-neutral-400">Vendedor: </span>{cotizacion.vendedorNombre}</p>
        </div>

        {cotizacion.opciones.map((o) => {
          const t = o.totales;
          return (
            <div key={o.numero} className="space-y-3 rounded-md border border-neutral-200 p-3">
              {varias && (
                <h3 className="text-sm font-semibold text-neutral-800">
                  Opción {o.numero} — {o.nombre}
                  {cotizacion.opcionElegida === null && cotizacion.opcionPrincipal === o.numero
                    ? ' ★ (principal en el CRM)'
                    : ''}
                  {cotizacion.opcionElegida === o.numero && (
                    <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                      Elegida
                    </span>
                  )}
                  {cotizacion.opcionElegida !== null && cotizacion.opcionElegida !== o.numero && (
                    <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500">
                      No elegida
                    </span>
                  )}
                </h3>
              )}
              <LineasTabla titulo="Ítems del menú" lineas={o.items} />
              <LineasTabla titulo="Logística" lineas={o.logistica} />

              <div className="space-y-1 border-t pt-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-500">Subtotal</span>
                  <span>{formatCOP(t.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">{cotizacion.taxRateNombre ?? 'Impuesto'}</span>
                  <span>{formatCOP(t.impuestoValor)}</span>
                </div>
                <div className="flex justify-between font-semibold text-neutral-900">
                  <span>Total</span>
                  <span>{formatCOP(t.total)}</span>
                </div>
              </div>

              {o.descripcion && (
                <div>
                  <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Descripción
                  </h4>
                  <p className="whitespace-pre-line text-xs text-neutral-700">{o.descripcion}</p>
                </div>
              )}
            </div>
          );
        })}
        {cotizacion.condicionesComerciales && (
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Condiciones comerciales
            </h3>
            <p className="whitespace-pre-line text-xs text-neutral-700">{cotizacion.condicionesComerciales}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-50">
            Cerrar
          </button>
          {varias && cotizacion.opcionElegida !== null && (
            <button
              onClick={() => handleDownload(true)}
              disabled={downloading}
              className="rounded-md border border-orange-600 px-4 py-2 text-sm font-medium text-orange-600 hover:bg-orange-50 disabled:opacity-60"
            >
              PDF opción elegida
            </button>
          )}
          <button
            onClick={() => handleDownload(false)}
            disabled={downloading}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {downloading ? 'Generando…' : varias ? 'PDF completo' : 'Descargar PDF'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
