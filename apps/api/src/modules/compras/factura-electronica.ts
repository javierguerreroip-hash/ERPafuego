import { inflateRawSync } from 'node:zlib';

// Propuesta 005 (etapa 1) — lectura de la factura electrónica colombiana
// (XML UBL de la DIAN). Sin dependencias externas: un lector de ZIP mínimo
// (zlib viene con Node) y un lector de XML mínimo. Todo es lógica pura para
// poder probarla con las cifras de facturas reales.

export class FacturaError extends Error {}

const MAX_BYTES = 10 * 1024 * 1024;

// ───────────────────────────── ZIP ─────────────────────────────

/** Devuelve el texto del primer .xml dentro de un .zip. */
export function extraerXmlDeZip(buf: Buffer): string {
  try {
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new FacturaError('El archivo .zip está dañado.');

    const total = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);

    for (let k = 0; k < total; k++) {
      if (buf.readUInt32LE(p) !== 0x02014b50) throw new FacturaError('El archivo .zip está dañado.');
      const metodo = buf.readUInt16LE(p + 10);
      const tamComprimido = buf.readUInt32LE(p + 20);
      const tamReal = buf.readUInt32LE(p + 24);
      const largoNombre = buf.readUInt16LE(p + 28);
      const largoExtra = buf.readUInt16LE(p + 30);
      const largoComentario = buf.readUInt16LE(p + 32);
      const offsetLocal = buf.readUInt32LE(p + 42);
      const nombre = buf.toString('utf8', p + 46, p + 46 + largoNombre);
      p += 46 + largoNombre + largoExtra + largoComentario;

      if (!/\.xml$/i.test(nombre)) continue;
      if (tamReal > MAX_BYTES) throw new FacturaError('El XML es demasiado grande.');
      if (buf.readUInt32LE(offsetLocal) !== 0x04034b50) {
        throw new FacturaError('El archivo .zip está dañado.');
      }
      const nombreLocal = buf.readUInt16LE(offsetLocal + 26);
      const extraLocal = buf.readUInt16LE(offsetLocal + 28);
      const inicio = offsetLocal + 30 + nombreLocal + extraLocal;
      const datos = buf.subarray(inicio, inicio + tamComprimido);

      let salida: Buffer;
      if (metodo === 0) salida = datos;
      else if (metodo === 8) salida = inflateRawSync(datos, { maxOutputLength: MAX_BYTES });
      else throw new FacturaError('El .zip usa una compresión no soportada.');
      return salida.toString('utf8').replace(/^﻿/, '');
    }
  } catch (error) {
    if (error instanceof FacturaError) throw error;
    throw new FacturaError('No se pudo abrir el archivo .zip.');
  }
  throw new FacturaError('El .zip no trae ningún archivo .xml.');
}

/** Recibe lo que el usuario adjuntó (.zip o .xml) y devuelve el texto del XML. */
export function obtenerXmlDelArchivo(buf: Buffer): string {
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) return extraerXmlDeZip(buf);
  const inicio = buf.subarray(0, 8).toString('latin1');
  if (inicio.startsWith('%PDF')) {
    throw new FacturaError(
      'Este archivo es un PDF sin XML. Adjunta el .zip o el .xml de la factura (la lectura de PDF y fotos llegará más adelante).',
    );
  }
  const texto = buf.toString('utf8').replace(/^﻿/, '');
  if (!texto.trimStart().startsWith('<')) {
    throw new FacturaError('El archivo no es un .zip ni un .xml de factura electrónica.');
  }
  return texto;
}

// ───────────────────────────── XML ─────────────────────────────

export interface XmlNode {
  name: string; // nombre local, sin prefijo de espacio de nombres
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

function decodificarEntidades(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, e: string) => {
    switch (e) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        const codigo = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(codigo) && codigo > 0 && codigo < 0x110000
          ? String.fromCodePoint(codigo)
          : m;
      }
    }
  });
}

function nombreLocal(nombre: string): string {
  const i = nombre.lastIndexOf(':');
  return i >= 0 ? nombre.slice(i + 1) : nombre;
}

/** Fin de la etiqueta que empieza en `desde`, respetando comillas. */
function finDeEtiqueta(fuente: string, desde: number): number {
  let comilla = '';
  for (let i = desde + 1; i < fuente.length; i++) {
    const c = fuente[i];
    if (comilla) {
      if (c === comilla) comilla = '';
    } else if (c === '"' || c === "'") {
      comilla = c;
    } else if (c === '>') {
      return i;
    }
  }
  throw new FacturaError('El XML está mal formado.');
}

