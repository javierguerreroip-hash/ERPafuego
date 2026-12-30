import type { FacturaLeida } from './factura-electronica.js';

// Propuesta 005 (etapa 1) — reglas de costo y de unidades al leer una factura.
// Lógica pura (sin base de datos) para poder probarla con cifras reales.
//
// Regla central: el VALOR de la línea nunca cambia al convertir; solo se
// convierte la cantidad a la unidad del artículo en el ERP y el precio sale de
// dividir el costo de la línea (con impuestos y después de descuentos) entre
// esa cantidad. La unidad la manda el artículo del ERP, no la factura (el
// código de unidad del XML no es confiable: una costilla de 6,30 kg llega como
// "unidad").

export type FamiliaUnidad = 'KG' | 'UND' | 'MT' | 'OTRA';

/** Las unidades de los artículos son texto libre ("kg", "Kg", "und", "Unidad", "mts"…). */
export function familiaUnidadArticulo(unidad: string): FamiliaUnidad {
  const u = normalizarTexto(unidad);
  if (['kg', 'kgs', 'kilo', 'kilos', 'kilogramo', 'kilogramos'].includes(u)) return 'KG';
  if (['und', 'unds', 'unid', 'unidad', 'unidades', 'u', 'ud', 'uds'].includes(u)) return 'UND';
  if (['m', 'mt', 'mts', 'mtr', 'mtrs', 'metro', 'metros'].includes(u)) return 'MT';
  return 'OTRA';
}

type FamiliaCodigo = 'KG' | 'GR' | 'LB' | 'MT' | 'UND' | 'DESCONOCIDA';

/** Código de unidad del XML (UN/ECE) → qué dice la factura. Solo informativo. */
function familiaCodigoFactura(codigo: string): FamiliaCodigo {
  switch (codigo.toUpperCase()) {
    case 'KGM':
    case 'KG':
    case 'KGS':
      return 'KG';
    case 'GRM':
      return 'GR';
    case 'LBR':
    case 'LB':
      return 'LB';
    case 'MTR':
    case 'MT':
    case 'M':
      return 'MT';
    case 'NIU':
    case '94':
    case 'EA':
    case 'C62':
    case 'UN':
      return 'UND';
    default:
      return 'DESCONOCIDA';
  }
}

const KG_POR_LIBRA = 0.5; // la libra comercial colombiana

