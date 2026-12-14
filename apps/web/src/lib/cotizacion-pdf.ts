import jsPDF from 'jspdf';
import type {
  CotizacionDTO,
  CotizacionIcono,
  CotizacionLineaInput,
  CotizacionTotales,
} from '@erp-afuego/shared';
import { formatCOP } from './format';

// Genera el PDF de una cotización con el mismo diseño de la plantilla de
// referencia de A Fuego (papel kraft, ilustración esquemática, tabla de
// ítems + logística, totales, condiciones comerciales y firma del
// vendedor). Recibe datos "planos" en vez del DTO completo para poder
// generar el PDF también como vista previa desde el formulario, antes de
// guardar la cotización.
export interface CotizacionPdfData {
  fecha: string;
  asunto: string;
  lugar: string;
  numeroPersonas: number;
  clienteNombre: string;
  items: CotizacionLineaInput[];
  logistica: CotizacionLineaInput[];
  totales: CotizacionTotales;
  condicionesComerciales: string;
  vendedorNombre: string;
  taxRateNombre: string | null;
  icono?: CotizacionIcono | null;
  // Texto del bloque DESCRIPCIÓN; si viene vacío (cotizaciones anteriores) se
  // usan los nombres de los ítems, como antes.
  descripcion?: string;
  // Nombre de la opción de la página (solo cuando hay varias opciones).
  nombreOpcion?: string;
  // Texto que se agrega al nombre del archivo (ej. "_opcion-elegida").
  sufijoArchivo?: string;
  // Propuesta 003: número de versión de una cotización vendida y modificada
  // (de la 2 en adelante se rotula "VERSIÓN N" y se agrega al nombre del archivo).
  version?: number;
  // Propuesta 004: varias opciones de la misma cotización, en un solo archivo
  // (una página por opción). Si viene con 2 o más, cada página usa los
  // items/logística/totales/ilustración/descripción de su opción; si no, el PDF
  // sale igual que siempre con los campos de arriba.
  opciones?: CotizacionPdfOpcion[];
}

export interface CotizacionPdfOpcion {
  nombre: string;
  items: CotizacionLineaInput[];
  logistica: CotizacionLineaInput[];
  totales: CotizacionTotales;
  icono?: CotizacionIcono | null;
  descripcion?: string;
}

const COLOR_KRAFT: [number, number, number] = [240, 230, 210];
const COLOR_INK: [number, number, number] = [28, 25, 23];
const COLOR_ORANGE: [number, number, number] = [234, 88, 12];
const COLOR_MUTED: [number, number, number] = [110, 100, 90];

async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function money(value: number): string {
  return formatCOP(value).replace('COP', '').trim();
}

