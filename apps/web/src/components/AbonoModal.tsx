import { useState } from 'react';
import {
  abonoSchema,
  TIPO_PAGO_LABELS,
  TIPOS_PAGO,
  type AbonoInput,
  type TipoPagoCliente,
} from '@erp-afuego/shared';
import { Modal } from './Modal';
import { Field, inputClass } from './Field';
import { formatCOP } from '../lib/format';

export function AbonoModal({
  title,
  saldoPendiente,
  initial,
  esCliente,
  onClose,
  onSubmit,
}: {
  title: string;
  saldoPendiente: number;
  // Presente = editando un abono ya registrado; ausente = registrando
  // uno nuevo (post-lanzamiento, 2026-09-29).
  initial?: { valor: number; fecha: string; tipoPago?: TipoPagoCliente };
  // Pago de un cliente (cuentas por cobrar): lleva tipo (propuesta 008).
  esCliente: boolean;
  onClose: () => void;
  onSubmit: (input: AbonoInput) => Promise<void>;
}) {
  const isEditing = Boolean(initial);
  const [valor, setValor] = useState(initial ? String(initial.valor) : '');
  const [fecha, setFecha] = useState(initial ? initial.fecha.slice(0, 10) : new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [tipoPago, setTipoPago] = useState<TipoPagoCliente>(initial?.tipoPago ?? 'ABONO');
  // Lo que falta por pagar sin contar el pago que se está editando.
  const saldoMaximo = Math.round((saldoPendiente + (initial?.valor ?? 0)) * 100) / 100;

  function cambiarTipo(nuevo: TipoPagoCliente) {
    setTipoPago(nuevo);
    // El pago total trae escrito el saldo completo.
    if (nuevo === 'PAGO_TOTAL') setValor(String(saldoMaximo));
  }
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    const parsed = abonoSchema.safeParse({ valor: Number(valor), fecha, ...(esCliente ? { tipoPago } : {}) });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
      return;
    }
    const sobra = Math.round((parsed.data.valor - saldoMaximo) * 100) / 100;
    if (esCliente && sobra > 0 && !window.confirm(`Este pago supera el saldo en ${formatCOP(sobra)}. ¿Guardarlo de todas formas?`)) {
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Error al ${isEditing ? 'editar' : 'registrar'} el abono`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-neutral-500">Saldo pendiente actual: {formatCOP(saldoPendiente)}</p>
        {esCliente && (
          <Field label="Tipo de pago">
            <select
              value={tipoPago}
              onChange={(e) => cambiarTipo(e.target.value as TipoPagoCliente)}
              className={inputClass}
            >
              {TIPOS_PAGO.map((t) => (
                <option key={t} value={t}>
                  {TIPO_PAGO_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Valor del pago (COP)">
          <input
            type="number"
            min={0}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            readOnly={esCliente && tipoPago === 'PAGO_TOTAL'}
            className={inputClass}
          />
        </Field>
        <Field label="Fecha del pago">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={inputClass}
          />
        </Field>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md px-4 py-2 text-sm text-neutral-600">
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {submitting ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Registrar pago'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
