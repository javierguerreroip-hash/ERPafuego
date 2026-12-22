import type { LiquidacionImpuestosDTO } from '@erp-afuego/shared';

// Fórmulas de la proyección de impuestos (ficha 09). Valores en COP, al peso.

export interface VentaParaImpuestos {
  base: number; // valor antes de impuestos
  impuesto: number; // cobrado en la venta
  impuestoNombre: string | null;
}

export interface ParametrosCalculo {
  uvt: number;
  icaPorMil: number;
  tramos: { hastaUvt: number | null; tarifa: number }[];
}

export function clasificarImpuesto(venta: VentaParaImpuestos): 'IVA' | 'IPO' | 'OTRO' | 'SIN' {
  if (venta.impuesto <= 0) return 'SIN';
  const nombre = venta.impuestoNombre ?? '';
  if (/consumo|ipo|inc\b/i.test(nombre)) return 'IPO';
  if (/iva/i.test(nombre)) return 'IVA';
  return 'OTRO';
}

// Tarifa del tramo según los ingresos del bimestre en UVT. No es progresiva:
// la tarifa del tramo se aplica a todo el ingreso.
export function tarifaSimple(ingresos: number, parametros: ParametrosCalculo): number {
  const enUvt = ingresos / parametros.uvt;
  const ordenados = [...parametros.tramos].sort(
    (a, b) => (a.hastaUvt ?? Infinity) - (b.hastaUvt ?? Infinity),
  );
  const tramo = ordenados.find((t) => t.hastaUvt === null || enUvt < t.hastaUvt);
  return (tramo ?? ordenados[ordenados.length - 1]).tarifa;
}

export function liquidarBimestre(
  ventas: VentaParaImpuestos[],
  parametros: ParametrosCalculo,
): LiquidacionImpuestosDTO {
  const sumar = (lista: number[]) => Math.round(lista.reduce((s, n) => s + n, 0));
  const impuestoDe = (tipo: 'IVA' | 'IPO' | 'OTRO') =>
    sumar(ventas.filter((v) => clasificarImpuesto(v) === tipo).map((v) => v.impuesto));

  const ingresos = sumar(ventas.map((v) => v.base));
  const tarifa = ingresos > 0 ? tarifaSimple(ingresos, parametros) : 0;
  const simple = Math.round(ingresos * tarifa);
  // El ICA va dentro del SIMPLE: se muestra aparte, no se suma otra vez.
  const ica = Math.min(simple, Math.round((ingresos * parametros.icaPorMil) / 1000));
  const iva = impuestoDe('IVA');
  const ipo = impuestoDe('IPO');
  const otros = impuestoDe('OTRO');

  return {
    ingresos,
    iva,
    ipo,
    otros,
    tarifaSimple: tarifa,
    simple,
    ica,
    simpleSinIca: simple - ica,
    total: simple + iva + ipo + otros,
  };
}

/** Bimestre (1 a 6) de una fecha guardada a medianoche UTC. */
export function bimestreDe(fecha: Date): number {
  return Math.floor(fecha.getUTCMonth() / 2) + 1;
}