// Dibuja UNA página de la cotización (la plantilla de siempre). `rotulo` es el
// texto "OPCIÓN 1 DE 3" cuando la cotización tiene varias opciones.
async function dibujarPagina(doc: jsPDF, data: CotizacionPdfData, rotulo: string | null): Promise<void> {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;

  // Fondo kraft + marco delgado, mismo lenguaje visual que las tarjetas
  // ilustradas de la carta.
  doc.setFillColor(...COLOR_KRAFT);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.4);
  doc.rect(margin - 4, margin - 4, pageW - (margin - 4) * 2, pageH - (margin - 4) * 2);

  let cursorY = margin + 4;

  // --- Encabezado: logo + datos del evento ---
  const headerLabelX = pageW - margin - 80;
  const headerValueX = pageW - margin - 55;

  // El logo ocupa todo el hueco del encabezado: desde el margen izquierdo
  // hasta antes de las etiquetas FECHA/ASUNTO/LUGAR/INVITADOS (headerLabelX,
  // con 8 mm de respiro), y de alto hasta 3 mm antes de la línea que lo
  // separa del contenido (cursorY + 28). Se escala conservando la
  // proporción real de la imagen, así que nunca se deforma ni invade nada.
  const logoDataUrl = await urlToDataUrl('/logo-black.png');
  if (logoDataUrl) {
    try {
      const logoBoxX = margin;
      const logoBoxY = cursorY - 2;
      const logoBoxW = headerLabelX - 8 - logoBoxX;
      const logoBoxH = cursorY + 28 - 3 - logoBoxY;
      const props = doc.getImageProperties(logoDataUrl);
      const scale = Math.min(logoBoxW / props.width, logoBoxH / props.height);
      const logoW = props.width * scale;
      const logoH = props.height * scale;
      doc.addImage(logoDataUrl, 'PNG', logoBoxX, logoBoxY + (logoBoxH - logoH) / 2, logoW, logoH);
    } catch {
      // si la imagen no carga, seguimos sin logo — nunca bloquea el PDF
    }
  }

  // Datos del evento. Cada valor se parte en las líneas que necesite dentro
  // del ancho disponible (una dirección larga ya no se sale del formato) y
  // las filas siguientes bajan lo que haga falta.
  const fechaTexto = new Date(`${data.fecha}T00:00:00`).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const valorW = pageW - margin - headerValueX;
  const filasEncabezado: [string, string][] = [
    ['FECHA:', fechaTexto],
    ['CLIENTE:', data.clienteNombre],
    ['ASUNTO:', data.asunto],
    ['LUGAR:', data.lugar],
    ['INVITADOS:', `${data.numeroPersonas} ${data.numeroPersonas === 1 ? 'persona' : 'personas'}`],
  ];
  let headerY = cursorY + 4;
  doc.setFontSize(8);
  for (const [etiqueta, valor] of filasEncabezado) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLOR_ORANGE);
    doc.text(etiqueta, headerLabelX, headerY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_INK);
    const lineas: string[] = doc.splitTextToSize(valor, valorW);
    doc.text(lineas, headerValueX, headerY);
    headerY += lineas.length * 3.5 + 1.2;
  }

  // La altura del encabezado crece solo si los textos largos la necesitan.
  cursorY += Math.max(28, headerY - cursorY);
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.2);
  doc.line(margin, cursorY, pageW - margin, cursorY);
  cursorY += 8;

  // --- Columna izquierda: propuesta + ilustración + descripción ---
  const leftW = 62;
  const leftX = margin;
  let leftY = cursorY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_ORANGE);
  // Propuesta 003: una cotización vendida que se modificó lleva "VERSIÓN N".
  const tituloBase = rotulo ?? 'PROPUESTA';
  doc.text(data.version && data.version > 1 ? `${tituloBase} · VERSIÓN ${data.version}` : tituloBase, leftX, leftY);
  leftY += 6;

  doc.setFont('times', 'bolditalic');
  doc.setFontSize(15);
  doc.setTextColor(...COLOR_INK);
  const asuntoLines = doc.splitTextToSize(data.asunto, leftW);
  doc.text(asuntoLines, leftX, leftY);
  leftY += asuntoLines.length * 6 + 3;

  if (data.icono) {
    const iconDataUrl = await urlToDataUrl(`/cotizacion-icons/${data.icono}.png`);
    if (iconDataUrl) {
      const size = leftW;
      doc.setDrawColor(...COLOR_INK);
      doc.setLineWidth(0.3);
      doc.rect(leftX, leftY, size, size);
      try {
        doc.addImage(iconDataUrl, 'PNG', leftX + 3, leftY + 3, size - 6, size - 6);
      } catch {
        // si la imagen no carga, dejamos el marco vacío
      }
      leftY += size + 6;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_ORANGE);
  doc.text('DESCRIPCIÓN', leftX, leftY);
  leftY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_INK);
  const descripcionTexto = data.descripcion?.trim()
    ? data.descripcion.trim()
    : data.items.map((i) => i.descripcion).join('. ');
  const descLines = doc.splitTextToSize(descripcionTexto, leftW);
  doc.text(descLines, leftX, leftY);
  leftY += descLines.length * 4.5;

  // --- Columna derecha: tabla de ítems + logística + totales ---
  const rightX = margin + leftW + 10;
  const rightW = pageW - margin - rightX;
  let rightY = cursorY;

  // Columnas numéricas alineadas a la derecha, con espacio fijo reservado
  // para cada una (antes CANT y VR UND quedaban casi en la misma posición
  // y el texto se encimaba).
  const colVrTotalX = rightX + rightW;
  const colVrUndX = colVrTotalX - 32;
  const colCantX = colVrUndX - 24;
  const descripcionMaxWidth = colCantX - rightX - 12;

  function tableHeader(title: string) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLOR_INK);
    doc.text(title.toUpperCase(), rightX, rightY);
    doc.setFontSize(7);
    doc.setTextColor(...COLOR_MUTED);
    doc.text('CANT', colCantX, rightY, { align: 'right' });
    doc.text('VR UND', colVrUndX, rightY, { align: 'right' });
    doc.text('VR TOTAL', colVrTotalX, rightY, { align: 'right' });
    rightY += 4;
    doc.setDrawColor(...COLOR_MUTED);
    doc.setLineWidth(0.1);
    doc.line(rightX, rightY, rightX + rightW, rightY);
    rightY += 4;
  }

  function tableRows(lineas: CotizacionLineaInput[]) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR_INK);
    for (const linea of lineas) {
      const nombreLines = doc.splitTextToSize(linea.descripcion, descripcionMaxWidth);
      doc.text(nombreLines, rightX, rightY);
      doc.text(String(linea.cantidad), colCantX, rightY, { align: 'right' });
      doc.text(money(linea.valorUnitario), colVrUndX, rightY, { align: 'right' });
      doc.text(money(linea.cantidad * linea.valorUnitario), colVrTotalX, rightY, {
        align: 'right',
      });
      rightY += Math.max(5, nombreLines.length * 4.2);
    }
  }

  function subtotalRow(label: string, valor: number) {
    doc.setDrawColor(...COLOR_MUTED);
    doc.setLineWidth(0.1);
    doc.line(rightX, rightY, rightX + rightW, rightY);
    rightY += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(label, rightX, rightY);
    doc.text(money(valor), rightX + rightW, rightY, { align: 'right' });
    rightY += 7;
  }

  tableHeader(data.nombreOpcion?.trim() || data.asunto);
  tableRows(data.items);
  subtotalRow('SUB-TOTAL', data.totales.subtotalItems);

  if (data.logistica.length > 0) {
    tableHeader('Logística');
    tableRows(data.logistica);
    subtotalRow('SUB-TOTAL', data.totales.subtotalLogistica);
  }

  // Caja de totales, alineada a la derecha.
  rightY += 2;
  const boxW = 62;
  const boxX = rightX + rightW - boxW;
  const boxLineH = 6;
  const boxH = boxLineH * 3 + 4;
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.3);
  doc.rect(boxX, rightY, boxW, boxH);

  let boxY = rightY + boxLineH;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('SUBTOTAL', boxX + 3, boxY);
  doc.text(money(data.totales.subtotal), boxX + boxW - 3, boxY, { align: 'right' });
  boxY += boxLineH;

  const impuestoLabel = data.taxRateNombre ? data.taxRateNombre.toUpperCase() : 'IMPUESTO';
  doc.text(impuestoLabel, boxX + 3, boxY);
  doc.text(money(data.totales.impuestoValor), boxX + boxW - 3, boxY, { align: 'right' });
  boxY += boxLineH;

  doc.setFillColor(...COLOR_ORANGE);
  doc.rect(boxX, boxY - boxLineH + 2, boxW, boxLineH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL', boxX + 3, boxY);
  doc.text(money(data.totales.total), boxX + boxW - 3, boxY, { align: 'right' });
  doc.setTextColor(...COLOR_INK);

  rightY += boxH + 8;
  leftY = Math.max(leftY, rightY);

  // --- Condiciones comerciales ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_ORANGE);
  doc.text('Condiciones comerciales:', margin, leftY);
  leftY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_INK);
  const condicionesLineas = data.condicionesComerciales.split('\n').filter((l) => l.trim());
  for (const linea of condicionesLineas) {
    const wrapped = doc.splitTextToSize(`• ${linea.trim()}`, pageW - margin * 2);
    doc.text(wrapped, margin, leftY);
    leftY += wrapped.length * 4.2;
  }

  // --- Firma ---
  const firmaY = pageH - margin - 22;
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(13);
  doc.setTextColor(...COLOR_INK);
  doc.text(data.vendedorNombre, pageW / 2, firmaY, { align: 'center' });
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.2);
  doc.line(pageW / 2 - 30, firmaY + 2, pageW / 2 + 30, firmaY + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_MUTED);
  doc.text('Ventas', pageW / 2, firmaY + 6, { align: 'center' });

  // --- Pie de página ---
  const footerY = pageH - margin - 4;
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.1);
  doc.line(margin, footerY - 5, pageW - margin, footerY - 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_ORANGE);
  const colW = (pageW - margin * 2) / 3;
  doc.text('TEL', margin + colW * 0.5, footerY, { align: 'center' });
  doc.text('IG', margin + colW * 1.5, footerY, { align: 'center' });
  doc.text('UBICACIÓN', margin + colW * 2.5, footerY, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR_INK);
  doc.text('305 227 9193', margin + colW * 0.5, footerY + 4, { align: 'center' });
  doc.text('@afuego_eventos', margin + colW * 1.5, footerY + 4, { align: 'center' });
  doc.text('Carrera 30 # 1 sur 28, Loma de Los Parra', margin + colW * 2.5, footerY + 4, {
    align: 'center',
    maxWidth: colW,
  });

}

