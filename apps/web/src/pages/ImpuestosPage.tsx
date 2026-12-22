import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  BIMESTRE_LABELS,
  type BimestreImpuestosDTO,
  type ParametrosImpuestosInput,
  type ReporteImpuestosDTO,
} from '@erp-afuego/shared';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatCOP, formatDateOnly } from '../lib/format';
import { inputClass } from '../components/Field';
import { KpiCard } from '../components/KpiCard';
import { Modal } from '../components/Modal';
import { ExportButtons } from '../components/ExportButtons';

const porcentaje = (n: number) => `${(n * 100).toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;

export function ImpuestosPage() {
  const { token, user } = useAuth();
  const puedeEditar = user?.role === 'ADMINISTRADOR';
  // Hasta el 20 de enero sigue abierto el bimestre nov–dic del año anterior.
  const [anio, setAnio] = useState(() => new Date(Date.now() - 20 * 86_400_000).getFullYear());
  const [reporte, setReporte] = useState<ReporteImpuestosDTO | null>(null);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<BimestreImpuestosDTO | null>(null);
  const [pagando, setPagando] = useState<BimestreImpuestosDTO | null>(null);
  const [editando, setEditando] = useState(false);

  const cargar = useCallback(() => {
    setError('');
    apiFetch<ReporteImpuestosDTO>(`/impuestos/${anio}`, { token })
      .then(setReporte)
      .catch((e: Error) => setError(e.message));
  }, [anio, token]);

  useEffect(cargar, [cargar]);

  const hoy = reporte?.hoy ?? '';
  const proximo = reporte?.bimestres.find((b) => !b.pago && b.fechaLimite >= hoy);
  const vencidos = reporte?.bimestres.filter((b) => !b.pago && b.fechaLimite < hoy && b.porPagar.total > 0) ?? [];

  const filas = (reporte?.bimestres ?? []).map((b) => ({
    bimestre: BIMESTRE_LABELS[b.bimestre - 1],
    ingresos: formatCOP(b.proyectado.ingresos),
    ipo: formatCOP(b.proyectado.ipo),
    iva: formatCOP(b.proyectado.iva),
    simple: formatCOP(b.proyectado.simpleSinIca),
    ica: formatCOP(b.proyectado.ica),
    otros: formatCOP(b.proyectado.otros),
    total: formatCOP(b.proyectado.total),
    porPagar: formatCOP(b.porPagar.total),
    fecha: formatDateOnly(b.fechaLimite),
    pagado: b.pago ? formatCOP(b.pago.valor) : '',
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">Impuestos</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select className={inputClass} value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {[2026, 2027, 2028].map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          {puedeEditar && (
            <button
              onClick={() => setEditando(true)}
              className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
            >
              Tarifas y fechas
            </button>
          )}
          <ExportButtons
            filename={`impuestos-${anio}`}
            title={`Proyección de impuestos ${anio}`}
            subtitle="Proyección con los eventos registrados. No resta el IVA de las compras."
            columns={[
              { key: 'bimestre', label: 'Bimestre' },
              { key: 'ingresos', label: 'Ventas antes de imp.' },
              { key: 'ipo', label: 'IPO' },
              { key: 'iva', label: 'IVA' },
              { key: 'simple', label: 'SIMPLE sin ICA' },
              { key: 'ica', label: 'ICA' },
              { key: 'otros', label: 'Otros' },
              { key: 'total', label: 'Total proyectado' },
              { key: 'porPagar', label: 'De eventos realizados' },
              { key: 'fecha', label: 'Pagar hasta' },
              { key: 'pagado', label: 'Pagado' },
            ]}
            rows={filas}
          />
        </div>
      </div>

      <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Es una proyección para separar la plata, no una declaración. <strong>No resta el IVA de las compras</strong>:
        eso lo revisa el contador. {reporte?.parametros?.nota}
      </p>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {reporte && !reporte.parametros && (
        <p className="rounded-md border bg-white p-4 text-sm text-neutral-600">
          No hay tarifas ni fechas cargadas para {anio}.
          {puedeEditar && ' Cárguelas con "Tarifas y fechas".'}
        </p>
      )}

      {proximo && (
        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700">
            Próximo pago: {BIMESTRE_LABELS[proximo.bimestre - 1]}, hasta el {formatDateOnly(proximo.fechaLimite)}
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <KpiCard
              label="Consumo (IPO)"
              value={proximo.proyectado.ipo}
              nota={
                proximo.proyectado.ipoIncluido > 0
                  ? `Incluye ${formatCOP(proximo.proyectado.ipoIncluido)} de ventas sin impuesto`
                  : undefined
              }
            />
            <KpiCard label="IVA" value={proximo.proyectado.iva} />
            <KpiCard label="SIMPLE sin ICA" value={proximo.proyectado.simpleSinIca} />
            <KpiCard label="ICA (dentro del SIMPLE)" value={proximo.proyectado.ica} />
            <KpiCard
              label="Total proyectado"
              value={proximo.proyectado.total}
              highlight
              nota={`De eventos ya realizados: ${formatCOP(proximo.porPagar.total)}`}
            />
          </div>
        </div>
      )}

      {vencidos.length > 0 && (
        <p className="text-sm text-red-600">
          Con fecha límite pasada y sin marcar como pagados:{' '}
          {vencidos.map((b) => BIMESTRE_LABELS[b.bimestre - 1]).join(', ')}.
        </p>
      )}

      {reporte?.parametros && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
              <tr>
                {['Bimestre', 'Ventas antes de imp.', 'IPO', 'IVA', 'SIMPLE sin ICA', 'ICA', 'Total', 'Pagar hasta', 'Estado'].map((h) => (
                  <th key={h} className="px-3 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reporte.bimestres.map((b) => (
                <tr key={b.bimestre} className="border-t">
                  <td className="px-3 py-2">
                    <button onClick={() => setDetalle(b)} className="font-medium text-orange-700 hover:underline">
                      {BIMESTRE_LABELS[b.bimestre - 1]}
                    </button>
                    <p className="text-xs text-neutral-400">
                      SIMPLE {porcentaje(b.proyectado.tarifaSimple)} · {b.ventas.length} evento(s)
                    </p>
                    {b.ventasSinImpuesto > 0 && (
                      <p className="text-xs text-amber-700">{b.ventasSinImpuesto} sin impuesto: consumo incluido en el precio</p>
                    )}
                  </td>
                  <td className="px-3 py-2">{formatCOP(b.proyectado.ingresos)}</td>
                  <td className="px-3 py-2">
                    {formatCOP(b.proyectado.ipo)}
                    {b.proyectado.ipoIncluido > 0 && (
                      <p className="text-xs text-amber-700">incluido: {formatCOP(b.proyectado.ipoIncluido)}</p>
                    )}
                  </td>
                  <td className="px-3 py-2">{formatCOP(b.proyectado.iva)}</td>
                  <td className="px-3 py-2">{formatCOP(b.proyectado.simpleSinIca)}</td>
                  <td className="px-3 py-2">{formatCOP(b.proyectado.ica)}</td>
                  <td className="px-3 py-2">
                    <p className="font-semibold">{formatCOP(b.proyectado.total)}</p>
                    {b.porPagar.total !== b.proyectado.total && (
                      <p className="text-xs text-neutral-400">realizado: {formatCOP(b.porPagar.total)}</p>
                    )}
                  </td>
                  <td className="px-3 py-2">{formatDateOnly(b.fechaLimite)}</td>
                  <td className="px-3 py-2">
                    {b.pago ? (
                      <span className="text-green-700">Pagado {formatCOP(b.pago.valor)}</span>
                    ) : (
                      <span className={b.fechaLimite < hoy && b.porPagar.total > 0 ? 'text-red-600' : 'text-neutral-500'}>
                        Sin pago
                      </span>
                    )}
                    {puedeEditar && (
                      <button onClick={() => setPagando(b)} className="ml-2 text-xs text-orange-700 hover:underline">
                        {b.pago ? 'Cambiar' : 'Marcar pago'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detalle && (
        <Modal title={`Eventos de ${BIMESTRE_LABELS[detalle.bimestre - 1]} ${anio}`} onClose={() => setDetalle(null)}>
          {detalle.ventas.length === 0 && <p className="text-sm text-neutral-500">Sin eventos en este bimestre.</p>}
          <ul className="divide-y text-sm">
            {detalle.ventas.map((v) => (
              <li key={v.eventoId} className="flex justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">{v.clienteNombre}</p>
                  <p className="text-xs text-neutral-500">
                    {formatDateOnly(v.fecha)}
                    {v.porRealizar && ' · por realizar'}
                  </p>
                </div>
                <div className="text-right">
                  <p>{formatCOP(v.base)}</p>
                  <p className={`text-xs ${v.impuesto > 0 ? 'text-neutral-500' : 'text-amber-700'}`}>
                    {v.impuesto > 0
                      ? `${v.impuestoNombre}: ${formatCOP(v.impuesto)}`
                      : `Sin impuesto · consumo incluido: ${formatCOP(v.consumoIncluido)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {pagando && (
        <PagoModal
          anio={anio}
          bimestre={pagando}
          token={token}
          onClose={() => setPagando(null)}
          onSaved={() => {
            setPagando(null);
            cargar();
          }}
        />
      )}

      {editando && reporte && (
        <ParametrosModal
          anio={anio}
          actuales={reporte.parametros}
          token={token}
          onClose={() => setEditando(false)}
          onSaved={() => {
            setEditando(false);
            cargar();
          }}
        />
      )}
    </div>
  );
}