/** minúsculas, sin tildes, solo letras/números/espacios. */
export function normalizarTexto(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9.,\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clave para comparar números de factura: sin espacios, guiones ni símbolos, en
 * mayúsculas. "FE24364", "FE 24364" y "fe-24364" son la misma factura.
 */
export function normalizarNumeroFactura(numero: string): string {
  return numero.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function numeroDePeso(s: string): number {
  // "1.400" (con 3 decimales exactos tras el punto) es miles; "1,4" es decimal.
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return parseFloat(s.replace(/\./g, ''));
  return parseFloat(s.replace(',', '.'));
}

export interface PesoDelNombre {
  // kg por cada unidad de la factura (empaque completo); null si el nombre
  // no dice el peso.
  kgPorUnidad: number | null;
  // Cuántas unidades trae cada unidad de la factura cuando el nombre lo dice
  // ("12UND x 25gr" → 12); null si no dice.
  unidadesPorEmpaque: number | null;
  // true si el nombre trae varios pesos ("X25 LIB X500 GR"): hay que
  // preguntar en lugar de adivinar.
  ambiguo: boolean;
  // 'BRUTO' cuando el nombre trae peso bruto y neto y se tomó el bruto (regla
  // del dueño, 2026-12-11). Ausente en los demás casos.
  criterio?: 'BRUTO';
}

/**
 * Lee el empaque y el peso escritos en la descripción ("150 GR", "1.4kg",
 * "12UND x 25gr"). "12UND x 25gr" son 12 unidades de 25 g: 0,3 kg por cada
 * unidad de la factura.
 */
export function leerPesoDelNombre(descripcion: string): PesoDelNombre {
  const t = normalizarTexto(descripcion);
  const re = /(\d+(?:[.,]\d+)*)\s*(kilogramos|kilos|kilo|kgs|kg|gramos|grs|gr|g|libras|libra|lbs|lb|lib)\b/g;
  const pesos: number[] = [];
  // Etiqueta (bruto/neto) de cada peso: "1000G BRUTO 700G NETO" la trae detrás
  // del peso; "BRUTO 1000G NETO 700G" la trae delante.
  // Si la primera etiqueta aparece después del primer peso, el estilo es "peso + etiqueta".
  const posEtiqueta = t.search(/\b(?:bruto|neto)\b/);
  const primerPeso = new RegExp(re.source).exec(t);
  const etiquetaDetras = posEtiqueta >= 0 && primerPeso !== null && posEtiqueta > primerPeso.index;
  const etiquetas: (string | null)[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t)) !== null) {
    const valor = numeroDePeso(m[1]);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    const u = m[2];
    if (u.startsWith('k')) pesos.push(valor);
    else if (u.startsWith('l')) pesos.push(valor * KG_POR_LIBRA);
    else pesos.push(valor / 1000);
    const trozo = etiquetaDetras
      ? /^\s*(bruto|neto)\b/.exec(t.slice(re.lastIndex))
      : /(bruto|neto)\s*$/.exec(t.slice(0, m.index));
    etiquetas.push(trozo ? trozo[1] : null);
  }
  // Empaque: "12UND" o "PQ15" / "PAQ 15" / "PAQUETE X 15" (paquete de 15 unidades,
  // 2026-12-15). El paquete solo cuenta si el número NO es un peso o volumen
  // ("PAQUETE X 500 GR" no es un paquete de 500 unidades) ni un decimal.
  const empaqueTexto = /\b(\d+)\s*(und|unds|unid|unidades|uds|ud)\b/.exec(t);
  const paqueteTexto =
    /\b(?:pq|pqt|pqte|paq|paquete|paquetes)\s*(?:x\s*)?(\d+)\b(?![.,]\d)(?!\s*(?:kilogramos|kilos|kilo|kgs|kg|gramos|grs|gr|g|libras|libra|lbs|lb|lib|ml|lt|cc|l)\b)/.exec(
      t,
    );
  const empaque = empaqueTexto
    ? parseInt(empaqueTexto[1], 10)
    : paqueteTexto
      ? parseInt(paqueteTexto[1], 10)
      : 0;
  const unidadesPorEmpaque = empaque > 1 ? empaque : null;

  if (pesos.length === 0) return { kgPorUnidad: null, unidadesPorEmpaque, ambiguo: false };
  // Regla del dueño: si el nombre dice el peso BRUTO, se usa siempre el bruto
  // (aunque traiga también el neto); si no lo dice, se usa el neto o el único peso.
  const indicesBruto = etiquetas.flatMap((e, i) => (e === 'bruto' ? [i] : []));
  if (pesos.length > 1 && indicesBruto.length === 1) {
    const bruto = pesos[indicesBruto[0]];
    const kgBruto = unidadesPorEmpaque ? bruto * unidadesPorEmpaque : bruto;
    return { kgPorUnidad: kgBruto, unidadesPorEmpaque, ambiguo: false, criterio: 'BRUTO' };
  }
  if (pesos.length > 1) return { kgPorUnidad: null, unidadesPorEmpaque, ambiguo: true };
  // "20UND*1125GR" (con asterisco): los 1.125 g son de TODO el paquete, no de
  // cada unidad (regla del dueño, 2026-12-27). "12UND x 25gr" sigue siendo por
  // unidad. Se mira el texto original porque normalizar quita el asterisco.
  const pesoDelPaquete = /\d\s*(?:und|unds|unid|unidades|uds|ud)\s*\*\s*\d+(?:[.,]\d+)*\s*(?:kilos|kilo|kgs|kg|gramos|grs|gr|g|libras|libra|lbs|lb|lib)\b/i.test(
    descripcion,
  );
  const kg = unidadesPorEmpaque && !pesoDelPaquete ? pesos[0] * unidadesPorEmpaque : pesos[0];
  return { kgPorUnidad: kg, unidadesPorEmpaque, ambiguo: false };
}

/**
 * Metros que trae cada unidad de la factura según el nombre ("PAPEL ALUMINIO
 * 16 MT" → 16). null si el nombre no dice metros. Solo cuenta un número pegado
 * a la unidad de metro (mt, mts, metros): "26CM" (centímetros) no es metro.
 */
