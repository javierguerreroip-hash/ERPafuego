// Fórmula financiera del Módulo 4 (docs/spec_erp_afuego.md):
// Inventario final TEÓRICO (de sistema) = Inventario inicial + Compras −
// Consumo. La misma fórmula aplica tanto en cantidad física (detalle por
// artículo) como en valor $ (consolidado general y el módulo Juego de
// Inventarios — CMV).
export function calcularInventarioFinal(
  inventarioInicial: number,
  compras: number,
  consumo: number,
): number {
  return round2(inventarioInicial + compras - consumo);
}

// Desviación entre el inventario final FÍSICO (conteo manual de cierre)
// y el TEÓRICO (post-lanzamiento, 2026-09-24) — positiva = hay más de lo
// que el sistema esperaba, negativa = merma/pérdida frente a lo esperado.
export function calcularDesviacionInventario(
  inventarioFinalFisico: number,
  inventarioFinalTeorico: number,
): number {
  return round2(inventarioFinalFisico - inventarioFinalTeorico);
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// Encadenamiento de períodos (post-lanzamiento, 2026-10-05): el inventario
// final físico de cierre de un mes es el inventario inicial del mes
// siguiente. Si `fecha` (medianoche UTC, igual que se guarda) es el ÚLTIMO
// día de un mes, devuelve el día siguiente (el 1 del mes que sigue), que es
// la fecha en la que se guarda el inicial; si no es fin de mes, devuelve
// null (un conteo a mitad de mes no abre un período nuevo).
export function fechaInicialDelMesSiguiente(fecha: Date): Date | null {
  const siguiente = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate() + 1),
  );
  return siguiente.getUTCDate() === 1 ? siguiente : null;
}

// Plazo para cargar/corregir el cierre de un mes: hasta `diasPlazo` días
// después de su último día (inclusive). Solo aplica cuando `fechaFin` es el
// último día de un mes; para cualquier otra fecha devuelve null. `hoy` debe
// venir ya expresado en hora de Colombia (con getters UTC).
export function plazoCierreMes(
  fechaFin: Date,
  hoy: Date,
  diasPlazo: number,
): { hasta: Date; vencido: boolean } | null {
  if (fechaInicialDelMesSiguiente(fechaFin) === null) return null;
  const hasta = new Date(
    Date.UTC(fechaFin.getUTCFullYear(), fechaFin.getUTCMonth(), fechaFin.getUTCDate() + diasPlazo),
  );
  const hoyDia = new Date(
    Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()),
  );
  return { hasta, vencido: hoyDia > hasta };
}

// ── Fila de inventario por artículo (etapa C, 2026-12-17) ─────────────────
// Lógica extraída del servicio sin cambiar su comportamiento, para poder
// probar las reglas de la ficha 04 sin base de datos.
export interface CantidadYValor {
  quantity: number;
  value: number;
}

export interface DatosFilaInventario {
  // null = el artículo no tiene inventario inicial registrado en el período.
  inicial: CantidadYValor | null;
  compra: CantidadYValor;
  consumo: CantidadYValor;
  // Conteos físicos de cierre; null = ese conteo no se ha cargado.
  conteo1: CantidadYValor | null;
  conteo2: CantidadYValor | null;
}

export function calcularFilaInventario(d: DatosFilaInventario) {
  const inicialQuantity = d.inicial ? d.inicial.quantity : 0;
  const inicialValue = d.inicial ? d.inicial.value : 0;

  const inventarioFinalTeoricoQuantity = calcularInventarioFinal(
    inicialQuantity,
    d.compra.quantity,
    d.consumo.quantity,
  );
  const inventarioFinalTeoricoValue = calcularInventarioFinal(
    inicialValue,
    d.compra.value,
    d.consumo.value,
  );

  // Solo el conteo 2 (definitivo) cuenta como inventario final físico; el
  // conteo 1 es únicamente para identificar diferencias contra el teórico.
  const finalFisico = d.conteo2;
  const inventarioFinalFisicoQuantity = finalFisico ? finalFisico.quantity : 0;
  const inventarioFinalFisicoValue = finalFisico ? finalFisico.value : 0;

  return {
    inventarioInicialQuantity: inicialQuantity,
    inventarioInicialValue: inicialValue,
    inventarioInicialRegistrado: d.inicial !== null,
    comprasQuantity: round2(d.compra.quantity),
    comprasValue: round2(d.compra.value),
    consumoQuantity: round2(d.consumo.quantity),
    consumoValue: round2(d.consumo.value),
    inventarioFinalTeoricoQuantity,
    inventarioFinalTeoricoValue,
    inventarioFinalFisicoQuantity,
    inventarioFinalFisicoValue,
    inventarioFinalFisicoRegistrado: finalFisico !== null,
    conteo1Quantity: d.conteo1 ? d.conteo1.quantity : null,
    conteo1Value: d.conteo1 ? d.conteo1.value : null,
    conteo1DesviacionQuantity: d.conteo1
      ? calcularDesviacionInventario(d.conteo1.quantity, inventarioFinalTeoricoQuantity)
      : null,
    conteo1DesviacionValue: d.conteo1
      ? calcularDesviacionInventario(d.conteo1.value, inventarioFinalTeoricoValue)
      : null,
    conteo2Quantity: d.conteo2 ? d.conteo2.quantity : null,
    conteo2Value: d.conteo2 ? d.conteo2.value : null,
    desviacionQuantity: calcularDesviacionInventario(
      inventarioFinalFisicoQuantity,
      inventarioFinalTeoricoQuantity,
    ),
    desviacionValue: calcularDesviacionInventario(
      inventarioFinalFisicoValue,
      inventarioFinalTeoricoValue,
    ),
  };
}

// Consolidado general del reporte (suma en $ de todas las filas).
export function consolidarInventario(
  filas: {
    inventarioInicialValue: number;
    comprasValue: number;
    consumoValue: number;
    inventarioFinalTeoricoValue: number;
    inventarioFinalFisicoValue: number;
    desviacionValue: number;
  }[],
) {
  const suma = (campo: keyof (typeof filas)[number]) =>
    round2(filas.reduce((total, fila) => total + fila[campo], 0));
  return {
    inventarioInicialValue: suma('inventarioInicialValue'),
    comprasValue: suma('comprasValue'),
    consumoValue: suma('consumoValue'),
    inventarioFinalTeoricoValue: suma('inventarioFinalTeoricoValue'),
    inventarioFinalFisicoValue: suma('inventarioFinalFisicoValue'),
    desviacionValue: suma('desviacionValue'),
  };
}

// Encadenamiento de períodos: solo el conteo 2 de FIN DE MES abre el mes
// siguiente (devuelve la fecha del inicial); el conteo 1 o un conteo a
// mitad de mes no generan inventario inicial.
export function fechaInicialQueGeneraElConteo(conteo: number, fecha: Date): Date | null {
  return conteo === 2 ? fechaInicialDelMesSiguiente(fecha) : null;
}

// Cierre fuera de plazo: solo el Administrador puede cargarlo o corregirlo.
export function puedeCargarCierre(
  plazo: { vencido: boolean } | null,
  rol: string,
): boolean {
  return !(plazo?.vencido && rol !== 'ADMINISTRADOR');
}
