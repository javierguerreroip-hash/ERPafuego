import { useState } from 'react';
import type { CotizacionCambioDTO, CotizacionDTO, CotizacionVersionDTO } from '@erp-afuego/shared';
import { Modal } from './Modal';
import { generarPdfCotizacion } from '../lib/cotizacion-pdf';
import { formatCOP } from '../lib/format';

// Propuesta 003 — historial de versiones de una cotización ya vendida: qué
// había, qué cambió, por qué, quién y cuándo, con el PDF de cada versión.

const ETIQUETA_TIPO: Record<CotizacionCambioDTO['tipo'], { texto: string; clase: string }> = {
  AGREGADO: { texto: 'Agregado', clase: 'bg-green-100 text-green-700' },
  QUITADO: { texto: 'Quitado', clase: 'bg-red-100 text-red-700' },
  MODIFICADO: { texto: 'Cambió', clase: 'bg-amber-100 text-amber-700' },
};

const ETIQUETA_SECCION: Record<CotizacionCambioDTO['seccion'], string> = {
  MENU: 'Menú',
  LOGISTICA: 'Logística',
  GENERAL: 'General',
};

// Lista de cambios de una versión (también se usa en el resumen previo a guardar).
export function ListaCambios({ cambios }: { cambios: CotizacionCambioDTO[] }) {
  if (cambios.length === 0) {
    return <p className="text-xs text-neutral-400">Sin cambios en ítems ni logística.</p>;
  }
  return (
    <ul className="space-y-1 text-xs">
      {cambios.map((c, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-2">
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${ETIQUETA_TIPO[c.tipo].clase}`}>
            {ETIQUETA_TIPO[c.tipo].texto}
          </span>
          <span className="text-neutral-400">{ETIQUETA_SECCION[c.seccion]}</span>
          <span className="font-medium text-neutral-800">{c.descripcion}</span>
          {(c.antes || c.despues) && (
            <span className="text-neutral-500">
              {c.antes ?? '—'} → {c.despues ?? '—'}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CotizacionHistorialModal({
  cotizacion,
  versiones,
  onClose,
}: {
  cotizacion: CotizacionDTO;
  versiones: CotizacionVersionDTO[];
  onClose: () => void;
}) {
  const [descargando, setDescargando] = useState<string | null>(null);

  async function descargar(version: CotizacionVersionDTO, soloElegida: boolean) {
    setDescargando(version.id + (soloElegida ? 'e' : ''));
    try {
      await generarPdfCotizacion(version.cotizacion, soloElegida);
    } finally {
      setDescargando(null);
    }
  }

  return (
    <Modal title={`Historial de versiones — ${cotizacion.asunto}`} onClose={onClose}>
      <p className="mb-3 text-xs text-neutral-500">
        Cliente: {cotizacion.clienteNombre}. La versión vigente es la v{cotizacion.version}. Cada versión
        guarda una copia completa de la cotización; nunca se borra ni se edita una anterior.
      </p>
      {versiones.length === 0 ? (
        <p className="text-sm text-neutral-400">Esta cotización no se ha modificado después de vendida.</p>
      ) : (
        <div className="space-y-3">
          {versiones.map((v) => (
            <div key={v.id} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-neutral-900">
                  Versión {v.numero}
                  {v.numero === cotizacion.version && (
                    <span className="ml-2 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-700">
                      Vigente
                    </span>
                  )}
                  {v.reconstruida && (
                    <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">
                      Reconstruida
                    </span>
                  )}
                </p>
                <p className="text-xs text-neutral-500">
                  {new Date(v.createdAt).toLocaleString('es-CO')} · {v.creadaPorNombre}
                </p>
              </div>
              <p className="mt-1 text-sm text-neutral-700">Motivo: {v.motivo}</p>
              <p className="mt-1 text-sm">
                Valor antes de impuestos:{' '}
                {v.totalAntes !== null && (
                  <>
                    <span className="text-neutral-500">{formatCOP(v.totalAntes)}</span> →{' '}
                  </>
                )}
                <span className="font-semibold">{formatCOP(v.totalDespues)}</span>
              </p>
              {v.reconstruida && (
                <p className="mt-1 text-xs text-neutral-400">
                  La cotización ya estaba vendida antes de existir las versiones: esta copia se tomó justo
                  antes del primer cambio.
                </p>
              )}
              {!v.reconstruida && (
                <div className="mt-2">
                  <ListaCambios cambios={v.cambios} />
                </div>
              )}
              <div className="mt-2 flex gap-3 text-sm">
                <button
                  onClick={() => descargar(v, false)}
                  disabled={descargando !== null}
                  className="text-orange-600 hover:underline disabled:opacity-60"
                >
                  {descargando === v.id ? 'Generando…' : 'Descargar PDF'}
                </button>
                {v.opcionElegida !== null && v.cotizacion.opciones.length > 1 && (
                  <button
                    onClick={() => descargar(v, true)}
                    disabled={descargando !== null}
                    className="text-orange-600 hover:underline disabled:opacity-60"
                  >
                    PDF opción elegida
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 text-right">
        <button onClick={onClose} className="rounded-md px-4 py-2 text-sm text-neutral-600 hover:underline">
          Cerrar
        </button>
      </div>
    </Modal>
  );
}
