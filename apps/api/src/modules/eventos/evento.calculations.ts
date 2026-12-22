// Fórmulas financieras del Módulo 3 (docs/spec_erp_afuego.md), extraídas
// como funciones puras para poder probarlas de forma aislada.

// Costo total del evento = suma de los subtotales de sus consumos.
export function calcularCostoTotal(consumos: { subtotal: number }[]): number {
  return round2(consumos.reduce((sum, c) => sum + c.subtotal, 0));
}

// Costo total como % sobre la venta (antes de impuestos).
export function calcularCostoPorcentaje(costoTotal: number, valorAntesImpuestos: number): number {
  if (valorAntesImpuestos <= 0) return 0;
  return round2((costoTotal / valorAntesImpuestos) * 100);
}

// Utilidad operacional = Valor venta (antes de impuestos) − Costos
// asociados. Se calcula sobre el valor ANTES de impuestos porque el IVA/
// impoconsumo cobrado no es ingreso real de la empresa (confirmado con el
// negocio).
export function calcularUtilidadOperacional(
  valorAntesImpuestos: number,
  costoTotal: number,
): { valor: number; porcentaje: number } {
  const valor = round2(valorAntesImpuestos - costoTotal);
  const porcentaje = valorAntesImpuestos > 0 ? round2((valor / valorAntesImpuestos) * 100) : 0;
  return { valor, porcentaje };
}

// Valor después de impuestos = Valor antes de impuestos × (1 + tasa).
// La tasa es un parámetro configurable (IVA 19%, IVA 5%, Impoconsumo 8%…).
export function calcularValorDespuesImpuestos(
  valorAntesImpuestos: number,
  taxRate: number,
): number {
  return round2(valorAntesImpuestos * (1 + taxRate));
}

// Subtotal de un consumo = cantidad × costo unitario.
export function calcularSubtotalConsumo(quantity: number, unitCost: number): number {
  return round2(quantity * unitCost);
}