export function leerMetrosDelNombre(descripcion: string): number | null {
  const t = normalizarTexto(descripcion);
  const m = /(\d+(?:[.,]\d+)*)\s*(metros|metro|mtrs|mtr|mts|mt|m)\b/.exec(t);
  if (!m) return null;
  const valor = numeroDePeso(m[1]);
  return Number.isFinite(valor) && valor > 0 ? valor : null;
}

function redondear(v: number, decimales: number): number {
  const f = 10 ** decimales;
  return Math.round(v * f) / f;
}

/** Variación del precio nuevo frente al último (0,25 = 25 % más caro). */
export function variacionPrecio(nuevo: number, ultimo: number): number | null {
  if (!(ultimo > 0)) return null;
  return (nuevo - ultimo) / ultimo;
}

export const UMBRAL_ALERTA_PRECIO = 0.25;

export interface ConversionLinea {
  cantidad: number | null;
  precioUnitario: number | null;
  alertas: string[];
  requiereConfirmacion: boolean;
}

export interface ConversionEntrada {
  costoLinea: number;
  cantidadFactura: number;
  codigoUnidadFactura: string;
  descripcion: string;
  unidadArticulo: string;
  ultimoPrecio: number;
  // El proveedor factura "unidad" pero la cantidad es en kg (Proveedores →
  // "Sus facturas traen la cantidad en kg").
  cantidadesEnKg?: boolean;
}

export function convertirLinea(e: ConversionEntrada): ConversionLinea {
  const familia = familiaUnidadArticulo(e.unidadArticulo);
  const codigo = familiaCodigoFactura(e.codigoUnidadFactura);
  const peso = leerPesoDelNombre(e.descripcion);
  const alertas: string[] = [];
  let cantidad: number | null = null;
  let confirmar = false;
  const porPaquete = reglaDe(e.descripcion)?.unidadesPorPaquete;

  if (familia === 'UND') {
    if (codigo === 'KG' || codigo === 'GR' || codigo === 'LB') {
      confirmar = true;
      alertas.push(
        `La factura trae esta línea en peso pero el artículo se maneja por ${e.unidadArticulo}: indica la cantidad en unidades.`,
      );
    } else if (porPaquete !== undefined) {
      cantidad = e.cantidadFactura * porPaquete;
      alertas.push(
        `Este producto viene en paquetes de ${porPaquete} unidades: ${e.cantidadFactura} × ${porPaquete} und.`,
      );
    } else if (peso.unidadesPorEmpaque !== null) {
      // "12UND" o "PQ15": cada unidad de la factura es un empaque de 12 (o 15) unidades.
      cantidad = e.cantidadFactura * peso.unidadesPorEmpaque;
      alertas.push(
        `Convertido a unidades usando el empaque del nombre: ${e.cantidadFactura} × ${peso.unidadesPorEmpaque} und.`,
      );
    } else {
      cantidad = e.cantidadFactura;
    }
  } else if (familia === 'KG') {
    if (codigo === 'KG') {
      cantidad = e.cantidadFactura;
    } else if (codigo === 'GR') {
      cantidad = e.cantidadFactura / 1000;
    } else if (codigo === 'LB') {
      cantidad = e.cantidadFactura * KG_POR_LIBRA;
    } else if (e.cantidadesEnKg) {
      // Proveedor marcado: todo lo que vende se mide en kg, aunque la factura
      // diga "unidad" y la cantidad sea un entero (4, 15…). No se pregunta.
      cantidad = e.cantidadFactura;
      alertas.push('Este proveedor factura la cantidad en kg: se tomó la cantidad de la factura como kg.');
    } else if (peso.kgPorUnidad !== null) {
      cantidad = e.cantidadFactura * peso.kgPorUnidad;
      alertas.push(
        `Convertido a kg usando el peso${peso.criterio === 'BRUTO' ? ' bruto' : ''} del nombre: ${e.cantidadFactura} und × ${redondear(peso.kgPorUnidad, 3)} kg.`,
      );
    } else if (peso.ambiguo) {
      confirmar = true;
      alertas.push('El nombre trae varios pesos: confirma cuántos kg son en total.');
    } else if (!Number.isInteger(e.cantidadFactura)) {
      cantidad = e.cantidadFactura;
      alertas.push(
        'La factura no indica unidad de peso; se tomó la cantidad como kg. Verifica que sea correcto.',
      );
    } else {
      confirmar = true;
      alertas.push('La factura no dice cuánto pesa cada unidad: indica los kg totales.');
    }
  } else if (familia === 'MT') {
    // Artículo que se mide por metros (papel aluminio, vinipel…): la factura trae
    // rollos y el nombre dice los metros de cada uno ("16 MT").
    const metros = leerMetrosDelNombre(e.descripcion);
    if (codigo === 'MT') {
      cantidad = e.cantidadFactura;
    } else if (metros !== null) {
      const porEmpaque = peso.unidadesPorEmpaque ?? 1;
      cantidad = e.cantidadFactura * metros * porEmpaque;
      alertas.push(
        `Convertido a metros usando el nombre: ${e.cantidadFactura} und × ${redondear(metros * porEmpaque, 3)} m.`,
      );
    } else {
      confirmar = true;
      alertas.push('La factura no dice cuántos metros trae cada unidad: indica los metros totales.');
    }
  } else {
    cantidad = e.cantidadFactura;
    confirmar = true;
    alertas.push(
      `La unidad del artículo (${e.unidadArticulo}) no es kg, unidad ni metro: verifica la cantidad y el precio.`,
    );
  }

  if (cantidad !== null && !(cantidad > 0)) cantidad = null;
  const cantidadFinal = cantidad === null ? null : redondear(cantidad, 3);
  const precio =
    cantidadFinal === null ? null : redondear(e.costoLinea / cantidadFinal, 2);

  const alertaPrecio = alertaDePrecio(precio, e.ultimoPrecio);
  if (alertaPrecio) alertas.push(alertaPrecio);

  return { cantidad: cantidadFinal, precioUnitario: precio, alertas, requiereConfirmacion: confirmar };
}