export function parseXml(fuente: string): XmlNode {
  const raiz: XmlNode = { name: '#raiz', attrs: {}, children: [], text: '' };
  const pila: XmlNode[] = [raiz];
  let i = 0;

  while (i < fuente.length) {
    const actual = pila[pila.length - 1];
    const lt = fuente.indexOf('<', i);
    if (lt === -1) {
      actual.text += decodificarEntidades(fuente.slice(i));
      break;
    }
    if (lt > i) actual.text += decodificarEntidades(fuente.slice(i, lt));

    if (fuente.startsWith('<!--', lt)) {
      const fin = fuente.indexOf('-->', lt + 4);
      if (fin === -1) throw new FacturaError('El XML está mal formado.');
      i = fin + 3;
    } else if (fuente.startsWith('<![CDATA[', lt)) {
      const fin = fuente.indexOf(']]>', lt + 9);
      if (fin === -1) throw new FacturaError('El XML está mal formado.');
      actual.text += fuente.slice(lt + 9, fin);
      i = fin + 3;
    } else if (fuente.startsWith('<?', lt)) {
      const fin = fuente.indexOf('?>', lt + 2);
      if (fin === -1) throw new FacturaError('El XML está mal formado.');
      i = fin + 2;
    } else if (fuente.startsWith('<!', lt)) {
      // Por seguridad no se aceptan declaraciones DOCTYPE/ENTITY.
      throw new FacturaError('El XML trae una declaración no permitida.');
    } else {
      const gt = finDeEtiqueta(fuente, lt);
      const interior = fuente.slice(lt + 1, gt);
      i = gt + 1;

      if (interior.startsWith('/')) {
        const cierre = nombreLocal(interior.slice(1).trim());
        const abierto = pila.pop();
        if (!abierto || pila.length === 0 || abierto.name !== cierre) {
          throw new FacturaError('El XML está mal formado.');
        }
        continue;
      }

      const autoCierre = interior.endsWith('/');
      const cuerpo = autoCierre ? interior.slice(0, -1) : interior;
      const coincide = /^[^\s/>]+/.exec(cuerpo);
      if (!coincide) throw new FacturaError('El XML está mal formado.');
      const nodo: XmlNode = {
        name: nombreLocal(coincide[0]),
        attrs: {},
        children: [],
        text: '',
      };
      const reAttr = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      const resto = cuerpo.slice(coincide[0].length);
      let m: RegExpExecArray | null;
      while ((m = reAttr.exec(resto)) !== null) {
        nodo.attrs[nombreLocal(m[1])] = decodificarEntidades(m[2] ?? m[3] ?? '');
      }
      actual.children.push(nodo);
      if (!autoCierre) pila.push(nodo);
    }
  }

  if (pila.length !== 1) throw new FacturaError('El XML está mal formado.');
  const primero = raiz.children[0];
  if (!primero) throw new FacturaError('El XML está vacío.');
  return primero;
}

function hijo(n: XmlNode | undefined, nombre: string): XmlNode | undefined {
  return n?.children.find((c) => c.name === nombre);
}

function hijos(n: XmlNode | undefined, nombre: string): XmlNode[] {
  return n ? n.children.filter((c) => c.name === nombre) : [];
}

/** Primer descendiente (en profundidad) con ese nombre. */
function buscar(n: XmlNode | undefined, nombre: string): XmlNode | undefined {
  if (!n) return undefined;
  for (const c of n.children) {
    if (c.name === nombre) return c;
    const dentro = buscar(c, nombre);
    if (dentro) return dentro;
  }
  return undefined;
}

function texto(n: XmlNode | undefined): string {
  return n ? n.text.trim() : '';
}

function numero(s: string): number {
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : 0;
}

function redondear2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Algunos proveedores envían los acentos dañados en el texto ("DOÑA" llega
 * como "DO Y #209;A"). Se corrigen los casos con código numérico para que el
 * nombre quede legible.
 */
