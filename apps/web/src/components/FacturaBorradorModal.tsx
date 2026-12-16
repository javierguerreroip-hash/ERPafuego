import { useState } from 'react';
import {
  ARTICULO_CATEGORIAS,
  ARTICULO_CATEGORIA_LABELS,
  CONDICIONES_PAGO,
  CONDICION_PAGO_LABELS,
  compraAgregarLineasSchema,
  compraBatchSchema,
  type ArticuloCategoria,
  type ArticuloDTO,
  type CompraBatchInput,
  type CompraDTO,
  type CondicionPago,
  type FacturaBorradorDTO,
  type FacturaConversionDTO,
  type FacturaEstadoDTO,
  type ProveedorDTO,
} from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { Field, inputClass } from './Field';
import { formatCOP } from '../lib/format';

// Propuesta 005 (etapa 1): borrador de compra leído de la factura electrónica.
// Nada se guarda hasta que el usuario revisa y confirma; el guardado es el
// mismo de Compras (POST /compras).

interface LineaState {
  incluir: boolean;
  descripcion: string;
  codigoProveedor: string;
  codigoUnidadFactura: string;
  cantidadFactura: number;
  costoLinea: number;
  esImpuestoSinLinea: boolean;
  articuloId: string;
  unidad: string;
  cantidad: string;
  precio: string;
  ultimoPrecio: number | null;
  alertas: string[];
  // La línea trae algo dudoso (unidades, peso…): el usuario debe revisarla
  // (editar o pulsar "Está bien") antes de poder guardar.
  confirmar: boolean;
  sugerido: boolean;
  // El artículo viene de la memoria del proveedor.
  recordado: boolean;
  // El artículo elegido ya está en la factura registrada (propuesta 006).
  repetida: boolean;
  // Cantidad que calculó el sistema (null = no pudo) y equivalencia recordada:
  // sirven para saber si el usuario corrigió la cantidad y recordarlo.
  cantidadAuto: number | null;
  equivalenciaActual: number | null;
  cargando: boolean;
}

// Si el usuario corrigió la cantidad que calculó el sistema (o el sistema no pudo
// calcularla), se recuerda cuántas unidades del artículo trae cada unidad de la
// factura; si no la tocó, se conserva la equivalencia que ya había (si había).
function equivalenciaParaRecordar(l: LineaState): number | null {
  const cantidad = Number(l.cantidad);
  const corregida =
    l.cantidadAuto === null || Math.abs(cantidad - l.cantidadAuto) > 0.0005;
  if (corregida && cantidad > 0 && l.cantidadFactura > 0) {
    return Math.round((cantidad / l.cantidadFactura) * 1e6) / 1e6;
  }
  return l.equivalenciaActual;
}

