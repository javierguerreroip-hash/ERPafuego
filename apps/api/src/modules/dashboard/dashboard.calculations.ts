// Decisión del CMV que muestra el Dashboard (propuesta 002, 2026-11-23):
// el CMV oficial es el del Juego de Inventarios (inicial + compras − conteo
// #2). Solo es válido cuando el período ya tiene conteo #2 en su último día;
// antes del cierre se muestra un valor PARCIAL (consumos de los eventos).
export function resolverFuenteCmv(
  detalle: {
    inventarioFinalFisicoRegistrado: boolean;
    inventarioInicialValue: number;
    comprasValue: number;
  }[],
) {
  const hayConteoDos = detalle.some((d) => d.inventarioFinalFisicoRegistrado);
  // Artículos con movimiento que todavía no tienen conteo #2: el CMV oficial
  // los cuenta como consumidos por completo, y el Dashboard lo avisa.
  const articulosSinConteo = hayConteoDos
    ? detalle.filter(
        (d) => !d.inventarioFinalFisicoRegistrado && (d.inventarioInicialValue > 0 || d.comprasValue > 0),
      ).length
    : 0;
  return {
    hayConteoDos,
    fuente: hayConteoDos ? ('JUEGO_INVENTARIOS' as const) : ('CONSUMOS_EVENTOS' as const),
    articulosSinConteo,
  };
}