export function limpiarTexto(s: string): string {
  return s
    .replace(/\s+Y\s+#(\d{2,4});/g, (_m, n: string) => String.fromCharCode(Number(n)))
    .replace(/#(\d{2,4});/g, (_m, n: string) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

// ───────────────────────────── Factura ─────────────────────────────

export interface FacturaLeidaLinea {
  descripcion: string;
  codigoProveedor: string;
  cantidad: number;
  codigoUnidad: string;
  // Valor de la línea ya con descuentos de línea aplicados, sin impuestos.
  base: number;
  // Impuestos que la factura asigna a ESTA línea.
  impuesto: number;
  // base + impuesto: el costo real de la línea (el costo del negocio es con
  // impuesto incluido).
  costoLinea: number;
}

export interface FacturaLeida {
  tipo: 'FACTURA' | 'NOTA_CREDITO';
  numero: string;
  fecha: string; // AAAA-MM-DD
  fechaVencimiento: string | null;
  contado: boolean;
  moneda: string;
  proveedorNombre: string;
  proveedorNit: string; // solo dígitos
  lineas: FacturaLeidaLinea[];
  // Impuestos del encabezado que ninguna línea trae (ej. impuesto a la
  // bolsa plástica): se llevan como una línea aparte para que el total cuadre.
  impuestosSinLinea: number;
  sumaLineas: number;
  totalFactura: number;
}

/** Abre el "sobre" AttachedDocument de la DIAN y devuelve la factura de adentro. */
function abrirSobre(raiz: XmlNode): XmlNode {
  if (raiz.name !== 'AttachedDocument') return raiz;
  const adjunto = hijo(raiz, 'Attachment');
  const referencia = hijo(adjunto, 'ExternalReference');
  const contenido = texto(hijo(referencia, 'Description'));
  if (!contenido) throw new FacturaError('El sobre de la factura no trae la factura adentro.');
  return parseXml(contenido);
}

export function extraerFactura(xml: string): FacturaLeida {
  const doc = abrirSobre(parseXml(xml));
  if (doc.name !== 'Invoice' && doc.name !== 'CreditNote') {
    throw new FacturaError('El XML no es una factura electrónica.');
  }

  const proveedor = hijo(doc, 'AccountingSupplierParty');
  const nombreProveedor = texto(buscar(proveedor, 'RegistrationName')) || texto(buscar(proveedor, 'Name'));
  const nit = texto(buscar(proveedor, 'CompanyID')).replace(/\D/g, '');

  const medioPago = hijo(doc, 'PaymentMeans');
  const contado = !medioPago || texto(hijo(medioPago, 'ID')) === '1';
  const vence = texto(hijo(medioPago, 'PaymentDueDate')) || texto(hijo(doc, 'DueDate'));

  const total = hijo(doc, 'LegalMonetaryTotal');
  const baseEncabezado = numero(texto(hijo(total, 'LineExtensionAmount')));
  const conImpuestos = numero(texto(hijo(total, 'TaxInclusiveAmount')));
  const aPagar = numero(texto(hijo(total, 'PayableAmount')));

  const nombreLinea = doc.name === 'CreditNote' ? 'CreditNoteLine' : 'InvoiceLine';
  const lineas: FacturaLeidaLinea[] = hijos(doc, nombreLinea).map((l) => {
    const cantidadNodo = hijo(l, 'InvoicedQuantity') ?? hijo(l, 'CreditedQuantity');
    const item = hijo(l, 'Item');
    const base = redondear2(numero(texto(hijo(l, 'LineExtensionAmount'))));
    const impuesto = redondear2(
      hijos(l, 'TaxTotal').reduce((s, t) => s + numero(texto(hijo(t, 'TaxAmount'))), 0),
    );
    return {
      descripcion: limpiarTexto(texto(hijo(item, 'Description'))),
      codigoProveedor:
        texto(hijo(hijo(item, 'StandardItemIdentification'), 'ID')) ||
        texto(hijo(hijo(item, 'SellersItemIdentification'), 'ID')),
      cantidad: numero(texto(cantidadNodo)),
      codigoUnidad: cantidadNodo?.attrs.unitCode ?? '',
      base,
      impuesto,
      costoLinea: redondear2(base + impuesto),
    };
  });

  if (lineas.length === 0) throw new FacturaError('La factura no trae líneas.');

  const sumaBases = redondear2(lineas.reduce((s, l) => s + l.base, 0));
  const sumaImpuestos = redondear2(lineas.reduce((s, l) => s + l.impuesto, 0));
  const totalConImpuestos = conImpuestos || redondear2(sumaBases + sumaImpuestos);
  const impuestosSinLinea = redondear2(
    Math.max(0, totalConImpuestos - (baseEncabezado || sumaBases) - sumaImpuestos),
  );
  const sumaLineas = redondear2(sumaBases + sumaImpuestos + impuestosSinLinea);

  return {
    tipo: doc.name === 'CreditNote' ? 'NOTA_CREDITO' : 'FACTURA',
    numero: texto(hijo(doc, 'ID')),
    fecha: texto(hijo(doc, 'IssueDate')).slice(0, 10),
    fechaVencimiento: vence ? vence.slice(0, 10) : null,
    contado,
    moneda: texto(hijo(doc, 'DocumentCurrencyCode')) || 'COP',
    proveedorNombre: limpiarTexto(nombreProveedor),
    proveedorNit: nit,
    lineas,
    impuestosSinLinea,
    sumaLineas,
    totalFactura: aPagar || totalConImpuestos,
  };
}
