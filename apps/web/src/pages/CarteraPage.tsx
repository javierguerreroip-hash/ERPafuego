import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ESTADOS_CARTERA,
  ESTADO_CARTERA_LABELS,
  sumarPagosVigentes,
  TIPO_PAGO_LABELS,
  type TipoPagoCliente,
  type AbonoInput,
  type CarteraTotalesDTO,
  type ClienteDTO,
  type CuentaPorCobrarDTO,
  type CuentaPorPagarDTO,
  type ProveedorDTO,
} from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePeriodFilter } from '../hooks/usePeriodFilter';
import { PeriodPickerControls } from '../components/PeriodPickerControls';
import { AbonoModal } from '../components/AbonoModal';
import { KpiCard } from '../components/KpiCard';
import { ExportButtons } from '../components/ExportButtons';
import { inputClass } from '../components/Field';
import { formatCOP, formatDateOnly, hoyISO } from '../lib/format';

const CXC_COLUMNS = [
  { key: 'fecha', label: 'Fecha evento' },
  { key: 'cliente', label: 'Cliente' },
  { key: 'valorFacturado', label: 'Valor facturado' },
  { key: 'pagado', label: 'Pagado' },
  { key: 'saldo', label: 'Saldo pendiente' },
  { key: 'porcentaje', label: '% del saldo' },
  { key: 'vencimiento', label: 'Vencimiento' },
  { key: 'estado', label: 'Estado' },
];

const CXP_COLUMNS = [
  { key: 'fecha', label: 'Fecha compra' },
  { key: 'proveedor', label: 'Proveedor' },
  { key: 'factura', label: 'Factura' },
  { key: 'valorFactura', label: 'Valor factura' },
  { key: 'saldo', label: 'Saldo pendiente' },
  { key: 'vencimiento', label: 'Vencimiento' },
  { key: 'estado', label: 'Estado' },
];

const ESTADO_COLORS: Record<string, string> = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  PAGADA: 'bg-green-100 text-green-700',
  VENCIDA: 'bg-red-100 text-red-700',
};

// Mes actual (AAAA-MM) en hora de Colombia.
function mesDeHoy(): string {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 7);
}

