import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  COTIZACION_CONDICIONES_DEFAULT,
  COTIZACION_MAX_OPCIONES,
  COTIZACION_ICONOS,
  COTIZACION_ICONO_LABELS,
  ETAPA_NEGOCIO_LABELS,
  compararCotizaciones,
  cotizacionSchema,
  type ClienteDTO,
  type CotizacionAlternativaInput,
  type CotizacionCambioDTO,
  type CotizacionDTO,
  type CotizacionIcono,
  type CotizacionInput,
  type CotizacionItemInput,
  type CotizacionLineaInput,
  type CotizacionVersionDTO,
  type OpcionMenuDTO,
  type TaxRateDTO,
  type VendedorDisponibleDTO,
} from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { generarPdfCotizacion, generateCotizacionPDF } from '../lib/cotizacion-pdf';
import { CotizacionHistorialModal, ListaCambios } from '../components/CotizacionHistorialModal';
import { Modal } from '../components/Modal';
import { Field, inputClass } from '../components/Field';
import { formatCOP } from '../lib/format';

function emptyLinea(): CotizacionLineaInput {
  return { descripcion: '', cantidad: 1, valorUnitario: 0 };
}

function emptyForm(): CotizacionInput {
  return {
    fecha: new Date().toISOString().slice(0, 10),
    asunto: '',
    lugar: '',
    numeroPersonas: 1,
    clienteId: '',
    items: [emptyLinea()],
    logistica: [],
    taxRateId: null,
    descripcion: '',
    condicionesComerciales: COTIZACION_CONDICIONES_DEFAULT,
    vendedorId: '',
    icono: null,
    nombreOpcion1: '',
    alternativas: [],
    opcionPrincipal: 1,
  };
}

// Descripción por defecto de la cotización: la de las opciones de menú
// elegidas (Opciones de Menú → descripción). Con un solo menú es su
// descripción tal cual; con varios, cada una va precedida por el nombre.
// Opción de menú de un ítem: primero por su identificador guardado; si es
// una cotización anterior (sin identificador), por el nombre.
function opcionDelItem(item: CotizacionItemInput, opciones: OpcionMenuDTO[]): OpcionMenuDTO | undefined {
  return (
    (item.opcionMenuId ? opciones.find((o) => o.id === item.opcionMenuId) : undefined) ??
    opciones.find((o) => o.name === item.descripcion)
  );
}

