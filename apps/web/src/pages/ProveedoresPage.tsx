import { useState } from 'react';
import {
  ARTICULO_CATEGORIAS,
  ARTICULO_CATEGORIA_LABELS,
  proveedorSchema,
  type ArticuloCategoria,
  type ProveedorDTO,
  type ProveedorInput,
} from '@erp-afuego/shared';
import { useResource } from '../hooks/useResource';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { BulkImportModal, type ImportColumn } from '../components/BulkImportModal';
import { Field, FilterChip, inputClass } from '../components/Field';

const EMPTY_FORM: ProveedorInput = {
  name: '',
  identificacion: '',
  telefono: '',
  correo: '',
  categoria: 'MATERIA_PRIMA',
  cantidadesEnKg: false,
};

// Acepta tanto el valor exacto del enum ("MATERIA_PRIMA") como su etiqueta
// en español ("Materia prima") para que la plantilla de Excel sea legible
// sin dejar de coincidir con lo que espera el backend.
function resolveArticuloCategoria(raw: string): string {
  const normalized = raw.trim().toUpperCase().replace(/\s+/g, '_');
  if ((ARTICULO_CATEGORIAS as readonly string[]).includes(normalized)) return normalized;
  const byLabel = Object.entries(ARTICULO_CATEGORIA_LABELS).find(
    ([, label]) => label.toLowerCase() === raw.trim().toLowerCase(),
  );
  return byLabel ? byLabel[0] : raw;
}

const IMPORT_COLUMNS: ImportColumn[] = [
  { header: 'Nombre / Razón social', field: 'name' },
  { header: 'NIT', field: 'identificacion' },
  { header: 'Teléfono', field: 'telefono' },
  { header: 'Correo', field: 'correo' },
  { header: 'Categoría', field: 'categoria', parse: resolveArticuloCategoria },
];

export function ProveedoresPage() {
  const { user } = useAuth();
  const readOnly = user?.role === 'CONSULTA';
  const { items, loading, error, create, update, setActive, refresh } = useResource<
    ProveedorDTO,
    ProveedorInput
  >('/proveedores');
  const [showImport, setShowImport] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<ArticuloCategoria | 'TODAS'>('TODAS');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ProveedorDTO | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProveedorInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filtered = items.filter((item) => {
    if (categoryFilter !== 'TODAS' && item.categoria !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) || item.identificacion.toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(item: ProveedorDTO) {
    setEditing(item);
    setForm({
      name: item.name,
      identificacion: item.identificacion,
      telefono: item.telefono,
      correo: item.correo,
      categoria: item.categoria,
      cantidadesEnKg: item.cantidadesEnKg,
    });
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit() {
    setFormError(null);
    const parsed = proveedorSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await update(editing.id, parsed.data);
      } else {
        await create(parsed.data);
      }
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Proveedores</h1>
          <p className="text-sm text-neutral-500">
            Quienes suministran materia prima, mano de obra, transporte, arte o menaje.
          </p>
        </div>
        {!readOnly && (
          <div className="flex gap-2">
            <button
              onClick={() => setShowImport(true)}
              className="rounded-md border border-orange-600 px-4 py-2 text-sm font-medium text-orange-600 hover:bg-orange-50"
            >
              Cargar desde Excel
            </button>
            <button
              onClick={openCreate}
              className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
            >
              Nuevo proveedor
            </button>
          </div>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre o NIT…"
          className={`${inputClass} max-w-sm`}
        />
        <div className="flex flex-wrap gap-2">
          <FilterChip
            label="Todas"
            active={categoryFilter === 'TODAS'}
            onClick={() => setCategoryFilter('TODAS')}
          />
          {ARTICULO_CATEGORIAS.map((cat) => (
            <FilterChip
              key={cat}
              label={ARTICULO_CATEGORIA_LABELS[cat]}
              active={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
            />
          ))}
        </div>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-lg border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-500">
            <tr>
              <th className="px-4 py-2">Nombre / Razón social</th>
              <th className="px-4 py-2">NIT</th>
              <th className="px-4 py-2">Teléfono</th>
              <th className="px-4 py-2">Correo</th>
              <th className="px-4 py-2">Categoría</th>
              <th className="px-4 py-2">Estado</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-400">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-400">
                  No hay proveedores en esta categoría.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="border-t">
                  <td className="px-4 py-2">
                    {item.name}
                    {item.cantidadesEnKg && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                        Cantidades en kg
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2">{item.identificacion}</td>
                  <td className="px-4 py-2">{item.telefono || '—'}</td>
                  <td className="px-4 py-2">{item.correo || '—'}</td>
                  <td className="px-4 py-2">{ARTICULO_CATEGORIA_LABELS[item.categoria]}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        item.active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-neutral-200 text-neutral-500'
                      }`}
                    >
                      {item.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="space-x-3 px-4 py-2 text-right">
                    {!readOnly && (
                      <>
                        <button onClick={() => openEdit(item)} className="text-orange-600 hover:underline">
                          Editar
                        </button>
                        <button
                          onClick={() => setActive(item.id, !item.active)}
                          className="text-neutral-500 hover:underline"
                        >
                          {item.active ? 'Desactivar' : 'Activar'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal
          title={editing ? 'Editar proveedor' : 'Nuevo proveedor'}
          onClose={() => setShowForm(false)}
        >
          <div className="space-y-3">
            <Field label="Nombre o razón social">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="NIT">
              <input
                value={form.identificacion}
                onChange={(e) => setForm({ ...form, identificacion: e.target.value })}
                className={inputClass}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Teléfono">
                <input
                  value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Correo">
                <input
                  value={form.correo}
                  onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Categoría de lo que provee">
              <select
                value={form.categoria}
                onChange={(e) =>
                  setForm({ ...form, categoria: e.target.value as ArticuloCategoria })
                }
                className={inputClass}
              >
                {ARTICULO_CATEGORIAS.map((cat) => (
                  <option key={cat} value={cat}>
                    {ARTICULO_CATEGORIA_LABELS[cat]}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700">
              <input
                type="checkbox"
                checked={form.cantidadesEnKg}
                onChange={(e) => setForm({ ...form, cantidadesEnKg: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium">Sus facturas traen la cantidad en kg.</span> Márcalo si la factura
                dice "unidad" pero lo que vende se mide en kg (ej. frutas y verduras: 15 = 15 kg). Al cargar su
                factura, la cantidad se toma como kg en los artículos que se manejan por kg.
              </span>
            </label>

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
                {submitting ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showImport && (
        <BulkImportModal<ProveedorInput>
          title="Cargar proveedores desde Excel"
          columns={IMPORT_COLUMNS}
          schema={proveedorSchema}
          onCreateOne={create}
          onClose={() => setShowImport(false)}
          onDone={() => {
            setShowImport(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}