// Costo unitario = promedio entre el último precio de compra del
// artículo y su costo unitario en el inventario inicial más reciente que
// se haya ingresado (pedido por el negocio: un solo precio de compra
// puede ser atípico, promediarlo con el inventario da un costo más
// real). Nace para el costo de un consumo de evento, pero se reutiliza
// igual en `inventario.service.ts` para el costo por defecto del
// Inventario Final Físico — es la misma pregunta ("¿qué costo uso
// cuando el operador no escribe uno?") en los dos casos. Casos
// especiales (ajustado 2026-09-24 — promediar con un "último precio de
// compra" de $0 cuando en realidad nunca hubo compra diluía el costo a
// la mitad de forma artificial, no reflejaba nada real):
// - Sin inventario inicial registrado: se usa solo el último precio de
//   compra (no hay con qué promediar).
// - Con inventario inicial pero SIN compras registradas todavía (último
//   precio de compra = $0, que en este sistema siempre significa "nunca
//   se compró" — ver ArticulosPage): se usa el costo del inventario
//   inicial tal cual, sin promediar contra ese $0 que no es un precio real.
// - Con inventario inicial Y con compras registradas (> $0): sí se
//   promedian los dos, como antes.
export function calcularCostoUnitarioPromedio(
  lastPurchasePrice: number,
  inventarioUnitCost: number | null,
): number {
  if (inventarioUnitCost === null) return round2(lastPurchasePrice);
  if (lastPurchasePrice === 0) return round2(inventarioUnitCost);
  return round2((lastPurchasePrice + inventarioUnitCost) / 2);
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// Costo unitario de un artículo cuando se carga un consumo, un conteo o un
// inventario inicial sin costo (post-lanzamiento, 2026-10-12): nunca debe
// quedar en $0 si existe CUALQUIER dato de costo registrado. Orden:
//  1. Último precio de compra, promediado con el costo del inventario más
//     reciente QUE TENGA COSTO (un registro de inventario con costo $0 se
//     ignora en vez de tomarse como "el más reciente") — misma regla de
//     calcularCostoUnitarioPromedio.
//  2. Si nada de eso tiene costo, el último costo unitario con el que ya se
//     cargó un consumo de ese artículo en algún evento.
//  3. $0 solo si de verdad no hay ningún dato.
// `costosInventario` y `costosConsumo` deben venir del más reciente al más
// antiguo.
export function elegirCostoUnitario(fuentes: {
  lastPurchasePrice: number;
  costosInventario: number[];
  costosConsumo: number[];
}): number {
  const costoInventario = fuentes.costosInventario.find((c) => c > 0) ?? null;
  const base = calcularCostoUnitarioPromedio(fuentes.lastPurchasePrice, costoInventario);
  if (base > 0) return base;
  return round2(fuentes.costosConsumo.find((c) => c > 0) ?? 0);
}

// ── Ranking de opciones de menú vendidas (etapa C, 2026-12-17) ────────────
// Lógica extraída del servicio sin cambiar su comportamiento. Cada línea de
// opción de un evento cuenta como UNA unidad vendida de esa opción (un
// evento con 2 opciones suma 1 a cada una), con las personas de ESA línea.
// El total de personas atendidas es la suma de personas de los EVENTOS (no
// de las líneas), para no duplicar a quien come dos opciones.
export interface EventoParaRanking {
  numeroPersonas: number;
  opcionMenuId: string;
  opcionMenu: { name: string };
  opciones: { opcionMenuId: string; numeroPersonas: number; opcionMenu: { name: string } }[];
}

export function armarRankingOpciones(eventos: EventoParaRanking[]) {
  const porOpcion = new Map<
    string,
    { opcionMenuNombre: string; unidadesVendidas: number; personasAtendidas: number }
  >();
  for (const evento of eventos) {
    // Eventos sin líneas (no debería pasar tras la migración): se cuenta la
    // opción principal con las personas del evento.
    const lineas =
      evento.opciones.length > 0
        ? evento.opciones
        : [
            {
              opcionMenuId: evento.opcionMenuId,
              numeroPersonas: evento.numeroPersonas,
              opcionMenu: evento.opcionMenu,
            },
          ];
    for (const linea of lineas) {
      const actual = porOpcion.get(linea.opcionMenuId) ?? {
        opcionMenuNombre: linea.opcionMenu.name,
        unidadesVendidas: 0,
        personasAtendidas: 0,
      };
      actual.unidadesVendidas += 1;
      actual.personasAtendidas += linea.numeroPersonas;
      porOpcion.set(linea.opcionMenuId, actual);
    }
  }

  const ranking = Array.from(porOpcion.entries())
    .map(([opcionMenuId, valores]) => ({ opcionMenuId, ...valores }))
    .sort((a, b) => b.unidadesVendidas - a.unidadesVendidas);

  const totalPersonasAtendidas = eventos.reduce((sum, e) => sum + e.numeroPersonas, 0);
  return { totalPersonasAtendidas, ranking };
}

// ── Impuesto incluido en el precio (ficha 03, 2026-12-23) ─────────────────
// El total que paga el cliente no cambia: la base se saca desde adentro.
export function valoresConImpuestoIncluido(total: number, tasa: number) {
  return {
    valorAntesImpuestos: Math.round((total / (1 + tasa)) * 100) / 100,
    valorDespuesImpuestos: total,
  };
}

// Al guardar una venta que ya tenía el consumo incluido sin tocar su valor ni
// su impuesto, se conservan el total exacto y la marca.
export function conservaIncluido(
  venta: { consumoIncluido: boolean; valorAntesImpuestos: unknown; taxRateId: string | null },
  valorAntesImpuestos: number,
  taxRateId: string | null | undefined,
): boolean {
  return (
    venta.consumoIncluido &&
    (taxRateId ?? null) === venta.taxRateId &&
    Math.abs(Number(venta.valorAntesImpuestos) - valorAntesImpuestos) < 0.01
  );
}