/** Aviso cuando el precio se aleja más de 25 % del de la última compra. */
function alertaDePrecio(precio: number | null, ultimoPrecio: number): string | null {
  if (precio === null || !(ultimoPrecio > 0)) return null;
  const v = variacionPrecio(precio, ultimoPrecio);
  if (v === null || Math.abs(v) <= UMBRAL_ALERTA_PRECIO) return null;
  return `El precio es ${Math.round(Math.abs(v) * 100)} % ${v > 0 ? 'mayor' : 'menor'} que el de la última compra. Revisa unidades y cantidad.`;
}

/**
 * Propuesta 005 (etapa 2): cuando el usuario ya confirmó antes cuántas unidades
 * del artículo trae cada unidad de la factura (ej. 12,5 kg por bulto), se usa
 * esa equivalencia sin volver a preguntar.
 */
export function convertirConEquivalencia(e: {
  costoLinea: number;
  cantidadFactura: number;
  equivalencia: number;
  unidadArticulo: string;
  ultimoPrecio: number;
}): ConversionLinea {
  const cantidad = redondear(e.cantidadFactura * e.equivalencia, 3);
  const valida = cantidad > 0;
  const precio = valida ? redondear(e.costoLinea / cantidad, 2) : null;
  const alertas = [
    `Equivalencia recordada de compras anteriores: 1 de la factura = ${e.equivalencia} ${e.unidadArticulo}.`,
  ];
  const alertaPrecio = alertaDePrecio(precio, e.ultimoPrecio);
  if (alertaPrecio) alertas.push(alertaPrecio);
  return {
    cantidad: valida ? cantidad : null,
    precioUnitario: precio,
    alertas,
    requiereConfirmacion: !valida,
  };
}

// ───────────────────────── Sugerencia de artículo ─────────────────────────

const PALABRAS_VACIAS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'x', 'y', 'con', 'sin', 'para', 'en', 'por',
  'und', 'unds', 'unid', 'unidad', 'unidades', 'gr', 'grs', 'g', 'kg', 'kgs', 'lb', 'lib',
  'lbs', 'ml', 'lt', 'cc',
]);

function palabrasClave(s: string): Set<string> {
  const palabras = normalizarTexto(s)
    .split(' ')
    .filter((p) => p.length > 1 && !/\d/.test(p) && !PALABRAS_VACIAS.has(p))
    .map((p) => (p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p));
  return new Set(palabras);
}

