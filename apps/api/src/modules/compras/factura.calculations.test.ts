import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { facturaConvertirSchema } from '@erp-afuego/shared';
import {
  alertasDeFactura,
  armarLineas,
  buscarAlias,
  convertirConEquivalencia,
  convertirLinea,
  familiaUnidadArticulo,
  leerMetrosDelNombre,
  leerPesoDelNombre,
  marcarLineasYaEnFactura,
  nitCoincide,
  normalizarNumeroFactura,
  normalizarTexto,
  sugerirArticulo,
  articuloPorRegla,
  variacionPrecio,
} from './factura-calculos.js';
import {
  FacturaError,
  extraerFactura,
  extraerXmlDeZip,
  limpiarTexto,
  obtenerXmlDelArchivo,
} from './factura-electronica.js';

// Propuesta 005 (etapa 1): las cifras de estas pruebas salen de facturas
// electrónicas reales de A Fuego (diciembre 2026). Si una cuenta cambia, el
// costo, el inventario y el CMV cambian con ella.

const NS =
  'xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" ' +
  'xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" ' +
  'xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"';

interface LineaXml {
  desc: string;
  cant: number;
  unidad: string;
  base: number;
  impuesto?: number;
}

function linea(l: LineaXml): string {
  const tax =
    l.impuesto === undefined
      ? ''
      : `<cac:TaxTotal><cbc:TaxAmount currencyID="COP">${l.impuesto}</cbc:TaxAmount></cac:TaxTotal>`;
  return `<cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${l.unidad}">${l.cant}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="COP">${l.base}</cbc:LineExtensionAmount>
    ${tax}
    <cac:Item><cbc:Description>${l.desc}</cbc:Description>
      <cac:SellersItemIdentification><cbc:ID>COD1</cbc:ID></cac:SellersItemIdentification></cac:Item>
  </cac:InvoiceLine>`;
}

function facturaXml(p: {
  numero?: string;
  medioPago?: string;
  vence?: string;
  base: number;
  conImpuestos: number;
  aPagar: number;
  lineas: LineaXml[];
}): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<Invoice ${NS}>
  <cbc:ID>${p.numero ?? 'FE1'}</cbc:ID>
  <cbc:IssueDate>2026-12-10</cbc:IssueDate>
  <cbc:DocumentCurrencyCode>COP</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party>
    <cac:PartyTaxScheme><cbc:RegistrationName>PROVEEDOR PRUEBA SAS</cbc:RegistrationName>
      <cbc:CompanyID schemeID="4">900607794</cbc:CompanyID></cac:PartyTaxScheme>
  </cac:Party></cac:AccountingSupplierParty>
  <cac:PaymentMeans><cbc:ID>${p.medioPago ?? '1'}</cbc:ID>${
    p.vence ? `<cbc:PaymentDueDate>${p.vence}</cbc:PaymentDueDate>` : ''
  }</cac:PaymentMeans>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="COP">${p.base}</cbc:LineExtensionAmount>
    <cbc:TaxInclusiveAmount currencyID="COP">${p.conImpuestos}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="COP">${p.aPagar}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  ${p.lineas.map(linea).join('\n')}
