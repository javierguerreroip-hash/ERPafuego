import type { CotizacionCambioDTO, CotizacionCambioSeccion, CotizacionLineaInput } from './cotizacion.js';

// Propuesta 003 — qué cambió entre dos versiones de una cotización vendida.
// Función pura (sin base de datos) para que la use igual el servidor, al guardar
// la versión, y la pantalla, al mostrar el resumen antes de confirmar.

export interface CotizacionComparable {
  fecha: string;
  numeroPersonas: number;
  lugar: string;
  taxRateId: string | null;
  items: CotizacionLineaInput[];
  logistica: CotizacionLineaInput[];
}

// Pesos colombianos con punto de miles (sin depender de la configuración regional).
function pesos(valor: number): string {
  const entero = Math.round(Math.abs(valor))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${valor < 0 ? '-' : ''}$${entero}`;
}

function cantidadTexto(cantidad: number): string {
  return Number.isInteger(cantidad) ? String(cantidad) : String(cantidad).replace('.', ',');
}

function describirLinea(linea: CotizacionLineaInput): string {
  return `${cantidadTexto(linea.cantidad)} × ${pesos(linea.valorUnitario)}`;
}

function claveDe(descripcion: string): string {
  return descripcion.trim().toLowerCase().replace(/\s+/g, ' ');
}

function fechaTexto(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

// Compara dos listas de líneas emparejando por descripción (sin importar
// mayúsculas ni espacios): si la línea sigue pero cambia la cantidad o el valor
// unitario es MODIFICADO; si solo está en la nueva, AGREGADO; si solo en la
// anterior, QUITADO. Dos líneas con la misma descripción se emparejan en orden.
function compararLineas(
  antes: CotizacionLineaInput[],
  despues: CotizacionLineaInput[],
  seccion: CotizacionCambioSeccion,
): CotizacionCambioDTO[] {
  const pendientes = new Map<string, CotizacionLineaInput[]>();
  for (const linea of antes) {
    const clave = claveDe(linea.descripcion);
    pendientes.set(clave, [...(pendientes.get(clave) ?? []), linea]);
  }

  const cambios: CotizacionCambioDTO[] = [];
  for (const nueva of despues) {
    const previa = pendientes.get(claveDe(nueva.descripcion))?.shift();
    if (!previa) {
      cambios.push({
        tipo: 'AGREGADO',
        seccion,
        descripcion: nueva.descripcion.trim(),
        antes: null,
        despues: describirLinea(nueva),
      });
    } else if (previa.cantidad !== nueva.cantidad || previa.valorUnitario !== nueva.valorUnitario) {
      cambios.push({
        tipo: 'MODIFICADO',
        seccion,
        descripcion: nueva.descripcion.trim(),
        antes: describirLinea(previa),
        despues: describirLinea(nueva),
      });
    }
  }
  for (const restantes of pendientes.values()) {
    for (const quitada of restantes) {
      cambios.push({
        tipo: 'QUITADO',
        seccion,
        descripcion: quitada.descripcion.trim(),
        antes: describirLinea(quitada),
        despues: null,
      });
    }
  }
  return cambios;
}

function cambioGeneral(descripcion: string, antes: string, despues: string): CotizacionCambioDTO {
  return { tipo: 'MODIFICADO', seccion: 'GENERAL', descripcion, antes, despues };
}

export function compararCotizaciones(
  antes: CotizacionComparable,
  despues: CotizacionComparable,
  nombreImpuesto: (taxRateId: string | null) => string = (id) => id ?? 'Sin impuesto',
): CotizacionCambioDTO[] {
  const generales: CotizacionCambioDTO[] = [];
  if (antes.fecha.slice(0, 10) !== despues.fecha.slice(0, 10)) {
    generales.push(cambioGeneral('Fecha del evento', fechaTexto(antes.fecha), fechaTexto(despues.fecha)));
  }
  if (antes.numeroPersonas !== despues.numeroPersonas) {
    generales.push(cambioGeneral('Invitados', String(antes.numeroPersonas), String(despues.numeroPersonas)));
  }
  if (antes.lugar.trim() !== despues.lugar.trim()) {
    generales.push(cambioGeneral('Lugar', antes.lugar.trim(), despues.lugar.trim()));
  }
  if ((antes.taxRateId ?? null) !== (despues.taxRateId ?? null)) {
    generales.push(
      cambioGeneral('Impuesto', nombreImpuesto(antes.taxRateId ?? null), nombreImpuesto(despues.taxRateId ?? null)),
    );
  }
  return [
    ...generales,
    ...compararLineas(antes.items, despues.items, 'MENU'),
    ...compararLineas(antes.logistica, despues.logistica, 'LOGISTICA'),
  ];
}
