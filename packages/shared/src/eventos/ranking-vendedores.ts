// Ranking de ventas por vendedor (ficha 03). Valor antes de impuestos, el
// mismo con el que el Dashboard mide las ventas.
export interface VentaDeVendedor {
  vendedorNombre: string | null;
  valorAntesImpuestos: number;
}

export interface RankingVendedor {
  vendedor: string;
  ventas: number;
  valor: number;
  // Participación sobre el total del período, en porcentaje.
  porcentaje: number;
  promedio: number;
}

export function calcularRankingVendedores(ventas: VentaDeVendedor[]): RankingVendedor[] {
  const porVendedor = new Map<string, { ventas: number; valor: number }>();
  for (const v of ventas) {
    const nombre = v.vendedorNombre ?? 'Sin vendedor';
    const actual = porVendedor.get(nombre) ?? { ventas: 0, valor: 0 };
    porVendedor.set(nombre, { ventas: actual.ventas + 1, valor: actual.valor + v.valorAntesImpuestos });
  }
  const total = ventas.reduce((suma, v) => suma + v.valorAntesImpuestos, 0);
  return [...porVendedor]
    .map(([vendedor, r]) => ({
      vendedor,
      ventas: r.ventas,
      valor: Math.round(r.valor),
      porcentaje: total > 0 ? (r.valor / total) * 100 : 0,
      promedio: Math.round(r.valor / r.ventas),
    }))
    .sort((a, b) => b.valor - a.valor || a.vendedor.localeCompare(b.vendedor));
}