</Invoice>`;
}

describe('extraerFactura — costo de cada línea con impuesto incluido', () => {
  it('Tortilla de INVERSIONES EURO: base 24.706 + IVA 4.694 = 29.400 (el precio unitario ya traía IVA)', () => {
    const f = extraerFactura(
      facturaXml({
        base: 24706,
        conImpuestos: 29400,
        aPagar: 29400,
        lineas: [
          { desc: 'TORTILLA MAIZ TIA ROSA BIMBO  x 210GR', cant: 4, unidad: 'NIU', base: 24706, impuesto: 4694 },
        ],
      }),
    );
    expect(f.lineas[0].costoLinea).toBe(29400);
    expect(f.impuestosSinLinea).toBe(0);
    expect(f.sumaLineas).toBe(29400);
  });

  it('La Riojana: la línea "Impuesto bolsa plástica" (base 0, impuesto 73) suma al total: 126.000 + 73 = 126.073', () => {
    const f = extraerFactura(
      facturaXml({
        base: 126000,
        conImpuestos: 126073,
        aPagar: 126073,
        lineas: [
          { desc: 'Costilla', cant: 6.3, unidad: 'EA', base: 126000, impuesto: 0 },
          { desc: 'Impuesto Bolsa Plastica', cant: 1, unidad: 'EA', base: 0, impuesto: 73 },
        ],
      }),
    );
    expect(f.lineas.map((l) => l.costoLinea)).toEqual([126000, 73]);
    expect(f.sumaLineas).toBe(126073);
    expect(f.totalFactura).toBe(126073);
  });

  it('AVSA: el descuento ya viene restado en la línea y el impuesto a la bolsa del encabezado (146) se lleva como línea aparte', () => {
    const f = extraerFactura(
      facturaXml({
        base: 454549,
        conImpuestos: 454823,
        aPagar: 454800, // ajuste por redondeo de $23
        lineas: [
          { desc: 'COLOMBINA REFRIGERADA', cant: 22.45, unidad: 'KGM', base: 447877 },
          { desc: 'DOMICILIO SIN IVA', cant: 1, unidad: '94', base: 6000 },
          { desc: 'BOLSA PDV GDE', cant: 2, unidad: '94', base: 672, impuesto: 128 },
        ],
      }),
    );
    expect(f.impuestosSinLinea).toBe(146);
    expect(f.sumaLineas).toBe(454823);
    expect(f.totalFactura).toBe(454800);
    // La diferencia de $23 es redondeo: no genera alerta.
    expect(alertasDeFactura(f, new Date('2026-12-10T12:00:00Z'))).toEqual([]);
    const lineas = armarLineas(f, []);
    expect(lineas).toHaveLength(4);
    expect(lineas[3].esImpuestoSinLinea).toBe(true);
    expect(lineas[3].costoLinea).toBe(146);
  });

  it('un total que no cuadra con las líneas genera alerta', () => {
    const f = extraerFactura(
      facturaXml({
        base: 100000,
        conImpuestos: 100000,
        aPagar: 150000,
        lineas: [{ desc: 'Algo', cant: 1, unidad: 'NIU', base: 100000 }],
      }),
    );
    expect(alertasDeFactura(f, new Date('2026-12-10T12:00:00Z'))).toHaveLength(1);
  });

  it('contado vs crédito: medio de pago 2 es crédito con su vencimiento (FE564, vence 2027-01-09)', () => {
    const credito = extraerFactura(
      facturaXml({
        numero: 'FE564',
        medioPago: '2',
        vence: '2027-01-09',
        base: 210000,
        conImpuestos: 210000,
        aPagar: 210000,
        lineas: [{ desc: 'Carne de hamburguesa 150 GR', cant: 35, unidad: '94', base: 210000 }],
      }),
    );
    expect(credito.contado).toBe(false);
    expect(credito.fechaVencimiento).toBe('2027-01-09');
    expect(credito.numero).toBe('FE564');
    expect(credito.proveedorNit).toBe('900607794');

    const contado = extraerFactura(
      facturaXml({
        base: 1000,
        conImpuestos: 1000,
        aPagar: 1000,
        lineas: [{ desc: 'Algo', cant: 1, unidad: 'NIU', base: 1000 }],
      }),
    );
    expect(contado.contado).toBe(true);
  });

  it('abre el "sobre" AttachedDocument de la DIAN (la factura va dentro de un CDATA)', () => {
    const interna = facturaXml({
      numero: 'FE777',
      base: 5000,
      conImpuestos: 5000,
      aPagar: 5000,
      lineas: [{ desc: 'Pan', cant: 1, unidad: 'NIU', base: 5000 }],
    });
    const sobre = `<?xml version="1.0" encoding="utf-8"?>
<AttachedDocument xmlns="urn:oasis:names:specification:ubl:schema:xsd:AttachedDocument-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>1</cbc:ID>
  <cac:Attachment><cac:ExternalReference>
    <cbc:Description><![CDATA[${interna}]]></cbc:Description>
  </cac:ExternalReference></cac:Attachment>
