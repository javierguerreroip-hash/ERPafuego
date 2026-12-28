import { useEffect, useRef, useState } from 'react';
import {
  ARTICULO_CATEGORIAS,
  ARTICULO_CATEGORIA_LABELS,
  CONDICIONES_PAGO,
  CONDICION_PAGO_LABELS,
  compraAgregarLineasSchema,
  compraBatchSchema,
  type ArticuloCategoria,
  type ArticuloDTO,
  type BandejaItemDTO,
  type CompraBatchInput,
  type CompraDTO,
  type CondicionPago,
  type FacturaBorradorDTO,
  type FacturaEstadoDTO,
  type ProveedorDTO,
} from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePeriodFilter } from '../hooks/usePeriodFilter';
import { PeriodPickerControls } from '../components/PeriodPickerControls';
import { Modal } from '../components/Modal';
import { FacturaBorradorModal } from '../components/FacturaBorradorModal';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { KpiCard } from '../components/KpiCard';
import { Field, inputClass } from '../components/Field';
import { formatCOP, formatDateOnly, hoyISO, formatCantidad } from '../lib/format';
import { BandejaFacturasModal } from '../components/BandejaFacturasModal';

interface ItemRow {
  // Solo un filtro del selector de Artículo, para encontrarlo más rápido
  // cuando una misma factura/proveedor trae artículos de categorías
  // distintas — no se envía al backend, la categoría real siempre es la
  // del artículo elegido.
  category: ArticuloCategoria | '';
  articuloId: string;
  quantity: string;
  unitPrice: string;
}

const EMPTY_ITEM: ItemRow = { category: '', articuloId: '', quantity: '', unitPrice: '' };

function emptyHeader() {
  return {
    proveedorId: '',
    fecha: hoyISO(),
    facturaNumero: '',
    condicionPago: 'CONTADO' as CondicionPago,
    fechaVencimiento: '',
  };
}

