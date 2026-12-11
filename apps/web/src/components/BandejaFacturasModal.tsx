import { useRef, useState } from 'react';
import type { BandejaAgregarResultadoDTO, BandejaItemDTO } from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { formatCOP, formatDateOnly } from '../lib/format';

// Propuesta 005 (etapa 3): bandeja de facturas pendientes. Se arrastran (o se
// eligen) varios .zip/.xml de una vez; cada uno queda en la bandeja y se revisa
// después, uno a uno, con el mismo borrador de "Cargar factura".

const MAX_BYTES = 4 * 1024 * 1024;

type Aviso = { tipo: 'ok' | 'aviso' | 'error'; texto: string };

function leerBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const resultado = String(reader.result ?? '');
      resolve(resultado.slice(resultado.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

export function BandejaFacturasModal({
  items,
  token,
  onRefresh,
  onRevisar,
  onClose,
}: {
  items: BandejaItemDTO[];
  token: string | null;
  onRefresh: () => Promise<void>;
  onRevisar: (item: BandejaItemDTO) => Promise<void>;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [progreso, setProgreso] = useState<{ actual: number; total: number } | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [revisando, setRevisando] = useState<string | null>(null);

  async function subir(archivos: File[]) {
    const validos = archivos.filter((f) => /\.(zip|xml)$/i.test(f.name));
    const nuevosAvisos: Aviso[] = [];
    for (const f of archivos) {
      if (!/\.(zip|xml)$/i.test(f.name)) {
        nuevosAvisos.push({ tipo: 'error', texto: `${f.name}: solo se aceptan archivos .zip o .xml.` });
      }
    }
    setError(null);
    setAvisos(nuevosAvisos);

    for (let i = 0; i < validos.length; i++) {
      const f = validos[i];
      setProgreso({ actual: i + 1, total: validos.length });
      if (f.size > MAX_BYTES) {
        nuevosAvisos.push({ tipo: 'error', texto: `${f.name}: pesa más de 4 MB.` });
        setAvisos([...nuevosAvisos]);
        continue;
      }
      try {
        const contenidoBase64 = await leerBase64(f);
        const r = await apiFetch<BandejaAgregarResultadoDTO>('/compras/bandeja', {
          method: 'POST',
          token,
          body: { nombreArchivo: f.name, contenidoBase64 },
        });
        const nombre = `${r.proveedorNombre} · ${r.facturaNumero}`;
        if (r.resultado === 'AGREGADA') {
          nuevosAvisos.push({ tipo: 'ok', texto: `${nombre}: agregada a la bandeja.` });
        } else if (r.resultado === 'YA_EN_BANDEJA') {
          nuevosAvisos.push({ tipo: 'aviso', texto: `${nombre}: ya estaba en la bandeja.` });
        } else {
          nuevosAvisos.push({
            tipo: 'aviso',
            texto: `${nombre}: ya está registrada en Compras, no se agregó.`,
          });
        }
      } catch (err) {
        nuevosAvisos.push({
          tipo: 'error',
          texto: `${f.name}: ${err instanceof Error ? err.message : 'no se pudo leer'}`,
        });
      }
      setAvisos([...nuevosAvisos]);
    }
    setProgreso(null);
    if (inputRef.current) inputRef.current.value = '';
    await onRefresh();
  }

  async function descartar(item: BandejaItemDTO) {
    if (
      !window.confirm(
        `¿Descartar la factura ${item.facturaNumero} de ${item.proveedorNombre}? Sale de la bandeja y no se registra.`,
      )
    ) {
      return;
    }
    setError(null);
    try {
      await apiFetch(`/compras/bandeja/${item.id}`, { method: 'DELETE', token });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descartar la factura');
    }
  }

  async function revisar(item: BandejaItemDTO) {
    setRevisando(item.id);
    setError(null);
    try {
      await onRevisar(item);
    } finally {
      setRevisando(null);
    }
  }

  const ocupado = progreso !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">Bandeja de facturas</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-700" aria-label="Cerrar">
            ✕
          </button>
        </div>
        <p className="mb-4 text-sm text-neutral-500">
          Arrastra aquí varios .zip o .xml de facturas electrónicas. Quedan en la lista y las
          revisas una por una; nada se registra hasta que lo confirmes.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastrando(false);
            if (!ocupado) void subir(Array.from(e.dataTransfer.files));
          }}
          className={`mb-4 flex flex-col items-center justify-center rounded-md border-2 border-dashed px-4 py-6 text-sm ${
            arrastrando ? 'border-orange-500 bg-orange-50' : 'border-neutral-300 bg-neutral-50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".zip,.xml"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) void subir(Array.from(e.target.files));
            }}
          />
          {progreso ? (
            <p className="text-neutral-700">
              Leyendo factura {progreso.actual} de {progreso.total}…
            </p>
          ) : (
            <>
              <p className="text-neutral-600">Suelta los archivos aquí</p>
              <button
                onClick={() => inputRef.current?.click()}
                className="mt-2 rounded-md border border-orange-600 px-3 py-1.5 text-sm font-medium text-orange-700 hover:bg-orange-50"
              >
                o elige los archivos
              </button>
            </>
          )}
        </div>

        {avisos.length > 0 && (
          <ul className="mb-4 space-y-1 text-sm">
            {avisos.map((a, i) => (
              <li
                key={i}
                className={
                  a.tipo === 'ok'
                    ? 'text-green-700'
                    : a.tipo === 'aviso'
                      ? 'text-orange-700'
                      : 'text-red-600'
                }
              >
                {a.tipo === 'ok' ? '✓ ' : a.tipo === 'aviso' ? '• ' : '✕ '}
                {a.texto}
              </li>
            ))}
          </ul>
        )}

        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

        <h3 className="mb-2 text-sm font-medium text-neutral-700">
          Pendientes de revisar ({items.length})
        </h3>
        {items.length === 0 ? (
          <p className="rounded-md border border-neutral-200 px-4 py-6 text-center text-sm text-neutral-500">
            No hay facturas pendientes.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-neutral-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Proveedor</th>
                  <th className="px-3 py-2 font-medium">Factura</th>
                  <th className="px-3 py-2 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Total</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t border-neutral-100">
                    <td className="px-3 py-2">
                      {item.proveedorNombre}
                      {!item.proveedorRegistrado && (
                        <span className="ml-2 rounded bg-orange-100 px-1.5 py-0.5 text-xs text-orange-700">
                          proveedor nuevo
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{item.facturaNumero}</td>
                    <td className="px-3 py-2">{formatDateOnly(item.fecha)}</td>
                    <td className="px-3 py-2">{formatCOP(item.total)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        onClick={() => void revisar(item)}
                        disabled={revisando !== null || ocupado}
                        className="rounded-md bg-orange-600 px-3 py-1 text-xs font-medium text-white hover:bg-orange-700 disabled:opacity-60"
                      >
                        {revisando === item.id ? 'Abriendo…' : 'Revisar'}
                      </button>
                      <button
                        onClick={() => void descartar(item)}
                        disabled={ocupado}
                        className="ml-3 text-xs text-red-600 hover:underline disabled:opacity-60"
                      >
                        Descartar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-md px-4 py-2 text-sm text-neutral-600">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