export function FacturaBorradorModal({
  borrador,
  articulos,
  proveedores,
  token,
  archivo,
  bandejaId,
  onClose,
  onSaved,
  onProveedorCreado,
}: {
  borrador: FacturaBorradorDTO;
  // Archivo original (zip/xml) en base64: se guarda como respaldo con la compra.
  // Si la factura viene de la bandeja no se envía: el servidor lo toma de allí.
  archivo?: { nombreArchivo: string; contenidoBase64: string };
  bandejaId?: string;
  articulos: ArticuloDTO[];
  proveedores: ProveedorDTO[];
  token: string | null;
  onClose: () => void;
  onSaved: (created: CompraDTO[]) => void;
  onProveedorCreado: (proveedor: ProveedorDTO) => void;
}) {
  const [header, setHeader] = useState({
    proveedorId: borrador.proveedorId ?? '',
    fecha: borrador.fecha,
    facturaNumero: borrador.numero,
    condicionPago: borrador.condicionPago as CondicionPago,
    fechaVencimiento: borrador.fechaVencimiento ?? '',
  });
  const [lineas, setLineas] = useState<LineaState[]>(
    borrador.lineas.map((l) => ({
      // Si la factura ya está registrada, solo se marcan las líneas cuyo artículo
      // aún no está en ella (propuesta 006).
      incluir: !l.yaEnFactura,
      descripcion: l.descripcion,
      codigoProveedor: l.codigoProveedor,
      codigoUnidadFactura: l.codigoUnidadFactura,
      cantidadFactura: l.cantidadFactura,
      costoLinea: l.costoLinea,
      esImpuestoSinLinea: l.esImpuestoSinLinea,
      articuloId: l.articuloId ?? '',
      unidad: l.articuloUnidad ?? '',
      cantidad: l.cantidad === null ? '' : String(l.cantidad),
      precio: l.precioUnitario === null ? '' : String(l.precioUnitario),
      ultimoPrecio: l.ultimoPrecio,
      alertas: l.alertas,
      confirmar: l.requiereConfirmacion,
      sugerido: l.articuloId !== null && !l.recordado,
      recordado: l.recordado,
      repetida: l.yaEnFactura,
      cantidadAuto: l.cantidad,
      equivalenciaActual: l.equivalencia,
      cargando: false,
    })),
  );
  const [categoriaNueva, setCategoriaNueva] = useState<ArticuloCategoria>('MATERIA_PRIMA');
  const [creandoProveedor, setCreandoProveedor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeArticulos = articulos.filter((a) => a.active);
  const activeProveedores = proveedores.filter((p) => p.active);

  function actualizar(index: number, patch: Partial<LineaState>) {
    setLineas((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  async function cambiarArticulo(index: number, articuloId: string) {
    const linea = lineas[index];
    if (!articuloId) {
      actualizar(index, {
        articuloId: '',
        unidad: '',
        cantidad: '',
        precio: '',
        ultimoPrecio: null,
        alertas: [],
        confirmar: true,
        sugerido: false,
        recordado: false,
        repetida: false,
        cantidadAuto: null,
        equivalenciaActual: null,
      });
      return;
    }
    // Si ese artículo ya está en la factura registrada, la línea se desmarca y se avisa.
    const repetida = borrador.articulosEnFactura.includes(articuloId);
    actualizar(index, {
      articuloId,
      sugerido: false,
      recordado: false,
      repetida,
      ...(repetida ? { incluir: false } : {}),
      cargando: true,
    });
    try {
      const r = await apiFetch<FacturaConversionDTO>('/compras/factura/convertir', {
        method: 'POST',
        token,
        body: {
          articuloId,
          descripcion: linea.descripcion,
          cantidadFactura: linea.cantidadFactura,
          codigoUnidadFactura: linea.codigoUnidadFactura,
          costoLinea: linea.costoLinea,
          proveedorId: header.proveedorId || undefined,
        },
      });
      actualizar(index, {
        unidad: r.articuloUnidad,
        cantidad: r.cantidad === null ? '' : String(r.cantidad),
        precio: r.precioUnitario === null ? '' : String(r.precioUnitario),
        ultimoPrecio: r.ultimoPrecio,
        alertas: r.alertas,
        confirmar: r.requiereConfirmacion,
        cantidadAuto: r.cantidad,
        equivalenciaActual: null,
        cargando: false,
      });
    } catch (err) {
      actualizar(index, { cargando: false });
      setError(err instanceof Error ? err.message : 'No se pudo convertir la línea');
    }
  }

  async function crearProveedor() {
    setError(null);
    setCreandoProveedor(true);
    try {
      const creado = await apiFetch<ProveedorDTO>('/proveedores', {
        method: 'POST',
        token,
        body: {
          name: borrador.proveedorNombre,
          identificacion: borrador.proveedorNit,
          telefono: '',
          correo: '',
          categoria: categoriaNueva,
        },
      });
      onProveedorCreado(creado);
      setHeader((h) => ({ ...h, proveedorId: creado.id }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el proveedor');
    } finally {
      setCreandoProveedor(false);
    }
  }

  const incluidas = lineas.filter((l) => l.incluir);
  const totalBorrador = incluidas.reduce(
    (s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio) || 0),
    0,
  );
  const diferencia = totalBorrador - borrador.totalFactura;
  const pendientes = incluidas.filter((l) => l.confirmar).length;

  async function handleSave() {
    setError(null);
    if (borrador.yaRegistrada && !borrador.facturaRegistrada) {
      setError('Esta factura ya está registrada para este proveedor.');
      return;
    }
    if (!header.proveedorId) {
      setError('Elige o crea el proveedor antes de guardar.');
      return;
    }
    if (pendientes > 0) {
      setError(`Revisa las ${pendientes} línea(s) marcadas en naranja (corrige o pulsa "Está bien").`);
      return;
    }

    const payload: CompraBatchInput = {
      proveedorId: header.proveedorId,
      fecha: header.fecha,
      facturaNumero: header.facturaNumero,
      condicionPago: header.condicionPago,
      fechaVencimiento: header.condicionPago === 'CREDITO' ? header.fechaVencimiento || null : null,
      items: incluidas.map((l) => ({
        articuloId: l.articuloId,
        quantity: Number(l.cantidad),
        unitPrice: Number(l.precio),
      })),
      // Lo que se confirmó queda recordado para este proveedor.
      aprendizajes: incluidas
        .filter((l) => l.articuloId)
        .map((l) => ({
          codigoProveedor: l.codigoProveedor,
          descripcion: l.descripcion,
          articuloId: l.articuloId,
          equivalencia: equivalenciaParaRecordar(l),
        })),
      archivo,
      bandejaId,
    };
    // Factura ya registrada: se agregan solo las líneas que faltan, con el
    // encabezado de la factura existente (propuesta 006).
    const agregando = borrador.yaRegistrada && borrador.facturaRegistrada !== null;
    if (agregando && borrador.facturaRegistrada) {
      // Aviso: factura a crédito que ya estaba pagada → quedará saldo pendiente.
      if (borrador.facturaRegistrada.condicionPago === 'CREDITO') {
        try {
          const estado = await apiFetch<FacturaEstadoDTO>(
            `/compras/factura-estado?proveedorId=${encodeURIComponent(payload.proveedorId)}&facturaNumero=${encodeURIComponent(borrador.facturaRegistrada.facturaNumero)}`,
            { token },
          );
          if (estado.pagada) {
            const agregado = payload.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
            const seguir = window.confirm(
              `Esta factura a crédito ya estaba pagada (${formatCOP(estado.abonado)} abonados). Al agregar estas líneas (${formatCOP(agregado)}) quedará un saldo pendiente de ${formatCOP(agregado)} en Cartera. ¿Quieres continuar?`,
            );
            if (!seguir) return;
          }
        } catch {
          // Si no se puede consultar el estado, se sigue: es solo un aviso.
        }
      }
      const agregar = compraAgregarLineasSchema.safeParse({
        proveedorId: payload.proveedorId,
        facturaNumero: borrador.facturaRegistrada.facturaNumero,
        items: payload.items,
        aprendizajes: payload.aprendizajes,
        bandejaId,
      });
      if (!agregar.success) {
        setError(agregar.error.issues[0]?.message ?? 'Datos inválidos');
        return;
      }
      setSubmitting(true);
      try {
        const created = await apiFetch<CompraDTO[]>('/compras/agregar-lineas', {
          method: 'POST',
          body: agregar.data,
          token,
        });
        onSaved(created);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al agregar las líneas');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = compraBatchSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<CompraDTO[]>('/compras', {
        method: 'POST',
        body: parsed.data,
        token,
      });
      onSaved(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la compra');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">
            Compra leída de la factura {borrador.numero}
          </h2>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="text-neutral-400 hover:text-neutral-600"
          >
            ✕
          </button>
        </div>
        <p className="mb-4 text-sm text-neutral-500">
          Revisa el borrador. Nada se guarda hasta que pulses "Guardar compra". El costo de cada
          línea incluye el impuesto y los descuentos de la factura.
        </p>

        {borrador.alertas.length > 0 && (
          <ul className="mb-4 space-y-1 rounded-md border border-orange-300 bg-orange-50 p-3 text-sm text-orange-800">
            {borrador.alertas.map((a, i) => (
              <li key={i}>⚠ {a}</li>
            ))}
          </ul>
        )}

        {!borrador.proveedorId && !header.proveedorId && (
          <div className="mb-4 rounded-md border border-neutral-300 p-3 text-sm">
            <p className="mb-2 text-neutral-700">
              Proveedor nuevo: <strong>{borrador.proveedorNombre}</strong> (NIT {borrador.proveedorNit})
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoriaNueva}
                onChange={(e) => setCategoriaNueva(e.target.value as ArticuloCategoria)}
                className={`${inputClass} max-w-xs`}
              >
                {ARTICULO_CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {ARTICULO_CATEGORIA_LABELS[c]}
                  </option>
                ))}
              </select>
              <button
                onClick={crearProveedor}
                disabled={creandoProveedor}
                className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {creandoProveedor ? 'Creando…' : 'Crear proveedor'}
              </button>
              <span className="text-xs text-neutral-500">
                o elige uno ya registrado en el selector de abajo.
              </span>
            </div>
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Field label="Proveedor">
            <select
              value={header.proveedorId}
              onChange={(e) => setHeader({ ...header, proveedorId: e.target.value })}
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
          <Field label="Fecha de la compra">
            <input
              type="date"
              value={header.fecha}
              onChange={(e) => setHeader({ ...header, fecha: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Número de factura">
            <input
              value={header.facturaNumero}
              onChange={(e) => setHeader({ ...header, facturaNumero: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Condición de pago">
            <select
              value={header.condicionPago}
              onChange={(e) =>
                setHeader({ ...header, condicionPago: e.target.value as CondicionPago })
              }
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
                className={inputClass}
              />
            </Field>
          )}
        </div>

        <div className="space-y-2">
          {lineas.map((l, index) => {
            const subtotal = (Number(l.cantidad) || 0) * (Number(l.precio) || 0);
            const marcada = l.incluir && l.confirmar;
            return (
              <div
                key={index}
                className={`rounded-md border p-3 ${
                  !l.incluir
                    ? 'border-neutral-200 bg-neutral-50 opacity-60'
                    : marcada
                      ? 'border-orange-400 bg-orange-50'
                      : 'border-neutral-200'
                }`}
              >
                <div className="mb-2 flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium text-neutral-900">{l.descripcion}</p>
                    <p className="text-xs text-neutral-500">
                      En la factura: {l.cantidadFactura} · costo de la línea (con impuesto){' '}
                      {formatCOP(l.costoLinea)}
                    </p>
                  </div>
                  <label className="flex shrink-0 items-center gap-1 text-xs text-neutral-600">
                    <input
                      type="checkbox"
                      checked={l.incluir}
                      onChange={(e) => actualizar(index, { incluir: e.target.checked })}
                    />
                    Incluir
                  </label>
                </div>

                {l.repetida && (
                  <p className="mt-1 text-xs text-orange-700">
                    Este artículo ya está en la factura registrada, por eso la línea quedó sin
                    incluir. Márcala solo si la factura trae ese artículo dos veces.
                  </p>
                )}

                {l.incluir && (
                  <>
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        value={l.articuloId}
                        onChange={(e) => cambiarArticulo(index, e.target.value)}
                        className={`${inputClass} col-span-6`}
                      >
                        <option value="">Elige el artículo…</option>
                        {activeArticulos.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.code}) — {a.unit}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder={l.unidad ? `Cantidad (${l.unidad})` : 'Cantidad'}
                        value={l.cantidad}
                        onChange={(e) => actualizar(index, { cantidad: e.target.value, confirmar: false })}
                        className={`${inputClass} col-span-3`}
                      />
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder={l.unidad ? `Precio por ${l.unidad}` : 'Precio'}
                        value={l.precio}
                        onChange={(e) => actualizar(index, { precio: e.target.value, confirmar: false })}
                        className={`${inputClass} col-span-3`}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-neutral-500">
                      <span>
                        {l.cargando
                          ? 'Calculando…'
                          : l.recordado
                            ? 'Artículo recordado de compras anteriores de este proveedor.'
                          : l.sugerido
                            ? 'Artículo sugerido por parecido de nombre: confírmalo o cámbialo.'
                            : l.ultimoPrecio !== null
                              ? `Última compra: ${formatCOP(l.ultimoPrecio)} por ${l.unidad}`
                              : ''}
                      </span>
                      <span>Subtotal: {formatCOP(subtotal)}</span>
                    </div>
                    {l.alertas.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs text-orange-800">
                        {l.alertas.map((a, i) => (
                          <li key={i}>⚠ {a}</li>
                        ))}
                      </ul>
                    )}
                    {l.confirmar && l.articuloId && l.cantidad && l.precio && (
                      <button
                        onClick={() => actualizar(index, { confirmar: false })}
                        className="mt-2 rounded-md border border-orange-500 px-2 py-1 text-xs text-orange-700 hover:bg-orange-100"
                      >
                        Está bien
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 text-right text-sm">
          <p className="font-medium text-neutral-900">Total del borrador: {formatCOP(totalBorrador)}</p>
          <p className="text-neutral-500">
            Total de la factura: {formatCOP(borrador.totalFactura)}
            {Math.abs(diferencia) >= 1 && (
              <span className={Math.abs(diferencia) > 100 ? ' text-orange-700' : ''}>
                {' '}
                (diferencia {formatCOP(diferencia)})
              </span>
            )}
          </p>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-4 flex items-center justify-end gap-2">
          {pendientes > 0 && (
            <span className="mr-2 text-xs text-orange-700">{pendientes} línea(s) por revisar</span>
          )}
          <button onClick={onClose} className="rounded-md px-4 py-2 text-sm text-neutral-600">
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={submitting || (borrador.yaRegistrada && !borrador.facturaRegistrada)}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {submitting
              ? 'Guardando…'
              : borrador.yaRegistrada
                ? 'Agregar líneas a la factura'
                : 'Guardar compra'}
          </button>
        </div>
      </div>
    </div>
  );
}