export function ComprasPage() {
  const { token, user } = useAuth();
  const readOnly = user?.role === 'CONSULTA';
  const filter = usePeriodFilter('MES');
  const { start, end } = filter;
  const [compras, setCompras] = useState<CompraDTO[]>([]);
  const [articulos, setArticulos] = useState<ArticuloDTO[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  // Propuesta 006: true cuando el formulario agrega líneas a una factura ya registrada.
  const [agregandoFactura, setAgregandoFactura] = useState(false);
  const [header, setHeader] = useState(emptyHeader());
  const [items, setItems] = useState<ItemRow[]>([{ ...EMPTY_ITEM }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deletingCompra, setDeletingCompra] = useState<CompraDTO | null>(null);

  // Propuesta 005: compra leída de la factura electrónica (.zip o .xml).
  const archivoFacturaRef = useRef<HTMLInputElement>(null);
  const [leyendoFactura, setLeyendoFactura] = useState(false);
  const [errorFactura, setErrorFactura] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<FacturaBorradorDTO | null>(null);
  // Propuesta 005 (etapa 3): bandeja de facturas pendientes.
  const [bandeja, setBandeja] = useState<BandejaItemDTO[]>([]);
  const [bandejaAbierta, setBandejaAbierta] = useState(false);
  // Factura de la bandeja que se está revisando (null si el borrador viene de "Cargar factura").
  const [bandejaIdActual, setBandejaIdActual] = useState<string | null>(null);
  // Archivo original (zip/xml) de la factura leída: se guarda como respaldo al confirmar.
  const [archivoFactura, setArchivoFactura] = useState<{
    nombreArchivo: string;
    contenidoBase64: string;
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [comprasData, articulosData, proveedoresData] = await Promise.all([
        apiFetch<CompraDTO[]>(`/compras?start=${start}&end=${end}`, { token }),
        apiFetch<ArticuloDTO[]>('/articulos', { token }),
        apiFetch<ProveedorDTO[]>('/proveedores', { token }),
      ]);
      setCompras(comprasData);
      setArticulos(articulosData);
      setProveedores(proveedoresData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar las compras');
    } finally {
      setLoading(false);
    }
  }

  async function cargarBandeja() {
    try {
      setBandeja(await apiFetch<BandejaItemDTO[]>('/compras/bandeja', { token }));
    } catch {
      // La bandeja es opcional: si falla, el resto de Compras sigue funcionando.
    }
  }

  async function revisarDeBandeja(item: BandejaItemDTO) {
    try {
      const data = await apiFetch<FacturaBorradorDTO>(`/compras/bandeja/${item.id}/borrador`, { token });
      setArchivoFactura(null);
      setBandejaIdActual(item.id);
      setBorrador(data);
      setBandejaAbierta(false);
    } catch (err) {
      setErrorFactura(err instanceof Error ? err.message : 'No se pudo abrir la factura');
      await cargarBandeja();
    }
  }

  // Cierra el borrador de una factura de la bandeja y vuelve a la lista.
  function cerrarBorrador() {
    setBorrador(null);
    if (bandejaIdActual) {
      setBandejaIdActual(null);
      setBandejaAbierta(true);
      void cargarBandeja();
    }
  }

  useEffect(() => {
    void cargarBandeja();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end]);

  const activeArticulos = articulos.filter((a) => a.active);
  const activeProveedores = proveedores.filter((p) => p.active);

  const filteredCompras = compras.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.articuloNombre.toLowerCase().includes(q) ||
      c.proveedorNombre.toLowerCase().includes(q) ||
      c.facturaNumero.toLowerCase().includes(q)
    );
  });

  const totalCompras = filteredCompras.reduce((sum, c) => sum + c.totalValue, 0);

  // Propuesta 006: abre el formulario con el encabezado de una factura ya
  // registrada (bloqueado) para agregarle las líneas que faltan.
  function openAgregarLineas(compra: CompraDTO) {
    setHeader({
      proveedorId: compra.proveedorId,
      fecha: compra.fecha.slice(0, 10),
      facturaNumero: compra.facturaNumero,
      condicionPago: compra.condicionPago,
      fechaVencimiento: compra.fechaVencimiento ? compra.fechaVencimiento.slice(0, 10) : '',
    });
    setItems([{ ...EMPTY_ITEM }]);
    setFormError(null);
    setAgregandoFactura(true);
    setShowForm(true);
  }

  function openCreate() {
    setAgregandoFactura(false);
    setHeader(emptyHeader());
    setItems([{ ...EMPTY_ITEM }]);
    setFormError(null);
    setShowForm(true);
  }

  // Lee el archivo (zip/xml) en base64 y pide al servidor el borrador de la compra.
  async function handleArchivoFactura(file: File) {
    setErrorFactura(null);
    if (file.size > 4 * 1024 * 1024) {
      setErrorFactura('El archivo pesa más de 4 MB.');
      return;
    }
    setLeyendoFactura(true);
    try {
      const contenidoBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const resultado = String(reader.result ?? '');
          resolve(resultado.slice(resultado.indexOf(',') + 1));
        };
        reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
        reader.readAsDataURL(file);
      });
      const data = await apiFetch<FacturaBorradorDTO>('/compras/factura/leer', {
        method: 'POST',
        token,
        body: { nombreArchivo: file.name, contenidoBase64 },
      });
      setArchivoFactura({ nombreArchivo: file.name, contenidoBase64 });
      setBorrador(data);
    } catch (err) {
      setErrorFactura(err instanceof Error ? err.message : 'No se pudo leer la factura');
    } finally {
      setLeyendoFactura(false);
      if (archivoFacturaRef.current) archivoFacturaRef.current.value = '';
    }
  }

  async function handleBorradorGuardado(created: CompraDTO[]) {
    setCompras((prev) => [...created, ...prev]);
    cerrarBorrador();
    // El "último precio de compra" de los artículos afectados cambió — refresca el catálogo.
    const articulosData = await apiFetch<ArticuloDTO[]>('/articulos', { token });
    setArticulos(articulosData);
  }

  // Descarga el archivo de respaldo (zip/xml) de una factura.
  async function descargarArchivo(compra: CompraDTO) {
    try {
      const r = await apiFetch<{ nombreArchivo: string; mimeType: string; contenidoBase64: string }>(
        `/compras/factura-archivo?proveedorId=${encodeURIComponent(compra.proveedorId)}&facturaNumero=${encodeURIComponent(compra.facturaNumero)}`,
        { token },
      );
      const binario = atob(r.contenidoBase64);
      const bytes = new Uint8Array(binario.length);
      for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: r.mimeType }));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = r.nombreArchivo;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el archivo');
    }
  }

  function updateItem(index: number, patch: Partial<ItemRow>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addItem() {
    setItems((prev) => [...prev, { ...EMPTY_ITEM }]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  const grandTotal = items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  async function handleSubmit() {
    setFormError(null);

    const payload: CompraBatchInput = {
      proveedorId: header.proveedorId,
      fecha: header.fecha,
      facturaNumero: header.facturaNumero,
      condicionPago: header.condicionPago,
      fechaVencimiento: header.condicionPago === 'CREDITO' ? header.fechaVencimiento || null : null,
      items: items.map((item) => ({
        articuloId: item.articuloId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    };

    // Propuesta 006: avisos antes de agregar líneas a una factura ya registrada.
    if (agregandoFactura) {
      const delaFactura = compras.filter(
        (c) => c.proveedorId === header.proveedorId && c.facturaNumero === header.facturaNumero,
      );
      const repetidos = [
        ...new Set(
          payload.items
            .map((i) => delaFactura.find((c) => c.articuloId === i.articuloId))
            .filter((c): c is CompraDTO => Boolean(c))
            .map((c) => c.articuloNombre),
        ),
      ];
      if (
        repetidos.length > 0 &&
        !window.confirm(
          `Esta factura ya tiene: ${repetidos.join(', ')}. ¿Quieres agregar esa línea otra vez?`,
        )
      ) {
        return;
      }
      if (header.condicionPago === 'CREDITO') {
        try {
          const estado = await apiFetch<FacturaEstadoDTO>(
            `/compras/factura-estado?proveedorId=${encodeURIComponent(header.proveedorId)}&facturaNumero=${encodeURIComponent(header.facturaNumero)}`,
            { token },
          );
          if (estado.pagada) {
            const agregado = payload.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
            if (
              !window.confirm(
                `Esta factura a crédito ya estaba pagada (${formatCOP(estado.abonado)} abonados). Al agregar estas líneas (${formatCOP(agregado)}) quedará un saldo pendiente de ${formatCOP(agregado)} en Cartera. ¿Quieres continuar?`,
              )
            ) {
              return;
            }
          }
        } catch {
          // Si no se puede consultar el estado, se sigue: es solo un aviso.
        }
      }
    }

    const parsed = agregandoFactura
      ? compraAgregarLineasSchema.safeParse({
          proveedorId: payload.proveedorId,
          facturaNumero: payload.facturaNumero,
          items: payload.items,
        })
      : compraBatchSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<CompraDTO[]>(
        agregandoFactura ? '/compras/agregar-lineas' : '/compras',
        { method: 'POST', body: parsed.data, token },
      );
      setCompras((prev) => [...created, ...prev]);
      // El "último precio de compra" de los artículos afectados cambió — refresca el catálogo.
      const articulosData = await apiFetch<ArticuloDTO[]>('/articulos', { token });
      setArticulos(articulosData);
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar la compra');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Registro de Compras</h1>
          <p className="text-sm text-neutral-500">
            Cada factura puede tener varios ítems; el último precio de compra del artículo se
            actualiza automáticamente.
          </p>
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <input
              ref={archivoFacturaRef}
              type="file"
              accept=".zip,.xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleArchivoFactura(file);
              }}
            />
            <button
              onClick={() => {
                void cargarBandeja();
                setBandejaAbierta(true);
              }}
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Bandeja de facturas{bandeja.length > 0 ? ` (${bandeja.length})` : ''}
            </button>
            <button
              onClick={() => archivoFacturaRef.current?.click()}
              disabled={leyendoFactura}
              className="rounded-md border border-orange-600 px-4 py-2 text-sm font-medium text-orange-700 hover:bg-orange-50 disabled:opacity-60"
            >
              {leyendoFactura ? 'Leyendo factura…' : 'Cargar factura (zip o xml)'}
            </button>
            <button
              onClick={openCreate}
              className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
            >
              Nueva compra
            </button>
          </div>
        )}
      </div>

      <PeriodPickerControls filter={filter} />

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {errorFactura && <p className="mb-4 text-sm text-red-600">{errorFactura}</p>}

      <div className="mb-4 max-w-xs">
        <KpiCard label="Total de compras" value={totalCompras} highlight />
      </div>

      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por artículo, proveedor o factura…"
          className={`${inputClass} max-w-sm`}
        />
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-500">
            <tr>
              <th className="px-4 py-2">Fecha</th>
              <th className="px-4 py-2">Artículo</th>
              <th className="px-4 py-2">Proveedor</th>
              <th className="px-4 py-2">Cantidad</th>
              <th className="px-4 py-2">Precio unitario</th>
              <th className="px-4 py-2">Valor total</th>
              <th className="px-4 py-2">Factura</th>
              <th className="px-4 py-2">Condición</th>
              <th className="px-4 py-2">Vencimiento</th>
              {user?.role === 'ADMINISTRADOR' && <th className="px-4 py-2" />}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-neutral-400">
                  Cargando…
                </td>
              </tr>
            ) : filteredCompras.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-neutral-400">
                  {compras.length === 0
                    ? 'Todavía no hay compras registradas.'
                    : 'Ninguna compra coincide con la búsqueda.'}
                </td>
              </tr>
            ) : (
              filteredCompras.map((compra) => (
                <tr key={compra.id} className="border-t">
                  <td className="px-4 py-2">{formatDateOnly(compra.fecha)}</td>
                  <td className="px-4 py-2">
                    {compra.articuloNombre}{' '}
                    <span className="text-xs text-neutral-400">({compra.articuloCodigo})</span>
                  </td>
                  <td className="px-4 py-2">{compra.proveedorNombre}</td>
                  <td className="px-4 py-2">
                    {formatCantidad(compra.quantity)} {compra.unit}
                  </td>
                  <td className="px-4 py-2">{formatCOP(compra.unitPrice)}</td>
                  <td className="px-4 py-2">{formatCOP(compra.totalValue)}</td>
                  <td className="px-4 py-2">
                    {compra.facturaNumero}
                    {!readOnly && (
                      <button
                        onClick={() => openAgregarLineas(compra)}
                        className="ml-2 text-xs text-orange-600 hover:underline"
                      >
                        Agregar líneas
                      </button>
                    )}
                    {compra.tieneArchivo && (
                      <button
                        onClick={() => void descargarArchivo(compra)}
                        className="ml-2 text-xs text-orange-600 hover:underline"
                      >
                        Ver archivo
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-2">{CONDICION_PAGO_LABELS[compra.condicionPago]}</td>
                  <td className="px-4 py-2">
                    {compra.fechaVencimiento ? formatDateOnly(compra.fechaVencimiento) : '—'}
                  </td>
                  {user?.role === 'ADMINISTRADOR' && (
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => setDeletingCompra(compra)}
                        className="text-red-600 hover:underline"
                      >
                        Eliminar
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal
          title={agregandoFactura ? 'Agregar líneas a la factura' : 'Nueva compra'}
          onClose={() => setShowForm(false)}
        >
          <div className="space-y-4">
            {agregandoFactura && (
              <p className="rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">
                Estás agregando líneas a una factura ya registrada. El encabezado no se puede
                cambiar y las líneas que ya están guardadas no se tocan.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Proveedor">
                <select
                  value={header.proveedorId}
                  onChange={(e) => setHeader({ ...header, proveedorId: e.target.value })}
                  disabled={agregandoFactura}
                  className={inputClass}
                >
                  <option value="">Selecciona…</option>
                  {activeProveedores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Fecha">
                <input
                  type="date"
                  value={header.fecha}
                  onChange={(e) => setHeader({ ...header, fecha: e.target.value })}
                  disabled={agregandoFactura}
                  className={inputClass}
                />
              </Field>
              <Field label="Número de factura">
                <input
                  value={header.facturaNumero}
                  onChange={(e) => setHeader({ ...header, facturaNumero: e.target.value })}
                  disabled={agregandoFactura}
                  className={inputClass}
                />
              </Field>
              <Field label="Condición de pago">
                <select
                  value={header.condicionPago}
                  onChange={(e) =>
                    setHeader({ ...header, condicionPago: e.target.value as CondicionPago })
                  }
                  disabled={agregandoFactura}
                  className={inputClass}
                >
                  {CONDICIONES_PAGO.map((c) => (
                    <option key={c} value={c}>
                      {CONDICION_PAGO_LABELS[c]}
                    </option>
                  ))}
                </select>
              </Field>
              {header.condicionPago === 'CREDITO' && (
                <Field label="Fecha de vencimiento">
                  <input
                    type="date"
                    value={header.fechaVencimiento}
                    onChange={(e) => setHeader({ ...header, fechaVencimiento: e.target.value })}
                    disabled={agregandoFactura}
                    className={inputClass}
                  />
                </Field>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-700">Ítems de la compra</span>
                <button onClick={addItem} className="text-sm text-orange-600 hover:underline">
                  + Agregar ítem
                </button>
              </div>
              <div className="space-y-2">
                {items.map((item, index) => {
                  const subtotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
                  const articuloSeleccionado = activeArticulos.find((a) => a.id === item.articuloId);
                  const unidad = articuloSeleccionado?.unit;
                  const articulosDeCategoria = item.category
                    ? activeArticulos.filter((a) => a.category === item.category)
                    : activeArticulos;
                  return (
                    <div key={index} className="rounded-md border border-neutral-200 p-3">
                      <div className="grid grid-cols-12 gap-2">
                        <select
                          value={item.category}
                          onChange={(e) => {
                            const category = e.target.value as ArticuloCategoria | '';
                            const articuloActual = activeArticulos.find((a) => a.id === item.articuloId);
                            const sigueValido = !category || articuloActual?.category === category;
                            updateItem(index, {
                              category,
                              articuloId: sigueValido ? item.articuloId : '',
                            });
                          }}
                          className={`${inputClass} col-span-3`}
                        >
                          <option value="">Categoría…</option>
                          {ARTICULO_CATEGORIAS.map((cat) => (
                            <option key={cat} value={cat}>
                              {ARTICULO_CATEGORIA_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={item.articuloId}
                          onChange={(e) => updateItem(index, { articuloId: e.target.value })}
                          className={`${inputClass} col-span-4`}
                        >
                          <option value="">Artículo…</option>
                          {articulosDeCategoria.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.code}) — {a.unit}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={unidad ? `Cantidad (${unidad})` : 'Cantidad'}
                          value={item.quantity}
                          onChange={(e) => updateItem(index, { quantity: e.target.value })}
                          className={`${inputClass} col-span-2`}
                        />
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={unidad ? `Precio por ${unidad}` : 'Precio unitario'}
                          value={item.unitPrice}
                          onChange={(e) => updateItem(index, { unitPrice: e.target.value })}
                          className={`${inputClass} col-span-2`}
                        />
                        <button
                          onClick={() => removeItem(index)}
                          disabled={items.length === 1}
                          className="col-span-1 text-neutral-400 hover:text-red-600 disabled:opacity-30"
                          aria-label="Quitar ítem"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-neutral-500">
                        <span>
                          {unidad ? (
                            <>
                              Unidad de medida: <span className="font-medium text-neutral-700">{unidad}</span>{' '}
                              — la cantidad y el precio unitario son por {unidad}.
                            </>
                          ) : (
                            'Selecciona un artículo para ver su unidad de medida.'
                          )}
                        </span>
                        <span>Subtotal: {formatCOP(subtotal)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-right text-sm font-medium text-neutral-900">
                Total: {formatCOP(grandTotal)}
              </p>
            </div>

            {formError && <p className="text-sm text-red-600">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowForm(false)}
                className="rounded-md px-4 py-2 text-sm text-neutral-600"
              >
                Cancelar
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting
                  ? 'Guardando…'
                  : agregandoFactura
                    ? 'Agregar líneas'
                    : 'Guardar compra'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {bandejaAbierta && (
        <BandejaFacturasModal
          items={bandeja}
          token={token}
          onRefresh={cargarBandeja}
          onRevisar={revisarDeBandeja}
          onClose={() => setBandejaAbierta(false)}
        />
      )}

      {borrador && (archivoFactura || bandejaIdActual) && (
        <FacturaBorradorModal
          borrador={borrador}
          archivo={archivoFactura ?? undefined}
          bandejaId={bandejaIdActual ?? undefined}
          articulos={articulos}
          proveedores={proveedores}
          token={token}
          onClose={cerrarBorrador}
          onSaved={handleBorradorGuardado}
          onProveedorCreado={(p) => setProveedores((prev) => [...prev, p])}
        />
      )}

      {deletingCompra && (
        <ConfirmDeleteModal
          title="Eliminar compra"
          message={`Vas a eliminar definitivamente la compra de "${deletingCompra.articuloNombre}" a ${deletingCompra.proveedorNombre} (factura ${deletingCompra.facturaNumero}, ${formatDateOnly(deletingCompra.fecha)}). El último precio de compra del artículo se recalcula automáticamente.`}
          onConfirm={async (password) => {
            await apiFetch(`/compras/${deletingCompra.id}`, {
              method: 'DELETE',
              body: { password },
              token,
            });
            setDeletingCompra(null);
            await loadAll();
          }}
          onClose={() => setDeletingCompra(null)}
        />
      )}
    </div>
  );
}