// % del saldo (para revisar retenciones). Sin impuesto las dos bases coinciden.
function textosPorcentaje(r: CuentaPorCobrarDTO): string[] {
  const { porcentajeSaldoBase: base, porcentajeSaldoTotal: total } = r;
  if (base === null || total === null) return [];
  const pct = (n: number) => `${n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
  if (base === total) return [`${pct(total)} del total`];
  return [`${pct(base)} antes de imp.`, `${pct(total)} del total`];
}

// Lo pagado = anticipo antiguo de la Agenda + pagos no anulados.
function pagado(r: { anticipo: number; abonos: { valor: number; anulacion: unknown }[] }) {
  return r.anticipo + sumarPagosVigentes(r.abonos.map((a) => ({ valor: a.valor, anulado: a.anulacion !== null })));
}

export function CarteraPage() {
  const { token, user } = useAuth();
  const readOnly = user?.role === 'CONSULTA';
  const [tab, setTab] = useState<'CXC' | 'CXP'>('CXC');
  const filter = usePeriodFilter('MES');
  const { start, end } = filter;

  const [clienteId, setClienteId] = useState('');
  const [proveedorId, setProveedorId] = useState('');
  const [estado, setEstado] = useState('');
  const [search, setSearch] = useState('');

  const [totales, setTotales] = useState<CarteraTotalesDTO | null>(null);
  // Selector de las tarjetas por cobrar: toda la historia o un mes (ficha 07).
  const [alcance, setAlcance] = useState<'TOTAL' | 'MES'>('TOTAL');
  const [mes, setMes] = useState(mesDeHoy);
  // Evita que una respuesta atrasada pise la del mes elegido de último.
  const pedidoTotales = useRef(0);
  const [cxc, setCxc] = useState<CuentaPorCobrarDTO[]>([]);
  const [cxp, setCxp] = useState<CuentaPorPagarDTO[]>([]);
  const [clientes, setClientes] = useState<ClienteDTO[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // editAbono presente = editando un abono ya registrado (solo
  // Administrador, post-lanzamiento 2026-09-29); ausente = registrando
  // uno nuevo.
  const [abonoFor, setAbonoFor] = useState<
    | {
        tipo: 'CXC';
        eventoId: string;
        saldo: number;
        editAbono?: { id: string; valor: number; fecha: string; tipoPago: TipoPagoCliente };
      }
    | { tipo: 'CXP'; cuentaId: string; saldo: number; editAbono?: { id: string; valor: number; fecha: string } }
    | null
  >(null);

  async function loadTotales() {
    const pedido = ++pedidoTotales.current;
    try {
      const query = alcance === 'MES' ? `?mes=${mes}` : '';
      const data = await apiFetch<CarteraTotalesDTO>(`/cartera/totales${query}`, { token });
      if (pedido === pedidoTotales.current) setTotales(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar los totales');
    }
  }

  async function loadAuxiliares() {
    try {
      const [clientesData, proveedoresData] = await Promise.all([
        apiFetch<ClienteDTO[]>('/clientes', { token }),
        apiFetch<ProveedorDTO[]>('/proveedores', { token }),
      ]);
      setClientes(clientesData);
      setProveedores(proveedoresData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar clientes/proveedores');
    }
  }

  async function loadTab() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ start, end });
      if (estado) params.set('estado', estado);
      if (tab === 'CXC') {
        if (clienteId) params.set('clienteId', clienteId);
        setCxc(await apiFetch<CuentaPorCobrarDTO[]>(`/cartera/cxc?${params.toString()}`, { token }));
      } else {
        if (proveedorId) params.set('proveedorId', proveedorId);
        setCxp(await apiFetch<CuentaPorPagarDTO[]>(`/cartera/cxp?${params.toString()}`, { token }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar la cartera');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAuxiliares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadTotales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alcance, mes]);

  useEffect(() => {
    loadTab();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, start, end, clienteId, proveedorId, estado]);

  const filteredCxc = cxc.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return r.clienteNombre.toLowerCase().includes(q);
  });
  const filteredCxp = cxp.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.proveedorNombre.toLowerCase().includes(q) || r.facturaNumero.toLowerCase().includes(q)
    );
  });

  // Solo para anticipos escritos antes en la Agenda (ficha 07).
  async function corregirAnticipo(eventoId: string, actual: number) {
    const texto = window.prompt('Valor correcto del anticipo (0 para quitar uno repetido):', String(actual));
    if (texto === null) return;
    const valor = Number(texto.trim());
    if (texto.trim() === '' || !Number.isFinite(valor) || valor < 0) {
      window.alert('Escribe solo números, sin puntos ni signos.');
      return;
    }
    try {
      await apiFetch(`/cartera/cxc/${eventoId}/anticipo`, { method: 'PUT', body: { valor }, token });
      window.location.reload();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudo corregir el anticipo');
    }
  }

  // Anular un pago de cliente (propuesta 008): solo Administrador, con motivo.
  async function anularPago(abonoId: string, valor: number) {
    const motivo = window.prompt(`Vas a anular un pago de ${formatCOP(valor)}. No se puede deshacer. Escribe el motivo:`);
    if (motivo === null) return;
    if (motivo.trim().length < 5) {
      window.alert('Escribe el motivo (mínimo 5 letras).');
      return;
    }
    try {
      await apiFetch(`/cartera/abonos/${abonoId}/anular`, { method: 'PUT', body: { motivo }, token });
      await Promise.all([loadTab(), loadTotales()]);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudo anular el pago');
    }
  }

  async function handleAbono(input: AbonoInput) {
    if (!abonoFor) return;
    if (abonoFor.editAbono) {
      await apiFetch(`/cartera/abonos/${abonoFor.editAbono.id}`, { method: 'PUT', body: input, token });
    } else if (abonoFor.tipo === 'CXC') {
      await apiFetch(`/cartera/cxc/${abonoFor.eventoId}/abonos`, { method: 'POST', body: input, token });
    } else {
      await apiFetch(`/cartera/cxp/${abonoFor.cuentaId}/abonos`, { method: 'POST', body: input, token });
    }
    await Promise.all([loadTab(), loadTotales()]);
  }

  return (
    <div>
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Cartera</h1>
          <p className="text-sm text-neutral-500">
            Cuentas por cobrar y por pagar — solo lectura salvo abonos.
          </p>
        </div>
        {tab === 'CXC' ? (
          <ExportButtons
            filename={`cxc_${start}_${end}`}
            title="Cuentas por Cobrar"
            subtitle={`Período: ${start} a ${end}`}
            columns={CXC_COLUMNS}
            rows={cxc.map((r) => ({
              fecha: formatDateOnly(r.fechaEvento),
              cliente: r.clienteNombre,
              valorFacturado: formatCOP(r.valorTotalFacturado),
              pagado: formatCOP(pagado(r)),
              saldo: formatCOP(r.saldoPendiente),
              porcentaje: textosPorcentaje(r).join(' / '),
              vencimiento: formatDateOnly(r.fechaVencimiento),
              estado: ESTADO_CARTERA_LABELS[r.estado],
            }))}
          />
        ) : (
          <ExportButtons
            filename={`cxp_${start}_${end}`}
            title="Cuentas por Pagar"
            subtitle={`Período: ${start} a ${end}`}
            columns={CXP_COLUMNS}
            rows={cxp.map((r) => ({
              fecha: formatDateOnly(r.fechaCompra),
              proveedor: r.proveedorNombre,
              factura: r.facturaNumero,
              valorFactura: formatCOP(r.valorFactura),
              saldo: formatCOP(r.saldoPendiente),
              vencimiento: r.fechaVencimiento ? formatDateOnly(r.fechaVencimiento) : '—',
              estado: ESTADO_CARTERA_LABELS[r.estado],
            }))}
          />
        )}
      </div>

      {totales && (
        <div className="mb-4 space-y-3">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-neutral-700">Por cobrar</span>
              <select
                aria-label="Ver por cobrar"
                value={alcance}
                onChange={(e) => setAlcance(e.target.value as 'TOTAL' | 'MES')}
                className={`${inputClass} w-auto`}
              >
                <option value="TOTAL">Total</option>
                <option value="MES">Mes</option>
              </select>
              {alcance === 'MES' && (
                <input
                  type="month"
                  aria-label="Mes del evento"
                  value={mes}
                  onChange={(e) => setMes(e.target.value || mesDeHoy())}
                  className={`${inputClass} w-auto`}
                />
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <KpiCard
                label="Total por cobrar"
                value={totales.totalPorCobrar}
                highlight
                nota="Eventos ya realizados: pendientes y vencidos"
              />
              <KpiCard
                label="Por cobrar vencido"
                value={totales.totalPorCobrarVencido}
                negative
                nota="Ya pasó la fecha del evento"
              />
              <KpiCard
                label="Por cobrar futuro"
                value={totales.totalPorCobrarFuturo}
                nota="Eventos que aún no se realizan"
              />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-neutral-700">Por pagar</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <KpiCard label="Total por pagar" value={totales.totalPorPagar} />
              <KpiCard label="Por pagar vencido" value={totales.totalPorPagarVencido} negative />
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex overflow-hidden rounded-md border w-fit">
        <button
          onClick={() => setTab('CXC')}
          className={`px-4 py-2 text-sm ${tab === 'CXC' ? 'bg-orange-600 text-white' : 'bg-white text-neutral-600'}`}
        >
          Cuentas por Cobrar
        </button>
        <button
          onClick={() => setTab('CXP')}
          className={`px-4 py-2 text-sm ${tab === 'CXP' ? 'bg-orange-600 text-white' : 'bg-white text-neutral-600'}`}
        >
          Cuentas por Pagar
        </button>
      </div>

      <PeriodPickerControls filter={filter} />

      <div className="mb-4 flex flex-wrap gap-3">
        {tab === 'CXC' ? (
          <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className={inputClass}>
            <option value="">Todos los clientes</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={proveedorId}
            onChange={(e) => setProveedorId(e.target.value)}
            className={inputClass}
          >
            <option value="">Todos los proveedores</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <select value={estado} onChange={(e) => setEstado(e.target.value)} className={inputClass}>
          <option value="">Todos los estados</option>
          {ESTADOS_CARTERA.map((e) => (
            <option key={e} value={e}>
              {ESTADO_CARTERA_LABELS[e]}
            </option>
          ))}
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tab === 'CXC' ? 'Buscar por cliente…' : 'Buscar por proveedor o factura…'}
          className={`${inputClass} max-w-sm`}
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="text-sm text-neutral-400">Cargando…</p>
      ) : tab === 'CXC' ? (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-2">Fecha evento</th>
                <th className="px-4 py-2">Cliente</th>
                <th className="px-4 py-2">Valor facturado</th>
                <th className="px-4 py-2">Pagado</th>
                <th className="px-4 py-2">Saldo pendiente</th>
                <th className="px-4 py-2">Vencimiento</th>
                <th className="px-4 py-2">Estado</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {filteredCxc.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-neutral-400">
                    No hay cuentas por cobrar para este filtro.
                  </td>
                </tr>
              ) : (
                filteredCxc.map((r) => (
                  <Fragment key={r.eventoId}>
                    <tr
                      onClick={() => setExpandedId(expandedId === r.eventoId ? null : r.eventoId)}
                      className="cursor-pointer border-t hover:bg-neutral-50"
                    >
                      <td className="px-4 py-2">{formatDateOnly(r.fechaEvento)}</td>
                      <td className="px-4 py-2">{r.clienteNombre}</td>
                      <td className="px-4 py-2">{formatCOP(r.valorTotalFacturado)}</td>
                      <td className="px-4 py-2">
                        {formatCOP(pagado(r))}
                        {r.anticipo > 0 && (
                          <span className="block whitespace-nowrap text-xs text-neutral-400">
                            anticipo de Agenda: {formatCOP(r.anticipo)}
                            {user?.role === 'ADMINISTRADOR' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  corregirAnticipo(r.eventoId, r.anticipo);
                                }}
                                className="ml-1 text-orange-600 hover:underline"
                              >
                                Corregir
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {formatCOP(r.saldoPendiente)}
                        {textosPorcentaje(r).map((texto) => (
                          <span key={texto} className="block whitespace-nowrap text-xs text-neutral-400">
                            {texto}
                          </span>
                        ))}
                      </td>
                      <td className="px-4 py-2">{formatDateOnly(r.fechaVencimiento)}</td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${ESTADO_COLORS[r.estado]}`}>
                          {ESTADO_CARTERA_LABELS[r.estado]}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {!readOnly && r.estado !== 'PAGADA' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setAbonoFor({ tipo: 'CXC', eventoId: r.eventoId, saldo: r.saldoPendiente });
                            }}
                            className="text-orange-600 hover:underline"
                          >
                            Registrar pago
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === r.eventoId && (
                      <tr className="border-t bg-neutral-50">
                        <td colSpan={8} className="px-4 py-3">
                          <p className="mb-1 text-xs font-medium text-neutral-500">
                            Pagos ({r.opcionMenuNombre})
                          </p>
                          {r.abonos.length === 0 ? (
                            <p className="text-xs text-neutral-400">Sin pagos registrados.</p>
                          ) : (
                            <ul className="space-y-0.5 text-xs text-neutral-600">
                              {r.abonos.map((a) => (
                                <li key={a.id} className="flex items-center justify-between gap-2">
                                  <span>
                                    <span className={a.anulacion ? 'text-neutral-400 line-through' : ''}>
                                      {formatDateOnly(a.fecha)} — {TIPO_PAGO_LABELS[a.tipoPago]}: {formatCOP(a.valor)}{' '}
                                      (registrado por {a.registeredByName})
                                    </span>
                                    {a.anulacion && (
                                      <span className="block text-red-600">
                                        Anulado por {a.anulacion.porNombre} el {formatDateOnly(hoyISO(new Date(a.anulacion.fecha)))}:{' '}
                                        {a.anulacion.motivo}
                                      </span>
                                    )}
                                  </span>
                                  {user?.role === 'ADMINISTRADOR' && !a.anulacion && (
                                    <span className="flex shrink-0 gap-3">
                                      <button
                                        onClick={() =>
                                          setAbonoFor({
                                            tipo: 'CXC',
                                            eventoId: r.eventoId,
                                            saldo: r.saldoPendiente,
                                            editAbono: { id: a.id, valor: a.valor, fecha: a.fecha, tipoPago: a.tipoPago },
                                          })
                                        }
                                        className="text-orange-600 hover:underline"
                                      >
                                        Editar
                                      </button>
                                      <button
                                        onClick={() => anularPago(a.id, a.valor)}
                                        className="text-red-600 hover:underline"
                                      >
                                        Anular
                                      </button>
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-2">Fecha compra</th>
                <th className="px-4 py-2">Proveedor</th>
                <th className="px-4 py-2">Factura</th>
                <th className="px-4 py-2">Valor factura</th>
                <th className="px-4 py-2">Saldo pendiente</th>
                <th className="px-4 py-2">Vencimiento</th>
                <th className="px-4 py-2">Estado</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {filteredCxp.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-neutral-400">
                    No hay cuentas por pagar para este filtro.
                  </td>
                </tr>
              ) : (
                filteredCxp.map((r) => (
                  <Fragment key={r.id}>
                    <tr
                      onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                      className="cursor-pointer border-t hover:bg-neutral-50"
                    >
                      <td className="px-4 py-2">{formatDateOnly(r.fechaCompra)}</td>
                      <td className="px-4 py-2">{r.proveedorNombre}</td>
                      <td className="px-4 py-2">{r.facturaNumero}</td>
                      <td className="px-4 py-2">{formatCOP(r.valorFactura)}</td>
                      <td className="px-4 py-2">{formatCOP(r.saldoPendiente)}</td>
                      <td className="px-4 py-2">
                        {r.fechaVencimiento ? formatDateOnly(r.fechaVencimiento) : '—'}
                      </td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${ESTADO_COLORS[r.estado]}`}>
                          {ESTADO_CARTERA_LABELS[r.estado]}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {!readOnly && r.estado !== 'PAGADA' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setAbonoFor({ tipo: 'CXP', cuentaId: r.id, saldo: r.saldoPendiente });
                            }}
                            className="text-orange-600 hover:underline"
                          >
                            Abonar
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === r.id && (
                      <tr className="border-t bg-neutral-50">
                        <td colSpan={8} className="px-4 py-3">
                          <p className="mb-1 text-xs font-medium text-neutral-500">Abonos</p>
                          {r.abonos.length === 0 ? (
                            <p className="text-xs text-neutral-400">Sin abonos registrados.</p>
                          ) : (
                            <ul className="space-y-0.5 text-xs text-neutral-600">
                              {r.abonos.map((a) => (
                                <li key={a.id} className="flex items-center justify-between gap-2">
                                  <span>
                                    {formatDateOnly(a.fecha)} — {formatCOP(a.valor)} (registrado por{' '}
                                    {a.registeredByName})
                                  </span>
                                  {user?.role === 'ADMINISTRADOR' && (
                                    <button
                                      onClick={() =>
                                        setAbonoFor({
                                          tipo: 'CXP',
                                          cuentaId: r.id,
                                          saldo: r.saldoPendiente,
                                          editAbono: { id: a.id, valor: a.valor, fecha: a.fecha },
                                        })
                                      }
                                      className="shrink-0 text-orange-600 hover:underline"
                                    >
                                      Editar
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {abonoFor && (
        <AbonoModal
          title={
            abonoFor.editAbono
              ? abonoFor.tipo === 'CXC'
                ? 'Editar pago'
                : 'Editar abono'
              : abonoFor.tipo === 'CXC'
                ? 'Registrar pago — Cuenta por cobrar'
                : 'Registrar abono — Cuenta por pagar'
          }
          saldoPendiente={abonoFor.saldo}
          initial={abonoFor.editAbono}
          esCliente={abonoFor.tipo === 'CXC'}
          onClose={() => setAbonoFor(null)}
          onSubmit={handleAbono}
        />
      )}
    </div>
  );
}