</AttachedDocument>`;
    const f = extraerFactura(sobre);
    expect(f.numero).toBe('FE777');
    expect(f.lineas[0].costoLinea).toBe(5000);
  });

  it('rechaza un XML que no es factura y declaraciones DOCTYPE', () => {
    expect(() => extraerFactura('<Hola><Mundo/></Hola>')).toThrow(FacturaError);
    expect(() => extraerFactura('<!DOCTYPE x [<!ENTITY a "b">]><Invoice/>')).toThrow(FacturaError);
  });
});

describe('limpiarTexto', () => {
  it('repara los acentos dañados de algunos proveedores', () => {
    expect(limpiarTexto('ARROZ DO Y #209;A PEPA X25 LIB X500 GR')).toBe(
      'ARROZ DOÑA PEPA X25 LIB X500 GR',
    );
  });
});

describe('lectura del .zip', () => {
  function zipDe(nombre: string, contenido: string, deflate: boolean): Buffer {
    const datos = Buffer.from(contenido, 'utf8');
    const comprimido = deflate ? deflateRawSync(datos) : datos;
    const nom = Buffer.from(nombre, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(nom.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(datos.length, 24);
    central.writeUInt16LE(nom.length, 28);
    central.writeUInt32LE(0, 42);
    const cuerpoLocal = Buffer.concat([local, nom, comprimido]);
    const dir = Buffer.concat([central, nom]);
    const fin = Buffer.alloc(22);
    fin.writeUInt32LE(0x06054b50, 0);
    fin.writeUInt16LE(1, 8);
    fin.writeUInt16LE(1, 10);
    fin.writeUInt32LE(dir.length, 12);
    fin.writeUInt32LE(cuerpoLocal.length, 16);
    return Buffer.concat([cuerpoLocal, dir, fin]);
  }

  const xml = facturaXml({
    base: 1000,
    conImpuestos: 1000,
    aPagar: 1000,
    lineas: [{ desc: 'Algo', cant: 1, unidad: 'NIU', base: 1000 }],
  });

  it('saca el XML de un zip comprimido y de uno sin comprimir', () => {
    expect(extraerXmlDeZip(zipDe('ad001.xml', xml, true))).toBe(xml);
    expect(extraerXmlDeZip(zipDe('ad001.xml', xml, false))).toBe(xml);
    expect(obtenerXmlDelArchivo(zipDe('ad001.xml', xml, true))).toBe(xml);
  });

  it('también acepta el .xml suelto, y avisa cuando es un PDF o un archivo cualquiera', () => {
    expect(obtenerXmlDelArchivo(Buffer.from(xml, 'utf8'))).toBe(xml);
    expect(() => obtenerXmlDelArchivo(Buffer.from('%PDF-1.7 ...'))).toThrow(/PDF/);
    expect(() => obtenerXmlDelArchivo(Buffer.from('hola'))).toThrow(FacturaError);
  });

  it('un zip sin .xml o dañado da un error claro', () => {
    expect(() => extraerXmlDeZip(zipDe('factura.pdf', 'x', false))).toThrow(/xml/i);
    expect(() => extraerXmlDeZip(Buffer.from('PK\x03\x04basura'))).toThrow(FacturaError);
  });
});

describe('familiaUnidadArticulo', () => {
  it('reconoce kg y unidad escritos de varias formas', () => {
    expect(familiaUnidadArticulo('kg')).toBe('KG');
    expect(familiaUnidadArticulo('Kg')).toBe('KG');
    expect(familiaUnidadArticulo('Unidad')).toBe('UND');
    expect(familiaUnidadArticulo('und')).toBe('UND');
    expect(familiaUnidadArticulo('Litro')).toBe('OTRA');
  });
});

describe('leerPesoDelNombre', () => {
  it('lee el peso por unidad escrito en la descripción', () => {
    expect(leerPesoDelNombre('Carne de hamburguesa 150 GR').kgPorUnidad).toBeCloseTo(0.15, 6);
    expect(leerPesoDelNombre('TORTILLA MAIZ TIA ROSA BIMBO  x 210GR').kgPorUnidad).toBeCloseTo(0.21, 6);
    expect(leerPesoDelNombre('BAGUETTE PRECOCIDA  x 380 GR').kgPorUnidad).toBeCloseTo(0.38, 6);
    expect(leerPesoDelNombre('Chorizo de ternera 1.4kg').kgPorUnidad).toBeCloseTo(1.4, 6);
    expect(leerPesoDelNombre('Chorizo de ternera 1,4 kg').kgPorUnidad).toBeCloseTo(1.4, 6);
    expect(leerPesoDelNombre('Queso 2 lb').kgPorUnidad).toBeCloseTo(1, 6);
  });

  it('sin peso en el nombre no inventa uno', () => {
    expect(leerPesoDelNombre('Costilla')).toEqual({
      kgPorUnidad: null,
      unidadesPorEmpaque: null,
      ambiguo: false,
    });
  });

  it('varios pesos ("X25 LIB X500 GR") es ambiguo: se pregunta', () => {
    expect(leerPesoDelNombre('ARROZ DOÑA PEPA X25 LIB X500 GR')).toEqual({
      kgPorUnidad: null,
      unidadesPorEmpaque: null,
      ambiguo: true,
    });
  });

  it('"12UND x 25gr" son 12 unidades de 25 g: empaque de 12 y 0,3 kg por unidad de la factura', () => {
    const r = leerPesoDelNombre('PAPA MARGARITA NATURA 12UND x 25gr');
    expect(r.unidadesPorEmpaque).toBe(12);
    expect(r.kgPorUnidad).toBeCloseTo(0.3, 6);
    expect(r.ambiguo).toBe(false);
  });
});

describe('convertirLinea — la unidad del artículo manda y el valor de la línea no cambia', () => {
  it('Lácteos Buenos Aires "x 25 U x 1406.5 G": 6 paquetes son 8,439 kg, no 6 kg', () => {
    const r = convertirLinea({
      costoLinea: 311254,
      cantidadFactura: 6,
      codigoUnidadFactura: '94',
      descripcion: 'CT7351 Chorizo Ternera x 25 U x 1406.5 G',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(8.439);
    expect(r.precioUnitario).toBeCloseTo(36882.81, 1);
  });

  it('Chorizo "20UND*1125GR": el peso es de todo el paquete → 1,125 kg a $49.680/kg', () => {
    const r = convertirLinea({
      costoLinea: 55890,
      cantidadFactura: 1,
      codigoUnidadFactura: '94',
      descripcion: 'CHORIZO COLANTA TERNERA 20UND*1125GR',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(1.125);
    expect(r.precioUnitario).toBe(49680);
  });

  it('el mismo chorizo, con el artículo por unidad, son 20 unidades', () => {
    const r = convertirLinea({
      costoLinea: 55890,
      cantidadFactura: 1,
      codigoUnidadFactura: '94',
      descripcion: 'CHORIZO COLANTA TERNERA 20UND*1125GR',
      unidadArticulo: 'und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(20);
  });

  it('Colombina AVSA: 22,45 kg, costo $447.877 (con el 25 % de descuento ya aplicado) → ≈ $19.950/kg', () => {
    const r = convertirLinea({
      costoLinea: 447877,
      cantidadFactura: 22.45,
      codigoUnidadFactura: 'KGM',
      descripcion: 'COLOMBINA REFRIGERADA',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(22.45);
    expect(r.precioUnitario).toBeCloseTo(19949.98, 2);
    expect(r.requiereConfirmacion).toBe(false);
  });

  it('Hamburguesa de Maribel: 35 und × 150 g = 5,25 kg → $40.000/kg (artículo en kg)', () => {
    const r = convertirLinea({
      costoLinea: 210000,
      cantidadFactura: 35,
      codigoUnidadFactura: '94',
      descripcion: 'Carne de hamburguesa 150 GR',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(5.25);
    expect(r.precioUnitario).toBe(40000);
    expect(r.requiereConfirmacion).toBe(false);
  });

  it('el chorizo del dueño: 1 und, $26.800, 1,4 kg → 1,4 kg a ≈ $19.143/kg', () => {
    const r = convertirLinea({
      costoLinea: 26800,
      cantidadFactura: 1,
      codigoUnidadFactura: 'NIU',
      descripcion: 'Chorizo de ternera 1.4kg',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(1.4);
    expect(r.precioUnitario).toBeCloseTo(19142.86, 2);
  });

  it('Costilla de La Riojana: 6,30 kg aunque el XML la llame "unidad"', () => {
    const r = convertirLinea({
      costoLinea: 126000,
      cantidadFactura: 6.3,
      codigoUnidadFactura: 'EA',
      descripcion: 'Costilla',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(6.3);
    expect(r.precioUnitario).toBe(20000);
    expect(r.alertas.length).toBeGreaterThan(0); // avisa que se tomó como kg
  });

  it('Lomo de Nutresa: el total de la línea manda (3,85 kg, $249.887)', () => {
    const r = convertirLinea({
      costoLinea: 249887,
      cantidadFactura: 3.85,
      codigoUnidadFactura: 'WSD',
      descripcion: 'Lomo Fino Sn Cordon Res E.V. Bos Taurus',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(3.85);
    expect(r.precioUnitario).toBeCloseTo(64905.71, 2);
  });

  it('Arroz Doña Pepa: peso ambiguo → pide confirmar, no adivina', () => {
    const r = convertirLinea({
      costoLinea: 115000,
      cantidadFactura: 2,
      codigoUnidadFactura: 'EA',
      descripcion: 'ARROZ DOÑA PEPA X25 LIB X500 GR',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBeNull();
    expect(r.precioUnitario).toBeNull();
    expect(r.requiereConfirmacion).toBe(true);
  });

  it('Pan y tortilla (artículo por unidad): la cantidad es la de la factura, sin usar el peso del nombre', () => {
    const tortilla = convertirLinea({
      costoLinea: 29400,
      cantidadFactura: 4,
      codigoUnidadFactura: 'NIU',
      descripcion: 'TORTILLA MAIZ TIA ROSA BIMBO  x 210GR',
      unidadArticulo: 'und',
      ultimoPrecio: 0,
    });
    expect(tortilla.cantidad).toBe(4);
    expect(tortilla.precioUnitario).toBe(7350);

    const baguette = convertirLinea({
      costoLinea: 34500,
      cantidadFactura: 6,
      codigoUnidadFactura: 'NIU',
      descripcion: 'BAGUETTE PRECOCIDA  x 380 GR',
      unidadArticulo: 'Unidad',
      ultimoPrecio: 0,
    });
    expect(baguette.cantidad).toBe(6);
    expect(baguette.precioUnitario).toBe(5750);
  });

  it('Papa Margarita "12UND x 25gr": 1 und de la factura por $25.050 son 12 unidades → $2.087,50 cada una', () => {
    const porUnidad = convertirLinea({
      costoLinea: 25050,
      cantidadFactura: 1,
      codigoUnidadFactura: 'NIU',
      descripcion: 'PAPA MARGARITA NATURA 12UND x 25gr',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(porUnidad.cantidad).toBe(12);
    expect(porUnidad.precioUnitario).toBe(2087.5);
    expect(porUnidad.requiereConfirmacion).toBe(false);

    // Si el artículo estuviera en kg: 12 × 25 g = 0,3 kg a $83.500/kg.
    const porKg = convertirLinea({
      costoLinea: 25050,
      cantidadFactura: 1,
      codigoUnidadFactura: 'NIU',
      descripcion: 'PAPA MARGARITA NATURA 12UND x 25gr',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(porKg.cantidad).toBe(0.3);
    expect(porKg.precioUnitario).toBe(83500);
  });

  it('Recipiente "1000 GR ... PQ15": 6 paquetes de 15 por $128.640 son 90 unidades → ≈ $1.429,33 cada una', () => {
    const r = convertirLinea({
      costoLinea: 128640,
      cantidadFactura: 6,
      codigoUnidadFactura: 'NIU',
      descripcion: '1 RECIPIENTE 1000 GR ECOLOGI PQ15 SEED C',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(90);
    expect(r.precioUnitario).toBeCloseTo(1429.33, 2);
    expect(r.requiereConfirmacion).toBe(false);
  });

  it('Plato "PQ20": 6 paquetes de 20 por $81.960 son 120 unidades → $683 cada una ("CJ 17" es la caja y no multiplica)', () => {
    const r = convertirLinea({
      costoLinea: 81960,
      cantidadFactura: 6,
      codigoUnidadFactura: 'NIU',
      descripcion: '5 PLATO 26CM CUADRADO ECOL PQ20 BE CJ 17',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(120);
    expect(r.precioUnitario).toBe(683);
  });

  it('Tenedor "PQ 100" (con espacio): 1 paquete de 100 por $12.190 → 100 unidades a $121,90 ("CJ20" no multiplica)', () => {
    const r = convertirLinea({
      costoLinea: 12190,
      cantidadFactura: 1,
      codigoUnidadFactura: 'NIU',
      descripcion: '3 TENEDOR ALMIDON GD PQ 100 BEGREEN CJ20',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(100);
    expect(r.precioUnitario).toBe(121.9);
  });

  it('Papel aluminio "16 MT ... CJ 40": sin paquete, son 5 rollos de la factura a $3.950,20 (ni los metros ni la caja multiplican)', () => {
    const nombre = '4 PAPEL ALUMINIO 16 MT ALUX CJ 40';
    expect(leerPesoDelNombre(nombre).unidadesPorEmpaque).toBeNull();
    const r = convertirLinea({
      costoLinea: 19751,
      cantidadFactura: 5,
      codigoUnidadFactura: 'NIU',
      descripcion: nombre,
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(5);
    expect(r.precioUnitario).toBe(3950.2);
  });

  it('Papel aluminio con el artículo en metros: 5 rollos × 16 MT = 80 m → $246,89 por metro', () => {
    const nombre = '4 PAPEL ALUMINIO 16 MT ALUX CJ 40';
    expect(leerMetrosDelNombre(nombre)).toBe(16);
    for (const unidad of ['mts', 'Mt', 'Metros', 'm']) {
      const r = convertirLinea({
        costoLinea: 19751,
        cantidadFactura: 5,
        codigoUnidadFactura: 'NIU',
        descripcion: nombre,
        unidadArticulo: unidad,
        ultimoPrecio: 0,
      });
      expect(r.cantidad).toBe(80);
      expect(r.precioUnitario).toBeCloseTo(246.89, 1);
      expect(r.requiereConfirmacion).toBe(false);
    }
  });

  it('metros: "26CM" (centímetros) no es metro, y sin metros en el nombre se pregunta', () => {
    expect(leerMetrosDelNombre('5 PLATO 26CM CUADRADO ECOL PQ20 BE CJ 17')).toBeNull();
    expect(leerMetrosDelNombre('VINIPEL 1,5 MTS')).toBe(1.5);
    const r = convertirLinea({
      costoLinea: 10000,
      cantidadFactura: 2,
      codigoUnidadFactura: 'NIU',
      descripcion: 'PAPEL ALUMINIO ROLLO',
      unidadArticulo: 'mts',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBeNull();
    expect(r.requiereConfirmacion).toBe(true);
  });

  it('Proveedor con cantidades en kg (factura FELA 4126, unidad "UNO"): 15 batatas × $11.000 = 15 kg a $11.000/kg', () => {
    const lineas = [
      { nombre: 'AJO COMUN', cantidad: 1, valor: 20000, precio: 20000 },
      { nombre: 'CEBOLLA BLANCA', cantidad: 4, valor: 16000, precio: 4000 },
      { nombre: 'LECHUGA CRESPA', cantidad: 4, valor: 9200, precio: 2300 },
      { nombre: 'PIMENTON', cantidad: 3, valor: 16500, precio: 5500 },
      { nombre: 'TOMATE CHONTO', cantidad: 3, valor: 15000, precio: 5000 },
      { nombre: 'TOMATE CHERRY', cantidad: 2, valor: 12000, precio: 6000 },
      { nombre: 'BATATA', cantidad: 15, valor: 165000, precio: 11000 },
    ];
    for (const l of lineas) {
      const r = convertirLinea({
        costoLinea: l.valor,
        cantidadFactura: l.cantidad,
        codigoUnidadFactura: 'EA',
        descripcion: l.nombre,
        unidadArticulo: 'kg',
        ultimoPrecio: 0,
        cantidadesEnKg: true,
      });
      expect(r.cantidad).toBe(l.cantidad);
      expect(r.precioUnitario).toBe(l.precio);
      expect(r.requiereConfirmacion).toBe(false);
    }
  });

  it('al cambiar el artículo a mano, el recálculo recibe el proveedor para aplicar la misma regla', () => {
    const pedido = facturaConvertirSchema.parse({
      articuloId: 'a1',
      descripcion: 'AJO COMUN',
      cantidadFactura: 1,
      codigoUnidadFactura: 'EA',
      costoLinea: 20000,
      proveedorId: 'p1',
    });
    expect(pedido.proveedorId).toBe('p1');
    // El proveedor es opcional: el recálculo sin proveedor sigue funcionando.
    expect(
      facturaConvertirSchema.safeParse({ articuloId: 'a1', descripcion: 'x', cantidadFactura: 1, costoLinea: 1 }).success,
    ).toBe(true);
    // Ajo Pelado en kg, 1 × $20.000, proveedor en kg → 1 kg a $20.000 (antes quedaba vacío).
    const r = convertirLinea({
      costoLinea: pedido.costoLinea,
      cantidadFactura: pedido.cantidadFactura,
      codigoUnidadFactura: pedido.codigoUnidadFactura,
      descripcion: pedido.descripcion,
      unidadArticulo: 'Kilos',
      ultimoPrecio: 13500,
      cantidadesEnKg: true,
    });
    expect(r.cantidad).toBe(1);
    expect(r.precioUnitario).toBe(20000);
    expect(r.requiereConfirmacion).toBe(false);
  });

  it('sin la marca del proveedor, esas cantidades enteras se preguntan (no se adivina)', () => {
    const r = convertirLinea({
      costoLinea: 165000,
      cantidadFactura: 15,
      codigoUnidadFactura: 'EA',
      descripcion: 'BATATA',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBeNull();
    expect(r.requiereConfirmacion).toBe(true);
  });

  it('con la marca, el domicilio (artículo por unidad) sigue siendo 1 und y el peso del nombre no se mezcla', () => {
    const domicilio = convertirLinea({
      costoLinea: 15000,
      cantidadFactura: 1,
      codigoUnidadFactura: 'EA',
      descripcion: 'DOMICILIO',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
      cantidadesEnKg: true,
    });
    expect(domicilio.cantidad).toBe(1);
    expect(domicilio.precioUnitario).toBe(15000);
    // Una factura explícita en gramos sigue convirtiéndose a kg aunque el proveedor esté marcado.
    const enGramos = convertirLinea({
      costoLinea: 5000,
      cantidadFactura: 500,
      codigoUnidadFactura: 'GRM',
      descripcion: 'ORÉGANO',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
      cantidadesEnKg: true,
    });
    expect(enGramos.cantidad).toBe(0.5);
    expect(enGramos.precioUnitario).toBe(10000);
  });

  it('familiaUnidadArticulo reconoce los metros', () => {
    expect(familiaUnidadArticulo('Mts')).toBe('MT');
    expect(familiaUnidadArticulo('metros')).toBe('MT');
  });

  it('el paquete solo cuenta si el número no es un peso ni un decimal', () => {
    expect(leerPesoDelNombre('ARROZ PAQUETE X 500 GR').unidadesPorEmpaque).toBeNull();
    expect(leerPesoDelNombre('HARINA PAQ 2.5 KG').unidadesPorEmpaque).toBeNull();
    expect(leerPesoDelNombre('SERVILLETA PQ 100').unidadesPorEmpaque).toBe(100);
    expect(leerPesoDelNombre('VASO PAQUETE X 25').unidadesPorEmpaque).toBe(25);
  });

  it('entero sin peso en un artículo en kg: pide confirmar; en peso para un artículo por unidad: también', () => {
    const sinPeso = convertirLinea({
      costoLinea: 10000,
      cantidadFactura: 3,
      codigoUnidadFactura: 'NIU',
      descripcion: 'Queso campesino',
      unidadArticulo: 'kg',
      ultimoPrecio: 0,
    });
    expect(sinPeso.requiereConfirmacion).toBe(true);
    expect(sinPeso.cantidad).toBeNull();

    const enPeso = convertirLinea({
      costoLinea: 10000,
      cantidadFactura: 2.5,
      codigoUnidadFactura: 'KGM',
      descripcion: 'Pan',
      unidadArticulo: 'und',
      ultimoPrecio: 0,
    });
    expect(enPeso.requiereConfirmacion).toBe(true);
  });

  it('alerta cuando el precio se aleja más de 25 % del de la última compra (atrapa errores de unidades)', () => {
    const base = {
      costoLinea: 210000,
      cantidadFactura: 35,
      codigoUnidadFactura: '94',
      descripcion: 'Carne de hamburguesa 150 GR',
      unidadArticulo: 'kg',
    };
    expect(convertirLinea({ ...base, ultimoPrecio: 20000 }).alertas.join(' ')).toMatch(/100 %/);
    expect(convertirLinea({ ...base, ultimoPrecio: 38000 }).alertas.join(' ')).not.toMatch(/última compra/);
  });
});

describe('variacionPrecio', () => {
  it('sin precio anterior no hay variación', () => {
    expect(variacionPrecio(100, 0)).toBeNull();
    expect(variacionPrecio(125, 100)).toBe(0.25);
  });
});

describe('sugerirArticulo', () => {
  const articulos = [
    { id: 'a1', name: 'Carne de hamburguesa', unit: 'kg', lastPurchasePrice: 0 },
    { id: 'a2', name: 'Salsa de tomate', unit: 'kg', lastPurchasePrice: 0 },
    { id: 'a3', name: 'Costilla de cerdo', unit: 'kg', lastPurchasePrice: 0 },
    { id: 'a4', name: 'Bolsas', unit: 'und', lastPurchasePrice: 0 },
  ];

  it('encuentra el artículo genérico aunque la factura traiga marca o peso', () => {
    expect(sugerirArticulo('Carne de hamburguesa 150 GR', articulos)?.id).toBe('a1');
    expect(sugerirArticulo('SALSA DE TOMATE HEINZ X 400 GR', articulos)?.id).toBe('a2');
    expect(sugerirArticulo('Salsa de tomate Fruco', articulos)?.id).toBe('a2');
    expect(sugerirArticulo('Costilla', articulos)?.id).toBe('a3');
  });

  it('si no se parece a nada no sugiere nada', () => {
    expect(sugerirArticulo('Jugo de naranja', articulos)).toBeNull();
  });
});

describe('mismo artículo con otro nombre', () => {
  const articulos = [
    { id: 'q1', name: 'Queso', unit: 'Kilos', lastPurchasePrice: 0 },
    { id: 'q2', name: 'Queso Para Asar', unit: 'Kilos', lastPurchasePrice: 0 },
  ];

  it('queso papialpa es queso para asar', () => {
    expect(articuloPorRegla('QUESO PAPIALPA ALPINA X 500 G', articulos)?.id).toBe('q2');
    expect(articuloPorRegla('Papialpa bloque', articulos)?.id).toBe('q2');
  });

  it('arepitas cajonera: paquete de 24 unidades aunque el nombre no lo diga', () => {
    const r = convertirLinea({
      costoLinea: 49160,
      cantidadFactura: 4,
      codigoUnidadFactura: 'NIU',
      descripcion: 'AREPITAS YUCA CAJONERA ASAR X 300GR',
      unidadArticulo: 'Und',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(96);
    expect(r.precioUnitario).toBe(512.08);
    expect(r.requiereConfirmacion).toBe(false);
  });

  it('los demás quesos no cambian', () => {
    expect(articuloPorRegla('QUESO DOBLE CREMA', articulos)).toBeNull();
  });
});

describe('memoria del proveedor (etapa 2)', () => {
  const textoArroz = 'ARROZ DOÑA PEPA X25 LIB X500 GR';
  const facturaArroz = () =>
    extraerFactura(
      facturaXml({
        base: 115000,
        conImpuestos: 115000,
        aPagar: 115000,
        lineas: [{ desc: textoArroz, cant: 2, unidad: 'EA', base: 115000 }],
      }),
    );
  const articulos = [
    { id: 'ar', name: 'Arroz', unit: 'kg', lastPurchasePrice: 0 },
    { id: 'otro', name: 'Arroz doña pepa especial', unit: 'kg', lastPurchasePrice: 0 },
  ];

  it('con la equivalencia confirmada antes (12,5 kg por bulto) ya no pregunta: 2 bultos = 25 kg a $4.600/kg', () => {
    const lineas = armarLineas(facturaArroz(), articulos, [
      { codigoProveedor: '', descripcion: normalizarTexto(textoArroz), articuloId: 'ar', equivalencia: 12.5 },
    ]);
    expect(lineas[0].recordado).toBe(true);
    expect(lineas[0].articulo?.id).toBe('ar');
    expect(lineas[0].equivalencia).toBe(12.5);
    expect(lineas[0].conversion?.cantidad).toBe(25);
    expect(lineas[0].conversion?.precioUnitario).toBe(4600);
    expect(lineas[0].conversion?.requiereConfirmacion).toBe(false);
  });

  it('lo recordado gana sobre la sugerencia por parecido de nombre', () => {
    const lineas = armarLineas(facturaArroz(), articulos, [
      { codigoProveedor: '', descripcion: normalizarTexto(textoArroz), articuloId: 'ar', equivalencia: null },
    ]);
    expect(lineas[0].articulo?.id).toBe('ar');
    expect(lineas[0].recordado).toBe(true);
    // Sin equivalencia guardada se usa la conversión automática (aquí el peso es ambiguo: pregunta).
    expect(lineas[0].conversion?.requiereConfirmacion).toBe(true);
  });

  it('sin memoria sigue sugiriendo por nombre y no marca la línea como recordada', () => {
    const lineas = armarLineas(facturaArroz(), articulos, []);
    expect(lineas[0].recordado).toBe(false);
  });

  it('busca primero por el código del proveedor y luego por el texto', () => {
    const aliases = [
      { codigoProveedor: 'COD1', descripcion: 'otro texto', articuloId: 'por-codigo', equivalencia: null },
      { codigoProveedor: '', descripcion: normalizarTexto(textoArroz), articuloId: 'por-texto', equivalencia: null },
    ];
    expect(buscarAlias(aliases, 'COD1', textoArroz)?.articuloId).toBe('por-codigo');
    expect(buscarAlias(aliases, 'OTRO', textoArroz)?.articuloId).toBe('por-texto');
    expect(buscarAlias(aliases, '', 'Algo distinto')).toBeNull();
  });

  it('convertirConEquivalencia avisa de la equivalencia usada y del precio fuera de lo normal', () => {
    const r = convertirConEquivalencia({
      costoLinea: 115000,
      cantidadFactura: 2,
      equivalencia: 12.5,
      unidadArticulo: 'kg',
      ultimoPrecio: 2000,
    });
    expect(r.cantidad).toBe(25);
    expect(r.alertas.join(' ')).toMatch(/Equivalencia recordada/);
    expect(r.alertas.join(' ')).toMatch(/130 %/);
  });
});

describe('peso bruto / neto en el nombre (regla del dueño, 2026-12-11)', () => {
  it('si el nombre trae peso bruto y neto, se toma el bruto', () => {
    const r = leerPesoDelNombre('ANILLOS CALAMAR 1000G BRUTO 700G NETO');
    expect(r.kgPorUnidad).toBeCloseTo(1, 6);
    expect(r.ambiguo).toBe(false);
    expect(r.criterio).toBe('BRUTO');
    expect(leerPesoDelNombre('CAMARON CRUDO 31 35 2000G BRUTO 1400G NETO').kgPorUnidad).toBeCloseTo(2, 6);
  });

  it('funciona también con la etiqueta delante del peso', () => {
    const r = leerPesoDelNombre('CAMARON BRUTO 2000G NETO 1400G');
    expect(r.kgPorUnidad).toBeCloseTo(2, 6);
    expect(r.criterio).toBe('BRUTO');
  });

  it('si solo trae el neto, se toma el neto', () => {
    const r = leerPesoDelNombre('MEJILLON NEGRO 454G NETO');
    expect(r.kgPorUnidad).toBeCloseTo(0.454, 6);
    expect(r.criterio).toBeUndefined();
  });

  it('Distribuidora el Amazonas: anillos 4 bolsas $120.000 → 4 kg a $30.000/kg', () => {
    const r = convertirLinea({
      costoLinea: 120000,
      cantidadFactura: 4,
      codigoUnidadFactura: 'EA',
      descripcion: 'ANILLOS CALAMAR 1000G BRUTO 700G NETO',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 29999,
    });
    expect(r.cantidad).toBe(4);
    expect(r.precioUnitario).toBe(30000);
    expect(r.requiereConfirmacion).toBe(false);
    expect(r.alertas.join(' ')).toMatch(/peso bruto/);
  });

  it('camarón crudo 2 bolsas $136.000 → 4 kg a $34.000/kg y pelado con cola 1 bolsa $75.000 → 2 kg a $37.500/kg', () => {
    const crudo = convertirLinea({
      costoLinea: 136000,
      cantidadFactura: 2,
      codigoUnidadFactura: 'EA',
      descripcion: 'CAMARON CRUDO 31 35 2000G BRUTO 1400G NETO',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 0,
    });
    expect(crudo.cantidad).toBe(4);
    expect(crudo.precioUnitario).toBe(34000);
    const pelado = convertirLinea({
      costoLinea: 75000,
      cantidadFactura: 1,
      codigoUnidadFactura: 'EA',
      descripcion: 'CAMARON CRUDO PELADO CON COLA 2000G BRUTO 1400G NETO',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 0,
    });
    expect(pelado.cantidad).toBe(2);
    expect(pelado.precioUnitario).toBe(37500);
  });

  it('mejillón 3 unidades de 454 g netos por $28.500 → 1,362 kg', () => {
    const r = convertirLinea({
      costoLinea: 28500,
      cantidadFactura: 3,
      codigoUnidadFactura: 'EA',
      descripcion: 'MEJILLON NEGRO 454G NETO',
      unidadArticulo: 'Kilos',
      ultimoPrecio: 0,
    });
    expect(r.cantidad).toBe(1.362);
    expect(r.precioUnitario).toBeCloseTo(20925.11, 2);
  });
});

describe('marcarLineasYaEnFactura (propuesta 006)', () => {
  it('desmarca las líneas cuyo artículo ya está en la factura registrada y deja las que faltan', () => {
    const r = marcarLineasYaEnFactura(['colombina', 'domicilio', 'bolsa', null], ['colombina', 'domicilio']);
    expect(r).toEqual([true, true, false, false]);
  });

  it('con una factura sin líneas registradas no marca ninguna', () => {
    expect(marcarLineasYaEnFactura(['a', 'b'], [])).toEqual([false, false]);
  });
});

describe('normalizarNumeroFactura', () => {
  it('"FE24364", "FE 24364" y "fe-24364" son la misma factura', () => {
    expect(normalizarNumeroFactura('FE24364')).toBe('FE24364');
    expect(normalizarNumeroFactura('FE 24364')).toBe('FE24364');
    expect(normalizarNumeroFactura(' fe-24364 ')).toBe('FE24364');
    expect(normalizarNumeroFactura('FE 24365')).not.toBe(normalizarNumeroFactura('FE24364'));
  });
});

describe('nitCoincide', () => {
  it('compara solo dígitos y tolera el dígito de verificación', () => {
    expect(nitCoincide('900.607.794-4', '900607794')).toBe(true);
    expect(nitCoincide('900607794', '900607794')).toBe(true);
    expect(nitCoincide('9006077944', '900607794')).toBe(true);
    expect(nitCoincide('43079955', '43079955')).toBe(true);
    expect(nitCoincide('800123456', '900607794')).toBe(false);
    expect(nitCoincide('', '900607794')).toBe(false);
  });
});