/** 0 a 1: qué tan parecido es el texto de la factura al nombre del artículo. */
export function similitud(a: string, b: string): number {
  const A = palabrasClave(a);
  const B = palabrasClave(b);
  if (A.size === 0 || B.size === 0) return 0;
  let comunes = 0;
  for (const p of A) if (B.has(p)) comunes++;
  if (comunes === 0) return 0;
  return 0.5 * (comunes / Math.max(A.size, B.size)) + 0.5 * (comunes / Math.min(A.size, B.size));
}

export interface ArticuloBasico {
  id: string;
  name: string;
  unit: string;
  lastPurchasePrice: number;
}

export const UMBRAL_SUGERENCIA = 0.6;

export function sugerirArticulo(
  descripcion: string,
  articulos: ArticuloBasico[],
): ArticuloBasico | null {
  let mejor: ArticuloBasico | null = null;
  let mejorPuntaje = 0;
  for (const a of articulos) {
    const p = similitud(descripcion, a.name);
    if (p > mejorPuntaje) {
      mejorPuntaje = p;
      mejor = a;
    }
  }
  return mejorPuntaje >= UMBRAL_SUGERENCIA ? mejor : null;
}

// Nombres distintos de un mismo artículo: reglas fijadas por el dueño (ficha 02).
// Van por encima de la memoria del proveedor y del parecido de nombre.
const MISMO_ARTICULO: { texto: RegExp; articulo: string; unidadesPorPaquete?: number }[] = [
  { texto: /\b(queso )?papi ?alpa\b/, articulo: 'queso para asar' },
  // El nombre no dice cuántas trae el paquete: son 24 (regla del dueño, 2026-12-29).
  { texto: /\barepitas? (de )?yuca cajonera asar\b/, articulo: 'arepas parrilleritas', unidadesPorPaquete: 24 },
];

function reglaDe(descripcion: string) {
  const t = normalizarTexto(descripcion);
  return MISMO_ARTICULO.find((r) => r.texto.test(t));
}

export function articuloPorRegla(
  descripcion: string,
  articulos: ArticuloBasico[],
): ArticuloBasico | null {
  const regla = reglaDe(descripcion);
  if (!regla) return null;
  return articulos.find((a) => normalizarTexto(a.name) === regla.articulo) ?? null;
}

// ───────────────────────────── Proveedor ─────────────────────────────

/** El NIT del XML no trae dígito de verificación; en Proveedores puede traerlo. */
export function nitCoincide(identificacionProveedor: string, nitFactura: string): boolean {
  const a = identificacionProveedor.replace(/\D/g, '');
  const b = nitFactura.replace(/\D/g, '');
  if (!a || !b) return false;
  if (a === b) return true;
  return (a.length === b.length + 1 && a.startsWith(b)) || (b.length === a.length + 1 && b.startsWith(a));
}

// ───────────────────────────── Armado del borrador ─────────────────────────────

export interface LineaArmada {
  descripcion: string;
  codigoProveedor: string;
  cantidadFactura: number;
  codigoUnidadFactura: string;
  costoLinea: number;
  esImpuestoSinLinea: boolean;
  articulo: ArticuloBasico | null;
  conversion: ConversionLinea | null;
  // El artículo viene de la memoria del proveedor (no de la sugerencia por nombre).
  recordado: boolean;
  equivalencia: number | null;
}

/** Lo que el sistema recuerda de un producto de un proveedor. */
export interface AliasBasico {
  codigoProveedor: string;
  descripcion: string; // ya normalizada
  articuloId: string;
  equivalencia: number | null;
}

/** Primero por código del proveedor (más estable), luego por el texto normalizado. */
export function buscarAlias(
  aliases: AliasBasico[],
  codigoProveedor: string,
  descripcion: string,
): AliasBasico | null {
  if (codigoProveedor) {
    const porCodigo = aliases.find((a) => a.codigoProveedor === codigoProveedor);
    if (porCodigo) return porCodigo;
  }
  const texto = normalizarTexto(descripcion);
  return aliases.find((a) => a.descripcion === texto) ?? null;
}

export const TOLERANCIA_TOTAL = 100; // pesos; cubre los redondeos de la factura