function componerDescripcion(items: CotizacionItemInput[], opciones: OpcionMenuDTO[]): string {
  const vistas = new Set<string>();
  const partes: { nombre: string; descripcion: string }[] = [];
  for (const item of items) {
    const opcion = opcionDelItem(item, opciones);
    if (!opcion || vistas.has(opcion.id)) continue;
    vistas.add(opcion.id);
    if (opcion.description.trim()) {
      partes.push({ nombre: opcion.name, descripcion: opcion.description.trim() });
    }
  }
  if (partes.length === 1) return partes[0].descripcion;
  return partes.map((p) => `${p.nombre}: ${p.descripcion}`).join('\n\n');
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sumaLineas(lineas: CotizacionLineaInput[]): number {
  return round2(lineas.reduce((sum, l) => sum + l.cantidad * l.valorUnitario, 0));
}

// Propuesta 004: la cotización puede traer hasta 5 opciones. La Opción 1 vive
// en los campos de siempre del formulario; las opciones 2 a 5, en
// `alternativas`. Estos dos helpers leen y escriben "una opción" por su
// posición (0 = Opción 1) para que el resto de la pantalla no tenga que
// distinguir dónde está guardada.
interface OpcionForm {
  nombre: string;
  items: CotizacionItemInput[];
  logistica: CotizacionLineaInput[];
  descripcion: string;
  icono: CotizacionIcono | null | undefined;
}

function opcionDeForm(f: CotizacionInput, idx: number): OpcionForm {
  if (idx === 0) {
    return {
      nombre: f.nombreOpcion1,
      items: f.items,
      logistica: f.logistica,
      descripcion: f.descripcion,
      icono: f.icono,
    };
  }
  const a = f.alternativas[idx - 1];
  return {
    nombre: a.nombre,
    items: a.items,
    logistica: a.logistica,
    descripcion: a.descripcion,
    icono: a.icono,
  };
}

function conOpcion(f: CotizacionInput, idx: number, patch: Partial<OpcionForm>): CotizacionInput {
  if (idx === 0) {
    return {
      ...f,
      nombreOpcion1: patch.nombre ?? f.nombreOpcion1,
      items: patch.items ?? f.items,
      logistica: patch.logistica ?? f.logistica,
      descripcion: patch.descripcion ?? f.descripcion,
      icono: 'icono' in patch ? patch.icono : f.icono,
    };
  }
  return {
    ...f,
    alternativas: f.alternativas.map((a, i) => (i === idx - 1 ? { ...a, ...patch } : a)),
  };
}

export function CotizacionesPage() {
  const { token } = useAuth();
  const [view, setView] = useState<'list' | 'form'>('list');
  const [cotizaciones, setCotizaciones] = useState<CotizacionDTO[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRateDTO[]>([]);
  const [clientes, setClientes] = useState<ClienteDTO[]>([]);
  const [vendedores, setVendedores] = useState<VendedorDisponibleDTO[]>([]);
  const [opcionesMenu, setOpcionesMenu] = useState<OpcionMenuDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<CotizacionInput>(emptyForm());
  // null = cotización nueva; si no, la que se está editando.
  const [editing, setEditing] = useState<CotizacionDTO | null>(null);
  // Una vez que la persona escribe en la descripción, dejamos de
  // sobrescribirla al cambiar de menú (hay un botón para restaurarla).
  const [descEditadas, setDescEditadas] = useState<boolean[]>([false]);
  // Posición de la opción que se está editando (0 = Opción 1).
  const [activa, setActiva] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  // Propuesta 003: modificar una cotización ya vendida (motivo + resumen antes de guardar)
  // e historial de versiones.
  const [motivo, setMotivo] = useState('');
  const [confirmando, setConfirmando] = useState<{
    cambios: CotizacionCambioDTO[];
    totalAntes: number;
    totalDespues: number;
  } | null>(null);
  const [historial, setHistorial] = useState<{
    cotizacion: CotizacionDTO;
    versiones: CotizacionVersionDTO[];
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [cotizacionesData, taxRatesData, clientesData, vendedoresData, opcionesData] =
        await Promise.all([
          apiFetch<CotizacionDTO[]>('/cotizaciones', { token }),
          apiFetch<TaxRateDTO[]>('/tax-rates', { token }),
          apiFetch<ClienteDTO[]>('/clientes', { token }),
          apiFetch<VendedorDisponibleDTO[]>('/negocios/vendedores', { token }),
          apiFetch<OpcionMenuDTO[]>('/opciones-menu', { token }),
        ]);
      setCotizaciones(cotizacionesData);
      setTaxRates(taxRatesData.filter((t) => t.active));
      setClientes(clientesData.filter((c) => c.active));
      setVendedores(vendedoresData);
      setOpcionesMenu(opcionesData.filter((o) => o.active));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar las cotizaciones');
    } finally {
      setLoading(false);
    }
  }

  // El error de guardado sale al final del formulario: se lleva a la
  // vista para que no pase desapercibido.
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [formError]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Acceso directo desde la tarjeta del CRM: /cotizaciones?modificar=<id>.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const id = searchParams.get('modificar');
    if (loading || !id) return;
    setSearchParams({}, { replace: true });
    const vendida = cotizaciones.find((c) => c.id === id && c.negocioEtapa === 'GANADO');
    if (vendida) openEditar(vendida);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  function openNueva() {
    setEditing(null);
    setDescEditadas([false]);
    setActiva(0);
    setForm(emptyForm());
    setFormError(null);
    setView('form');
  }

  function openEditar(c: CotizacionDTO) {
    setEditing(c);
    setMotivo('');
    setConfirmando(null);
    // Las cotizaciones anteriores no tienen descripción guardada: se
    // precarga desde los menús de sus ítems (se puede editar o dejar así).
    const descripcion = c.descripcion || componerDescripcion(c.items, opcionesMenu);
    setDescEditadas(c.opciones.map((o) => Boolean(o.descripcion)));
    // Una cotización vendida con varias opciones solo modifica la opción vendida.
    setActiva(c.negocioEtapa === 'GANADO' && c.opciones.length > 1 ? (c.opcionElegida ?? c.opcionPrincipal) - 1 : 0);
    const vincular = (items: CotizacionItemInput[]): CotizacionItemInput[] =>
      items.map((it) => ({
        ...it,
        opcionMenuId: it.opcionMenuId ?? opcionDelItem(it, opcionesMenu)?.id ?? null,
      }));
    setForm({
      fecha: c.fecha.slice(0, 10),
      asunto: c.asunto,
      lugar: c.lugar,
      numeroPersonas: c.numeroPersonas,
      clienteId: c.clienteId ?? '',
      // Cotizaciones anteriores: enlaza cada ítem con su opción de menú por
      // nombre (si el menú ya no existe, queda sin enlazar y hay que elegirlo).
      items: vincular(c.items),
      logistica: c.logistica,
      taxRateId: c.taxRateId,
      descripcion,
      condicionesComerciales: c.condicionesComerciales,
      vendedorId: c.vendedorId ?? '',
      icono: c.icono,
      nombreOpcion1: c.nombreOpcion1,
      alternativas: c.alternativas.map((a) => ({
        ...a,
        items: vincular(a.items),
        descripcion: a.descripcion || componerDescripcion(a.items, opcionesMenu),
      })),
      opcionPrincipal: c.opcionPrincipal,
    });
    setFormError(null);
    setView('form');
  }

  const totalOpciones = 1 + form.alternativas.length;
  // Por si se quitó la última opción mientras estaba seleccionada.
  const idxActiva = Math.min(activa, totalOpciones - 1);
  const opcion = opcionDeForm(form, idxActiva);

  // Cambia los ítems de la opción activa y, si su descripción no se ha editado
  // a mano, la recompone con la de los menús elegidos.
  function applyItems(items: CotizacionItemInput[]) {
    setForm(
      conOpcion(form, idxActiva, {
        items,
        descripcion: descEditadas[idxActiva]
          ? opcion.descripcion
          : componerDescripcion(items, opcionesMenu),
      }),
    );
  }

  function updateItem(index: number, patch: Partial<CotizacionItemInput>) {
    applyItems(opcion.items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updateLogistica(index: number, patch: Partial<CotizacionLineaInput>) {
    setForm(
      conOpcion(form, idxActiva, {
        logistica: opcion.logistica.map((item, i) => (i === index ? { ...item, ...patch } : item)),
      }),
    );
  }

  // Agrega una opción nueva (vacía) o una copia de la que se está editando.
  function agregarOpcion(duplicar: boolean) {
    if (totalOpciones >= COTIZACION_MAX_OPCIONES) {
      setFormError(`Máximo ${COTIZACION_MAX_OPCIONES} opciones por cotización`);
      return;
    }
    setFormError(null);
    const nueva: CotizacionAlternativaInput = duplicar
      ? {
          nombre: opcion.nombre ? `${opcion.nombre} (copia)` : '',
          items: opcion.items.map((i) => ({ ...i })),
          logistica: opcion.logistica.map((l) => ({ ...l })),
          descripcion: opcion.descripcion,
          icono: opcion.icono ?? null,
        }
      : { nombre: '', items: [emptyLinea()], logistica: [], descripcion: '', icono: null };
    setForm({ ...form, alternativas: [...form.alternativas, nueva] });
    setDescEditadas([...descEditadas, duplicar ? Boolean(descEditadas[idxActiva]) : false]);
    setActiva(totalOpciones);
  }

  // Quita la opción activa (queda al menos una). Si era la Opción 1, la 2 pasa
  // a ocupar su lugar. Ajusta cuál es la principal.
  function quitarOpcion() {
    if (totalOpciones <= 1) return;
    let siguiente: CotizacionInput;
    if (idxActiva === 0) {
      const [primera, ...resto] = form.alternativas;
      siguiente = {
        ...form,
        nombreOpcion1: primera.nombre,
        items: primera.items,
        logistica: primera.logistica,
        descripcion: primera.descripcion,
        icono: primera.icono,
        alternativas: resto,
      };
    } else {
      siguiente = { ...form, alternativas: form.alternativas.filter((_, i) => i !== idxActiva - 1) };
    }
    let principal = form.opcionPrincipal;
    if (principal === idxActiva + 1) principal = 1;
    else if (principal > idxActiva + 1) principal -= 1;
    setForm({ ...siguiente, opcionPrincipal: principal });
    setDescEditadas(descEditadas.filter((_, i) => i !== idxActiva));
    setActiva(Math.max(0, idxActiva - 1));
  }

  const filteredCotizaciones = cotizaciones.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.clienteNombre.toLowerCase().includes(q) ||
      c.asunto.toLowerCase().includes(q) ||
      c.vendedorNombre.toLowerCase().includes(q)
    );
  });

  const subtotalItems = sumaLineas(opcion.items);
  const subtotalLogistica = sumaLineas(opcion.logistica);
  const subtotal = round2(subtotalItems + subtotalLogistica);
  const taxRateSeleccionada = taxRates.find((t) => t.id === form.taxRateId);
  const impuestoValor = round2(subtotal * (taxRateSeleccionada?.rate ?? 0));
  const total = round2(subtotal + impuestoValor);

  async function handleSubmit() {
    setFormError(null);
    const parsed = cotizacionSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }
    // Cotización ya vendida: pide el motivo y muestra el resumen del cambio antes
    // de guardar (confirmarModificacion hace el guardado).
    if (modificando && editing) {
      if (motivo.trim().length < 5) {
        setFormError('Escribe el motivo del cambio (mínimo 5 letras).');
        return;
      }
      const vendida = editing.opciones[idxActiva];
      const cambios = compararCotizaciones(
        {
          fecha: editing.fecha,
          numeroPersonas: editing.numeroPersonas,
          lugar: editing.lugar,
          taxRateId: editing.taxRateId,
          items: vendida.items,
          logistica: vendida.logistica,
        },
        {
          fecha: form.fecha,
          numeroPersonas: form.numeroPersonas,
          lugar: form.lugar,
          taxRateId: form.taxRateId ?? null,
          items: opcion.items,
          logistica: opcion.logistica,
        },
        (id) => (id ? (taxRates.find((t) => t.id === id)?.name ?? 'Otro impuesto') : 'Sin impuesto'),
      );
      setConfirmando({ cambios, totalAntes: vendida.totales.subtotal, totalDespues: subtotal });
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await apiFetch(`/cotizaciones/${editing.id}`, { method: 'PUT', body: parsed.data, token });
      } else {
        await apiFetch('/cotizaciones', { method: 'POST', body: parsed.data, token });
      }
      setView('list');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar la cotización');
    } finally {
      setSubmitting(false);
    }
  }

  // Guarda la versión nueva de una cotización vendida: el servidor actualiza el
  // negocio, la venta y la agenda en una sola operación.
  async function confirmarModificacion() {
    if (!editing) return;
    const parsed = cotizacionSchema.safeParse(form);
    if (!parsed.success) {
      setConfirmando(null);
      setFormError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/cotizaciones/${editing.id}/modificar`, {
        method: 'POST',
        body: { motivo: motivo.trim(), cotizacion: parsed.data },
        token,
      });
      setConfirmando(null);
      setView('list');
      await loadAll();
    } catch (err) {
      setConfirmando(null);
      setFormError(err instanceof Error ? err.message : 'Error al modificar la cotización');
    } finally {
      setSubmitting(false);
    }
  }

  async function abrirHistorial(c: CotizacionDTO) {
    try {
      const versiones = await apiFetch<CotizacionVersionDTO[]>(`/cotizaciones/${c.id}/versiones`, { token });
      setHistorial({ cotizacion: c, versiones });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar el historial');
    }
  }

  async function handleDownloadFromForm() {
    const clienteSeleccionado = clientes.find((c) => c.id === form.clienteId);
    const vendedorSeleccionado = vendedores.find((v) => v.id === form.vendedorId);
    // Una página por opción (propuesta 004): totales de cada una con el mismo
    // impuesto.
    const tasa = taxRateSeleccionada?.rate ?? 0;
    const opcionesPdf = Array.from({ length: totalOpciones }, (_, i) => {
      const o = opcionDeForm(form, i);
      const si = sumaLineas(o.items);
      const sl = sumaLineas(o.logistica);
      const st = round2(si + sl);
      const iv = round2(st * tasa);
      return {
        nombre: o.nombre || `Opción ${i + 1}`,
        items: o.items,
        logistica: o.logistica,
        totales: {
          subtotalItems: si,
          subtotalLogistica: sl,
          subtotal: st,
          impuestoValor: iv,
          impuestoPorcentaje: tasa,
          total: round2(st + iv),
        },
        icono: o.icono,
        descripcion: o.descripcion,
      };
    });
    await generateCotizacionPDF({
      fecha: form.fecha,
      asunto: form.asunto || 'Cotización',
      lugar: form.lugar,
      numeroPersonas: form.numeroPersonas,
      clienteNombre: clienteSeleccionado?.name || 'cliente',
      items: form.items,
      logistica: form.logistica,
      totales: opcionesPdf[0].totales,
      condicionesComerciales: form.condicionesComerciales,
      vendedorNombre: vendedorSeleccionado?.name || '',
      taxRateNombre: taxRateSeleccionada?.name ?? null,
      icono: form.icono,
      descripcion: form.descripcion,
      opciones: opcionesPdf,
    });
  }

  async function handleDownloadSaved(cotizacion: CotizacionDTO, soloElegida = false) {
    setDownloadingId(cotizacion.id);
    try {
      await generarPdfCotizacion(cotizacion, soloElegida);
    } finally {
      setDownloadingId(null);
    }
  }

  // Con el negocio ya ganado/perdido solo se edita el documento (ver backend).
  const negocioCerrado = Boolean(
    editing && editing.negocioEtapa !== null && editing.negocioEtapa !== 'COTIZADO',
  );

  // Propuesta 003: una cotización con el negocio "Ganado" no se edita, se MODIFICA
  // (crea una versión nueva y actualiza CRM, venta y agenda). Con varias opciones
  // solo cambia la opción vendida; las demás quedan congeladas.
  const modificando = Boolean(editing && editing.negocioEtapa === 'GANADO');

  if (view === 'form') {
    return (
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">
              {modificando ? 'Modificar cotización vendida' : editing ? 'Editar cotización' : 'Nueva cotización'}
            </h1>
            <p className="text-sm text-neutral-500">
              {modificando && editing
                ? `Al guardar se crea la versión ${editing.version + 1} y se actualizan el negocio, la venta y la agenda. Los consumos y costos ya cargados no se tocan. No se puede cambiar el cliente ni el vendedor. Los descuentos van como una línea de logística que empieza por "Descuento", con valor negativo.`
                : editing
                ? negocioCerrado
                  ? `El negocio ya está "${ETAPA_NEGOCIO_LABELS[editing.negocioEtapa!]}" en el CRM: los cambios solo modifican este documento (no la venta ni el CRM), y no se puede cambiar el cliente ni el vendedor. Para cambiar una venta ganada, edítala desde el CRM.`
                  : 'Al guardar, también se actualiza el negocio "Cotizado" del CRM (cliente, evento, fecha, valor y vendedor).'
                : 'Al guardar, se crea automáticamente un negocio "Cotizado" en el CRM.'}
            </p>
          </div>
          <button
            onClick={() => setView('list')}
            className="rounded-md px-4 py-2 text-sm text-neutral-600 hover:underline"
          >
            Volver al listado
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">Datos del evento</h2>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fecha">
                  <input
                    type="date"
                    value={form.fecha}
                    onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Lugar">
                  <input
                    value={form.lugar}
                    onChange={(e) => setForm({ ...form, lugar: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Asunto (plato/momento principal)">
                  <input
                    value={form.asunto}
                    onChange={(e) => setForm({ ...form, asunto: e.target.value })}
                    className={inputClass}
                    placeholder="Ej. Paella Marinera"
                  />
                </Field>
                <Field label="Número de invitados">
                  <input
                    type="number"
                    min={1}
                    value={form.numeroPersonas}
                    onChange={(e) => setForm({ ...form, numeroPersonas: Number(e.target.value) })}
                    className={inputClass}
                  />
                </Field>
              </div>
            </div>

            <div className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">Cliente</h2>
              <Field label="Cliente">
                <select
                  value={form.clienteId}
                  onChange={(e) => {
                    // Si aún no se escribió el lugar, se sugiere la dirección
                    // registrada del cliente (se puede cambiar).
                    const elegido = clientes.find((c) => c.id === e.target.value);
                    setForm({
                      ...form,
                      clienteId: e.target.value,
                      lugar: form.lugar.trim() ? form.lugar : (elegido?.direccion ?? ''),
                    });
                  }}
                  disabled={negocioCerrado}
                  className={`${inputClass} disabled:bg-neutral-100 disabled:text-neutral-500`}
                >
                  <option value="" disabled>
                    Selecciona un cliente…
                  </option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {clientes.length === 0 && (
                  <p className="mt-1 text-xs text-neutral-400">
                    No hay clientes creados todavía — créalo primero en el módulo de Clientes.
                  </p>
                )}
              </Field>
            </div>

            <div className="rounded-lg border bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {Array.from({ length: totalOpciones }, (_, i) => {
                  const o = opcionDeForm(form, i);
                  return (
                    <button
                      key={i}
                      onClick={() => setActiva(i)}
                      disabled={modificando && i !== idxActiva}
                      className={`rounded-full border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                        i === idxActiva
                          ? 'border-orange-600 bg-orange-50 font-medium text-orange-700'
                          : 'border-neutral-300 text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      {o.nombre || `Opción ${i + 1}`}
                      {totalOpciones > 1 && form.opcionPrincipal === i + 1 ? ' ★' : ''}
                      {modificando && totalOpciones > 1 ? (i === idxActiva ? ' (vendida)' : ' (congelada)') : ''}
                    </button>
                  );
                })}
                {!modificando && totalOpciones < COTIZACION_MAX_OPCIONES && (
                  <button
                    onClick={() => agregarOpcion(false)}
                    className="text-sm text-orange-600 hover:underline"
                  >
                    + Agregar opción
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Field label={`Nombre de la opción ${idxActiva + 1} (opcional)`}>
                    <input
                      value={opcion.nombre}
                      onChange={(e) => setForm(conOpcion(form, idxActiva, { nombre: e.target.value }))}
                      className={inputClass}
                      placeholder={`Opción ${idxActiva + 1}`}
                    />
                  </Field>
                </div>
                {!modificando && (
                  <div className="flex gap-3 pb-2 text-sm">
                    <button
                      onClick={() => agregarOpcion(true)}
                      disabled={totalOpciones >= COTIZACION_MAX_OPCIONES}
                      className="text-orange-600 hover:underline disabled:opacity-40"
                    >
                      Duplicar
                    </button>
                    {totalOpciones > 1 && !editing?.opcionElegida && (
                      <button onClick={quitarOpcion} className="text-red-600 hover:underline">
                        Quitar
                      </button>
                    )}
                  </div>
                )}
              </div>
              {modificando && totalOpciones > 1 && (
                <p className="mt-2 text-xs text-amber-700">
                  Solo se modifica la opción vendida. Las demás quedan congeladas como historial.
                </p>
              )}
              {!modificando && totalOpciones > 1 && (
                <label className="mt-2 flex items-center gap-2 text-xs text-neutral-500">
                  <input
                    type="checkbox"
                    checked={form.opcionPrincipal === idxActiva + 1}
                    onChange={() => setForm({ ...form, opcionPrincipal: idxActiva + 1 })}
                  />
                  Es la opción principal (★): su valor es el que cuenta en el CRM mientras el negocio
                  está "Cotizado".
                </label>
              )}
              <p className="mt-2 text-xs text-neutral-400">
                Hasta {COTIZACION_MAX_OPCIONES} opciones para el mismo evento; el PDF las trae todas
                en un solo archivo (una página por opción). Cliente, vendedor, fecha, lugar,
                invitados, impuesto y condiciones son comunes.
              </p>
            </div>

            <div className="rounded-lg border bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-medium text-neutral-700">
                  Ítems del menú{totalOpciones > 1 ? ` — ${opcion.nombre || `Opción ${idxActiva + 1}`}` : ''}
                </h2>
                <button
                  onClick={() => applyItems([...opcion.items, emptyLinea()])}
                  className="text-sm text-orange-600 hover:underline"
                >
                  + Agregar ítem
                </button>
              </div>
              <div className="space-y-2">
                {opcion.items.map((item, index) => {
                  const opcionSeleccionada = opcionDelItem(item, opcionesMenu);
                  return (
                  <div key={index} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-6">
                      <select
                        value={opcionSeleccionada?.id ?? ''}
                        onChange={(e) => {
                          const opcion = opcionesMenu.find((o) => o.id === e.target.value);
                          if (opcion) {
                            updateItem(index, {
                              descripcion: opcion.name,
                              valorUnitario: opcion.price,
                              opcionMenuId: opcion.id,
                            });
                          }
                        }}
                        className={inputClass}
                      >
                        <option value="" disabled>
                          Selecciona una opción de menú…
                        </option>
                        {opcionesMenu.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({formatCOP(o.price)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={item.cantidad}
                        onChange={(e) => updateItem(index, { cantidad: Number(e.target.value) })}
                        className={inputClass}
                        placeholder="Cant."
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        min={0}
                        value={item.valorUnitario}
                        onChange={(e) =>
                          updateItem(index, { valorUnitario: Number(e.target.value) })
                        }
                        className={inputClass}
                        placeholder="Vr. unitario"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        onClick={() => applyItems(opcion.items.filter((_, i) => i !== index))}
                        disabled={opcion.items.length === 1}
                        className="text-neutral-400 hover:text-red-600 disabled:opacity-30"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
              <p className="mt-3 text-right text-sm font-medium text-neutral-700">
                Sub-total: {formatCOP(subtotalItems)}
              </p>
            </div>

            <div className="rounded-lg border bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-medium text-neutral-700">Logística</h2>
                <button
                  onClick={() =>
                    setForm(
                      conOpcion(form, idxActiva, { logistica: [...opcion.logistica, emptyLinea()] }),
                    )
                  }
                  className="text-sm text-orange-600 hover:underline"
                >
                  + Agregar ítem
                </button>
              </div>
              {opcion.logistica.length === 0 && (
                <p className="text-sm text-neutral-400">
                  Sin ítems de logística (cocinero, transporte, meseros…).
                </p>
              )}
              <div className="space-y-2">
                {opcion.logistica.map((item, index) => (
                  <div key={index} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-6">
                      <input
                        value={item.descripcion}
                        onChange={(e) => updateLogistica(index, { descripcion: e.target.value })}
                        className={inputClass}
                        placeholder="Descripción"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={item.cantidad}
                        onChange={(e) =>
                          updateLogistica(index, { cantidad: Number(e.target.value) })
                        }
                        className={inputClass}
                        placeholder="Cant."
                      />
                    </div>
                    <div className="col-span-3">
                      {/* Sin mínimo: una línea "Descuento" lleva valor negativo (propuesta 003). */}
                      <input
                        type="number"
                        value={item.valorUnitario}
                        onChange={(e) =>
                          updateLogistica(index, { valorUnitario: Number(e.target.value) })
                        }
                        className={inputClass}
                        placeholder="Vr. unitario"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        onClick={() =>
                          setForm(
                            conOpcion(form, idxActiva, {
                              logistica: opcion.logistica.filter((_, i) => i !== index),
                            }),
                          )
                        }
                        className="text-neutral-400 hover:text-red-600"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {opcion.logistica.length > 0 && (
                <p className="mt-3 text-right text-sm font-medium text-neutral-700">
                  Sub-total: {formatCOP(subtotalLogistica)}
                </p>
              )}
            </div>

            <div className="rounded-lg border bg-white p-4">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-medium text-neutral-700">Descripción</h2>
                <button
                  onClick={() => {
                    setDescEditadas(descEditadas.map((v, i) => (i === idxActiva ? false : v)));
                    setForm(
                      conOpcion(form, idxActiva, {
                        descripcion: componerDescripcion(opcion.items, opcionesMenu),
                      }),
                    );
                  }}
                  className="text-xs text-orange-600 hover:underline"
                >
                  Restaurar desde Opciones de Menú
                </button>
              </div>
              <p className="mb-2 text-xs text-neutral-400">
                Aparece en el PDF. Se llena sola con la descripción de las opciones de menú que elijas;
                puedes editarla.
              </p>
              <textarea
                value={opcion.descripcion}
                onChange={(e) => {
                  setDescEditadas(descEditadas.map((v, i) => (i === idxActiva ? true : v)));
                  setForm(conOpcion(form, idxActiva, { descripcion: e.target.value }));
                }}
                rows={4}
                className={inputClass}
              />
            </div>

            <div className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">Condiciones comerciales</h2>
              <textarea
                value={form.condicionesComerciales}
                onChange={(e) => setForm({ ...form, condicionesComerciales: e.target.value })}
                rows={4}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">Firma e ilustración</h2>
              <div className="space-y-3">
                <Field label="Vendedor (firma)">
                  <select
                    value={form.vendedorId}
                    onChange={(e) => setForm({ ...form, vendedorId: e.target.value })}
                    disabled={negocioCerrado}
                    className={`${inputClass} disabled:bg-neutral-100 disabled:text-neutral-500`}
                  >
                    <option value="" disabled>
                      Selecciona un vendedor…
                    </option>
                    {vendedores.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={totalOpciones > 1 ? 'Ilustración (de esta opción)' : 'Ilustración'}>
                  <select
                    value={opcion.icono ?? ''}
                    onChange={(e) =>
                      setForm(
                        conOpcion(form, idxActiva, {
                          icono: (e.target.value || null) as CotizacionIcono | null,
                        }),
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">Sin ilustración</option>
                    {COTIZACION_ICONOS.map((icono) => (
                      <option key={icono} value={icono}>
                        {COTIZACION_ICONO_LABELS[icono]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Impuesto">
                  <select
                    value={form.taxRateId ?? ''}
                    onChange={(e) => setForm({ ...form, taxRateId: e.target.value || null })}
                    className={inputClass}
                  >
                    <option value="">Sin impuesto</option>
                    {taxRates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>

            <div className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-neutral-700">
                Totales{totalOpciones > 1 ? ` — ${opcion.nombre || `Opción ${idxActiva + 1}`}` : ''}
              </h2>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-500">Subtotal</span>
                  <span>{formatCOP(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">
                    {taxRateSeleccionada ? taxRateSeleccionada.name : 'Impuesto'}
                  </span>
                  <span>{formatCOP(impuestoValor)}</span>
                </div>
                <div className="flex justify-between border-t pt-1 font-semibold text-neutral-900">
                  <span>Total</span>
                  <span>{formatCOP(total)}</span>
                </div>
              </div>
              {totalOpciones > 1 && (
                <div className="mt-3 space-y-1 border-t pt-2 text-xs text-neutral-500">
                  <p className="font-medium text-neutral-600">Todas las opciones (con impuesto)</p>
                  {Array.from({ length: totalOpciones }, (_, i) => {
                    const o = opcionDeForm(form, i);
                    const st = round2(sumaLineas(o.items) + sumaLineas(o.logistica));
                    const tot = round2(st + round2(st * (taxRateSeleccionada?.rate ?? 0)));
                    return (
                      <div key={i} className="flex justify-between">
                        <span>
                          {o.nombre || `Opción ${i + 1}`}
                          {form.opcionPrincipal === i + 1 ? ' ★' : ''}
                        </span>
                        <span>{formatCOP(tot)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {modificando && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                <h2 className="mb-1 text-sm font-medium text-amber-900">Motivo del cambio (obligatorio)</h2>
                <p className="mb-2 text-xs text-amber-800">
                  Queda guardado en el historial con quién y cuándo. Ej.: "El cliente agregó 10 invitados y
                  quitó el transporte".
                </p>
                <textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  rows={3}
                  maxLength={500}
                  className={inputClass}
                />
              </div>
            )}

            {formError && (
              <p
                ref={formErrorRef}
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {formError}
              </p>
            )}

            <div className="flex flex-col gap-2">
              <button
                onClick={handleDownloadFromForm}
                className="rounded-md border border-orange-600 px-4 py-2 text-sm font-medium text-orange-600 hover:bg-orange-50"
              >
                Descargar vista previa (PDF)
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting
                  ? 'Guardando…'
                  : modificando
                    ? 'Revisar y guardar cambios'
                    : editing
                      ? 'Guardar cambios'
                      : 'Guardar cotización'}
              </button>
            </div>
          </div>
        </div>

        {confirmando && editing && (
          <Modal title={`Confirmar la versión ${editing.version + 1}`} onClose={() => setConfirmando(null)}>
            <p className="mb-2 text-sm text-neutral-700">Motivo: {motivo.trim()}</p>
            <p className="mb-3 text-sm">
              Valor antes de impuestos:{' '}
              <span className="text-neutral-500">{formatCOP(confirmando.totalAntes)}</span> →{' '}
              <span className="font-semibold">{formatCOP(confirmando.totalDespues)}</span>{' '}
              <span className="text-neutral-500">
                ({confirmando.totalDespues - confirmando.totalAntes >= 0 ? '+' : ''}
                {formatCOP(confirmando.totalDespues - confirmando.totalAntes)})
              </span>
            </p>
            <div className="mb-3 rounded-md border p-3">
              <ListaCambios cambios={confirmando.cambios} />
            </div>
            <p className="mb-4 text-xs text-neutral-500">
              Al confirmar se actualizan el negocio del CRM, la venta y la agenda en una sola operación.
              Los consumos, costos, abonos y el anticipo no se tocan.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmando(null)}
                className="rounded-md px-4 py-2 text-sm text-neutral-600 hover:underline"
              >
                Seguir editando
              </button>
              <button
                onClick={confirmarModificacion}
                disabled={submitting}
                className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting ? 'Guardando…' : 'Confirmar y guardar'}
              </button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Cotizaciones</h1>
          <p className="text-sm text-neutral-500">
            Se exportan a PDF con el diseño de A Fuego y crean automáticamente el negocio en el
            CRM.
          </p>
        </div>
        <button
          onClick={openNueva}
          className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
        >
          Nueva cotización
        </button>
      </div>

      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por cliente, asunto o vendedor…"
          className={`${inputClass} max-w-sm`}
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-lg border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-500">
            <tr>
              <th className="px-4 py-2">Fecha</th>
              <th className="px-4 py-2">Cliente</th>
              <th className="px-4 py-2">Asunto</th>
              <th className="px-4 py-2">Vendedor</th>
              <th className="px-4 py-2">Total</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-neutral-400">
                  Cargando…
                </td>
              </tr>
            ) : filteredCotizaciones.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-neutral-400">
                  {cotizaciones.length === 0
                    ? 'Todavía no hay cotizaciones.'
                    : 'Ninguna cotización coincide con la búsqueda.'}
                </td>
              </tr>
            ) : (
              filteredCotizaciones.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="px-4 py-2">
                    {new Date(`${c.fecha.slice(0, 10)}T00:00:00`).toLocaleDateString('es-CO')}
                  </td>
                  <td className="px-4 py-2">{c.clienteNombre}</td>
                  <td className="px-4 py-2">{c.asunto}</td>
                  <td className="px-4 py-2">{c.vendedorNombre}</td>
                  <td className="px-4 py-2 font-medium">
                    {formatCOP(
                      (c.opciones[(c.opcionElegida ?? c.opcionPrincipal) - 1] ?? c.opciones[0]).totales
                        .total,
                    )}
                    {c.opciones.length > 1 && (
                      <span className="ml-1 text-xs font-normal text-neutral-400">
                        ({c.opciones.length} opciones
                        {c.opcionElegida ? `, elegida la ${c.opcionElegida}` : ''})
                      </span>
                    )}
                  </td>
                  <td className="space-x-3 px-4 py-2 text-right">
                    <button onClick={() => openEditar(c)} className="text-orange-600 hover:underline">
                      {c.negocioEtapa === 'GANADO' ? 'Modificar vendida' : 'Editar'}
                    </button>
                    {c.negocioEtapa === 'GANADO' && (
                      <button onClick={() => abrirHistorial(c)} className="text-orange-600 hover:underline">
                        Historial (v{c.version})
                      </button>
                    )}
                    <button
                      onClick={() => handleDownloadSaved(c)}
                      disabled={downloadingId === c.id}
                      className="text-orange-600 hover:underline disabled:opacity-60"
                    >
                      {downloadingId === c.id ? 'Generando…' : 'Descargar PDF'}
                    </button>
                    {c.opcionElegida !== null && c.opciones.length > 1 && (
                      <button
                        onClick={() => handleDownloadSaved(c, true)}
                        disabled={downloadingId === c.id}
                        className="text-orange-600 hover:underline disabled:opacity-60"
                      >
                        PDF opción elegida
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {historial && (
        <CotizacionHistorialModal
          cotizacion={historial.cotizacion}
          versiones={historial.versiones}
          onClose={() => setHistorial(null)}
        />
      )}
    </div>
  );
}