export async function generateCotizacionPDF(data: CotizacionPdfData): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const opciones = data.opciones ?? [];

  if (opciones.length >= 2) {
    // Un solo archivo, una página por opción.
    for (let i = 0; i < opciones.length; i++) {
      const o = opciones[i];
      if (i > 0) doc.addPage();
      await dibujarPagina(
        doc,
        {
          ...data,
          items: o.items,
          logistica: o.logistica,
          totales: o.totales,
          icono: o.icono,
          descripcion: o.descripcion,
          nombreOpcion: o.nombre,
        },
        `OPCIÓN ${i + 1} DE ${opciones.length}`,
      );
    }
  } else {
    await dibujarPagina(doc, data, null);
  }

  const nombreArchivo = `cotizacion_${data.clienteNombre.replace(/\s+/g, '_')}_${data.fecha}${data.sufijoArchivo ?? ''}${data.version && data.version > 1 ? `_v${data.version}` : ''}.pdf`;
  doc.save(nombreArchivo);
}

// PDF de una cotización guardada. `soloElegida` = solo la opción que aceptó el
// cliente (una página, como un documento de una sola opción); si no, el archivo
// completo con todas las opciones (propuesta 004).
export async function generarPdfCotizacion(c: CotizacionDTO, soloElegida = false): Promise<void> {
  const base = {
    fecha: c.fecha.slice(0, 10),
    asunto: c.asunto,
    lugar: c.lugar,
    numeroPersonas: c.numeroPersonas,
    clienteNombre: c.clienteNombre,
    condicionesComerciales: c.condicionesComerciales,
    vendedorNombre: c.vendedorNombre,
    taxRateNombre: c.taxRateNombre,
    version: c.version,
  };
  const elegida = soloElegida && c.opcionElegida ? c.opciones[c.opcionElegida - 1] : undefined;
  if (elegida) {
    await generateCotizacionPDF({
      ...base,
      items: elegida.items,
      logistica: elegida.logistica,
      totales: elegida.totales,
      icono: elegida.icono,
      descripcion: elegida.descripcion,
      sufijoArchivo: '_opcion-elegida',
    });
    return;
  }
  await generateCotizacionPDF({
    ...base,
    items: c.items,
    logistica: c.logistica,
    totales: c.totales,
    icono: c.icono,
    descripcion: c.descripcion,
    opciones: c.opciones,
  });
}