export function armarLineas(
  factura: FacturaLeida,
  articulos: ArticuloBasico[],
  aliases: AliasBasico[] = [],
  opciones: { cantidadesEnKg?: boolean } = {},
): LineaArmada[] {
  const base = factura.lineas.map((l) => ({
    descripcion: l.descripcion,
    codigoProveedor: l.codigoProveedor,
    cantidadFactura: l.cantidad,
    codigoUnidadFactura: l.codigoUnidad,
    costoLinea: l.costoLinea,
    esImpuestoSinLinea: false,
  }));
  if (factura.impuestosSinLinea > 0.5) {
    base.push({
      descripcion: 'Impuestos de la factura sin línea (ej. impuesto a la bolsa)',
      codigoProveedor: '',
      cantidadFactura: 1,
      codigoUnidadFactura: 'NIU',
      costoLinea: factura.impuestosSinLinea,
      esImpuestoSinLinea: true,
    });
  }

  return base.map((l) => {
    // 1) Regla del dueño; 2) memoria del proveedor; 3) parecido de nombre.
    const alias = buscarAlias(aliases, l.codigoProveedor, l.descripcion);
    const recordadoArticulo = alias ? articulos.find((a) => a.id === alias.articuloId) : undefined;
    const textoBusqueda = l.esImpuestoSinLinea ? 'impuesto bolsa' : l.descripcion;
    const articulo =
      articuloPorRegla(l.descripcion, articulos) ??
      recordadoArticulo ??
      sugerirArticulo(textoBusqueda, articulos);
    const recordado = recordadoArticulo !== undefined && recordadoArticulo.id === articulo?.id;
    // El paquete fijado por regla pesa más que la equivalencia recordada.
    const equivalencia =
      recordado && alias && !reglaDe(l.descripcion)?.unidadesPorPaquete ? alias.equivalencia : null;

    let conversion: ConversionLinea | null = null;
    if (articulo) {
      conversion =
        equivalencia !== null
          ? convertirConEquivalencia({
              costoLinea: l.costoLinea,
              cantidadFactura: l.cantidadFactura,
              equivalencia,
              unidadArticulo: articulo.unit,
              ultimoPrecio: articulo.lastPurchasePrice,
            })
          : convertirLinea({
              costoLinea: l.costoLinea,
              cantidadFactura: l.cantidadFactura,
              codigoUnidadFactura: l.codigoUnidadFactura,
              descripcion: l.descripcion,
              unidadArticulo: articulo.unit,
              ultimoPrecio: articulo.lastPurchasePrice,
              cantidadesEnKg: opciones.cantidadesEnKg,
            });
    }
    return { ...l, articulo, conversion, recordado, equivalencia };
  });
}

/**
 * Propuesta 006: al cargar una factura que ya está registrada, las líneas cuyo
 * artículo ya está en esa factura se marcan para no repetirlas (el usuario
 * puede volver a marcarlas si el mismo artículo aparece dos veces).
 */
export function marcarLineasYaEnFactura(
  articuloIdsDeLasLineas: (string | null)[],
  articuloIdsRegistrados: string[],
): boolean[] {
  const registrados = new Set(articuloIdsRegistrados);
  return articuloIdsDeLasLineas.map((id) => id !== null && registrados.has(id));
}

/** Avisos generales del borrador (total que no cuadra, etc.). */
export function alertasDeFactura(factura: FacturaLeida, hoy: Date): string[] {
  const alertas: string[] = [];
  const diferencia = Math.abs(factura.totalFactura - factura.sumaLineas);
  if (diferencia > TOLERANCIA_TOTAL) {
    alertas.push(
      `El total de la factura no cuadra con la suma de las líneas (diferencia de ${Math.round(diferencia).toLocaleString('es-CO')} pesos). Revisa antes de guardar.`,
    );
  }
  if (factura.moneda !== 'COP') {
    alertas.push(`La factura viene en ${factura.moneda}, no en pesos colombianos.`);
  }
  const fecha = new Date(`${factura.fecha}T12:00:00Z`);
  if (!Number.isNaN(fecha.getTime()) && fecha.getTime() > hoy.getTime() + 2 * 24 * 3600 * 1000) {
    alertas.push('La fecha de la factura es futura.');
  }
  if (!factura.contado && !factura.fechaVencimiento) {
    alertas.push('La factura es a crédito pero no trae fecha de vencimiento: ingrésala.');
  }
  return alertas;
}
