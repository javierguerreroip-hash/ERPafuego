import { calcularInventarioFinal } from '../inventario/inventario.calculations.js';

// CMV = Inventario inicial + Compras − Inventario final FÍSICO/real
// (docs/spec_erp_afuego.md). Es matemáticamente la misma fórmula que el
// "inventario final" del Módulo 4, pero aquí el término que resta es
// siempre el conteo físico de cierre — nunca el teórico (de sistema).
//
// Actualización post-lanzamiento (2026-09-24): antes existían un "CMV
// teórico" (con el inventario final de sistema) y un "CMV real" (con el
// físico), más la desviación entre los dos. Esa comparación se trasladó
// al módulo de Inventario (que ya calcula "inventario final teórico" y
// tiene el conteo físico) — aquí queda un solo CMV, calculado siempre con
// el físico/real, que es la definición contable que de verdad importa
// para costear lo vendido.
export function calcularCMV(
  inventarioInicial: number,
  compras: number,
  inventarioFinalFisico: number,
): number {
  return calcularInventarioFinal(inventarioInicial, compras, inventarioFinalFisico);
}

// ── Filas y consolidado del CMV (etapa C, 2026-12-17) ────────────────────
// Lógica extraída del servicio sin cambiar su comportamiento. El CMV de un
// artículo usa SOLO el conteo #2; si falta, el final físico cuenta como 0.
export function calcularFilaCMV(d: {
  inicialValue: number;
  comprasValue: number;
  conteo2: { quantity: number; value: number } | null;
}) {
  const inventarioFinalFisicoValue = d.conteo2 ? d.conteo2.value : 0;
  return {
    inventarioFinalFisicoQuantity: d.conteo2 ? d.conteo2.quantity : 0,
    inventarioFinalFisicoValue,
    inventarioFinalFisicoRegistrado: d.conteo2 !== null,
    cmvValue: calcularCMV(d.inicialValue, d.comprasValue, inventarioFinalFisicoValue),
  };
}

export function consolidarCMV(
  filas: { inventarioInicialValue: number; comprasValue: number; inventarioFinalFisicoValue: number }[],
) {
  const suma = (campo: 'inventarioInicialValue' | 'comprasValue' | 'inventarioFinalFisicoValue') =>
    Math.round((filas.reduce((total, f) => total + f[campo], 0) + Number.EPSILON) * 100) / 100;
  const inventarioInicial = suma('inventarioInicialValue');
  const compras = suma('comprasValue');
  const inventarioFinalFisico = suma('inventarioFinalFisicoValue');
  return {
    inventarioInicial,
    compras,
    inventarioFinalFisico,
    cmv: calcularCMV(inventarioInicial, compras, inventarioFinalFisico),
  };
}