function PagoModal({
  anio,
  bimestre,
  token,
  onClose,
  onSaved,
}: {
  anio: number;
  bimestre: BimestreImpuestosDTO;
  token: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fecha, setFecha] = useState(bimestre.pago?.fecha.slice(0, 10) ?? '');
  const [valor, setValor] = useState(String(bimestre.pago?.valor ?? ''));
  const [error, setError] = useState('');
  const ruta = `/impuestos/${anio}/pagos/${bimestre.bimestre}`;

  function enviar(method: 'PUT' | 'DELETE') {
    setError('');
    apiFetch(ruta, { method, token, body: method === 'PUT' ? { fecha, valor: Number(valor) } : undefined })
      .then(onSaved)
      .catch((e: Error) => setError(e.message));
  }

  return (
    <Modal title={`Pago ${BIMESTRE_LABELS[bimestre.bimestre - 1]} ${anio}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          enviar('PUT');
        }}
      >
        <Campo label="Fecha del pago">
          <input type="date" required className={inputClass} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo label="Valor pagado">
          <input type="number" required min="1" step="any" className={inputClass} value={valor} onChange={(e) => setValor(e.target.value)} />
        </Campo>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-between">
          {bimestre.pago ? (
            <button type="button" onClick={() => enviar('DELETE')} className="text-sm text-red-600 hover:underline">
              Quitar la marca de pago
            </button>
          ) : (
            <span />
          )}
          <button className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ParametrosModal({
  anio,
  actuales,
  token,
  onClose,
  onSaved,
}: {
  anio: number;
  actuales: ParametrosImpuestosInput | null;
  token: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [uvt, setUvt] = useState(String(actuales?.uvt ?? ''));
  const [ica, setIca] = useState(String(actuales?.icaPorMil ?? ''));
  // En pantalla la tarifa va en porcentaje (3,4) y se guarda como 0.034.
  const [tramos, setTramos] = useState(
    (actuales?.tramos ?? Array.from({ length: 4 }, () => ({ hastaUvt: null, tarifa: 0 }))).map((t) => ({
      hasta: t.hastaUvt === null ? '' : String(t.hastaUvt),
      tarifa: t.tarifa ? String(Number((t.tarifa * 100).toFixed(3))) : '',
    })),
  );
  const [fechas, setFechas] = useState(actuales?.fechas ?? Array.from({ length: 6 }, () => ''));
  const [nota, setNota] = useState(actuales?.nota ?? '');
  const [error, setError] = useState('');

  function guardar(e: FormEvent) {
    e.preventDefault();
    setError('');
    const body: ParametrosImpuestosInput = {
      uvt: Number(uvt),
      icaPorMil: Number(ica),
      tramos: tramos
        .filter((t) => t.tarifa !== '')
        .map((t) => ({ hastaUvt: t.hasta === '' ? null : Number(t.hasta), tarifa: Number(t.tarifa) / 100 })),
      fechas,
      nota,
    };
    apiFetch(`/impuestos/${anio}/parametros`, { method: 'PUT', token, body })
      .then(onSaved)
      .catch((err: Error) => setError(err.message));
  }

  return (
    <Modal title={`Tarifas y fechas ${anio}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={guardar}>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="UVT (pesos)">
            <input type="number" step="any" required className={inputClass} value={uvt} onChange={(e) => setUvt(e.target.value)} />
          </Campo>
          <Campo label="ICA (por mil)">
            <input type="number" step="any" required className={inputClass} value={ica} onChange={(e) => setIca(e.target.value)} />
          </Campo>
        </div>
        <p className="text-sm font-medium text-neutral-700">Tarifas del SIMPLE por ingresos del bimestre</p>
        {tramos.map((t, i) => (
          <div key={i} className="grid grid-cols-2 gap-3">
            <Campo label="Hasta (UVT), vacío = sin tope">
              <input type="number" className={inputClass} value={t.hasta} onChange={(e) => setTramos(tramos.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)))} />
            </Campo>
            <Campo label="Tarifa (%)">
              <input type="number" step="any" className={inputClass} value={t.tarifa} onChange={(e) => setTramos(tramos.map((x, j) => (j === i ? { ...x, tarifa: e.target.value } : x)))} />
            </Campo>
          </div>
        ))}
        <p className="text-sm font-medium text-neutral-700">Fechas límite de pago</p>
        <div className="grid grid-cols-2 gap-3">
          {fechas.map((f, i) => (
            <Campo key={i} label={BIMESTRE_LABELS[i]}>
              <input type="date" required className={inputClass} value={f} onChange={(e) => setFechas(fechas.map((x, j) => (j === i ? e.target.value : x)))} />
            </Campo>
          ))}
        </div>
        <Campo label="Nota">
          <textarea rows={3} className={inputClass} value={nota} onChange={(e) => setNota(e.target.value)} />
        </Campo>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end">
          <button className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs text-neutral-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
