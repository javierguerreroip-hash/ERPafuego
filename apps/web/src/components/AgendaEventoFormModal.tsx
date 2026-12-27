import { useState } from 'react';
import {
  EVENTO_ARCHIVO_MAX_SIZE_BYTES,
  agendaEventoSchema,
  agendaEventoUpdateSchema,
  type AgendaEventoDTO,
  type AgendaEventoInput,
  type EventoDisponibleDTO,
  logisticaVendida,
} from '@erp-afuego/shared';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ArchivosSection } from './ArchivosSection';
import { EtiquetaVersion } from './EtiquetaVersion';
import { Modal } from './Modal';
import { Field, inputClass } from './Field';
import type { CotizacionDTO } from '@erp-afuego/shared';
import { formatCOP, formatDateOnly } from '../lib/format';

interface Vendedor {
  id: string;
  name: string;
}

export function AgendaEventoFormModal({
  editing,
  eventosDisponibles,
  vendedores,
  onClose,
  onSaved,
  cotizacion = null,
  onVerCotizacion,
}: {
  editing: AgendaEventoDTO | null;
  cotizacion?: CotizacionDTO | null;
  onVerCotizacion?: (c: CotizacionDTO) => void;
  eventosDisponibles: EventoDisponibleDTO[];
  vendedores: Vendedor[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { token } = useAuth();
  const [eventoId, setEventoId] = useState('');
  const [form, setForm] = useState({
    personaContacto: editing?.personaContacto ?? '',
    telefonoContacto: editing?.telefonoContacto ?? '',
    direccion: editing?.direccion ?? '',
    horaServicio: editing?.horaServicio ?? '',
    anticipo: editing?.anticipo ?? 0,
    observaciones: editing?.observaciones ?? '',
    vendedorId: editing?.vendedorId ?? null,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const eventoSeleccionado = eventosDisponibles.find((e) => e.id === eventoId);
  // Dirección registrada del cliente: se ofrece como sugerencia cuando la
  // dirección del evento está vacía o es distinta.
  const direccionSugerida = (editing ? editing.clienteDireccion : eventoSeleccionado?.clienteDireccion) ?? '';
  const vendedorBloqueado = editing
    ? editing.vendedorDeVenta
    : Boolean(eventoSeleccionado?.vendedorId);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      if (editing) {
        const parsed = agendaEventoUpdateSchema.safeParse(form);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
          return;
        }
        await apiFetch(`/agenda/${editing.id}`, { method: 'PUT', body: parsed.data, token });
      } else {
        const payload: AgendaEventoInput = { eventoId, ...form };
        const parsed = agendaEventoSchema.safeParse(payload);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
          return;
        }
        await apiFetch('/agenda', { method: 'POST', body: parsed.data, token });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={editing ? `Editar agenda — ${editing.clienteNombre}` : 'Nuevo registro de agenda'}
      onClose={onClose}
    >
      <div className="space-y-3">
        {!editing && (
          <Field label="Evento (Módulo 3)">
            <select
              value={eventoId}
              onChange={(e) => {
                const id = e.target.value;
                setEventoId(id);
                // Precarga el vendedor de la venta (viene del CRM) y, si aún no hay
                // dirección, la registrada del cliente como sugerencia.
                const evento = eventosDisponibles.find((ev) => ev.id === id);
                setForm((prev) => ({
                  ...prev,
                  vendedorId: evento?.vendedorId ?? null,
                  direccion: prev.direccion.trim() ? prev.direccion : (evento?.clienteDireccion ?? ''),
                }));
              }}
              className={inputClass}
            >
              <option value="">Selecciona…</option>
              {eventosDisponibles.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.clienteNombre} — {formatDateOnly(e.fecha)} —{' '}
                  {e.opcionMenuNombre}
                </option>
              ))}
            </select>
            {eventoSeleccionado && (
              <p className="mt-1 text-xs text-neutral-500">
                {eventoSeleccionado.numeroPersonas} personas ·{' '}
                {formatCOP(eventoSeleccionado.valorAntesImpuestos)}
              </p>
            )}
          </Field>
        )}

        {editing && (
          <div className="rounded-md bg-neutral-50 p-3 text-xs text-neutral-500">
            {editing.opcionMenuNombre} · {editing.numeroPersonas} personas ·{' '}
            {formatCOP(editing.valorAntesImpuestos)} ·{' '}
            {formatDateOnly(editing.fecha)}
            <br />
            Estos datos vienen del Módulo 3 y no se editan aquí.
            <EtiquetaVersion cotizacion={cotizacion} />
            {cotizacion && logisticaVendida(cotizacion).length > 0 && (
              <div className="mt-2 text-neutral-700">
                <p className="font-medium">Logística vendida</p>
                <ul className="list-disc pl-4">
                  {logisticaVendida(cotizacion).map((linea, i) => (
                    <li key={i}>
                      {linea.cantidad} × {linea.descripcion}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {cotizacion && onVerCotizacion && (
              <button
                type="button"
                onClick={() => onVerCotizacion(cotizacion)}
                className="mt-2 block rounded-md border border-orange-300 px-3 py-1 text-xs font-medium text-orange-700 hover:bg-orange-50"
              >
                Ver cotización (detalle de lo vendido)
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Persona de contacto">
            <input
              value={form.personaContacto}
              onChange={(e) => setForm({ ...form, personaContacto: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Teléfono de contacto">
            <input
              value={form.telefonoContacto}
              onChange={(e) => setForm({ ...form, telefonoContacto: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Dirección del evento">
          <input
            value={form.direccion}
            onChange={(e) => setForm({ ...form, direccion: e.target.value })}
            className={inputClass}
          />
          {direccionSugerida.trim() && form.direccion.trim() !== direccionSugerida.trim() && (
            <p className="mt-1 text-xs text-neutral-500">
              Dirección registrada del cliente: {direccionSugerida}{' '}
              <button
                type="button"
                onClick={() => setForm({ ...form, direccion: direccionSugerida })}
                className="text-orange-600 hover:underline"
              >
                Usar esta
              </button>
            </p>
          )}
          {!direccionSugerida.trim() && !form.direccion.trim() && (
            <p className="mt-1 text-xs text-neutral-400">
              El cliente no tiene dirección registrada; puedes completarla aquí cuando la tengas.
            </p>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hora de servicio">
            <input
              type="time"
              value={form.horaServicio}
              onChange={(e) => setForm({ ...form, horaServicio: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Vendedor">
          <select
            value={form.vendedorId ?? ''}
            disabled={vendedorBloqueado}
            onChange={(e) => setForm({ ...form, vendedorId: e.target.value || null })}
            className={`${inputClass} disabled:bg-neutral-100 disabled:text-neutral-500`}
          >
            <option value="">Sin asignar</option>
            {/* El vendedor guardado se muestra aunque ya no esté en la lista (p. ej. usuario inactivo). */}
            {editing?.vendedorId && !vendedores.some((v) => v.id === editing.vendedorId) && (
              <option value={editing.vendedorId}>{editing.vendedorNombre}</option>
            )}
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          {vendedorBloqueado && (
            <p className="mt-1 text-xs text-neutral-500">
              Viene de la venta: se elige al hacer la cotización.
            </p>
          )}
        </Field>
        <Field label="Observaciones adicionales">
          <textarea
            value={form.observaciones}
            onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
            className={inputClass}
            rows={3}
          />
        </Field>

        {editing && (
          <ArchivosSection
            basePath={`/eventos/${editing.eventoId}`}
            maxSizeBytes={EVENTO_ARCHIVO_MAX_SIZE_BYTES}
            title="Detalle de lo vendido (archivos adjuntos)"
          />
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md px-4 py-2 text-sm text-neutral-600">
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || (!editing && !eventoId)}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {submitting ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
