// ─────────────────────────────────────────────────────────────────────────────
// Apps Script de A Fuego: descarga las facturas del correo a Drive y, desde la
// propuesta 005 (etapa 4), también las envía a la BANDEJA DE FACTURAS del ERP.
//
// Lo que ya existía NO cambia: las constantes y descargarFacturas() son las
// mismas, salvo la última línea de descargarFacturas() (llama al envío al ERP).
// Todo lo nuevo está abajo, bajo "ENVÍO AL ERP".
//
// La URL del ERP y la clave secreta NO van escritas aquí: se guardan en
// Propiedades del script (Configuración del proyecto → Propiedades del script):
//   ERP_URL   = https://erpafuego.netlify.app
//   ERP_CLAVE = (la clave que se crea en Netlify como BANDEJA_API_KEY)
// ─────────────────────────────────────────────────────────────────────────────

const FOLDER_ID = '1jh-hkO_QGQ2Kju1QV8koiIvMAcnBWdZN';
const ETIQUETA = 'Facturas-Descargadas-2';

const QUERY = 'has:attachment after:2026/08/31 -label:' + ETIQUETA + ' (' +
  'subject:(factura OR "factura electronica" OR "factura electrónica" OR felectronica OR ' +
  '"documento electronico" OR "documento electrónico" OR "cuenta de cobro" OR "cuentas de cobro" OR ' +
  '"cuenta por pagar" OR "cuentas por pagar" OR FE OR ";01;") ' +
  'OR filename:(factura OR fe OR felectronica OR "cuenta de cobro" OR cuentadecobro OR "documento electronico")' +
  ')';

function descargarFacturas() {
  const carpeta = DriveApp.getFolderById(FOLDER_ID);
  const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  const hilos = GmailApp.search(QUERY, 0, 50);

  hilos.forEach(hilo => {
    hilo.getMessages().forEach(msg => {
      const fecha = Utilities.formatDate(msg.getDate(), 'America/Bogota', 'yyyy-MM-dd');
      msg.getAttachments({ includeInlineImages: false }).forEach(adj => {
        const nombre = fecha + ' - ' + adj.getName();
        if (!carpeta.getFilesByName(nombre).hasNext()) {
          carpeta.createFile(adj.copyBlob()).setName(nombre);
        }
      });
    });
    hilo.addLabel(etiqueta); // marca el correo para no procesarlo de nuevo
  });

  // NUEVO: después de guardar en Drive, manda las facturas al ERP.
  try {
    enviarFacturasAlERP();
  } catch (e) {
    console.log('No se pudo enviar al ERP: ' + e);
  }
}

// ───────────────────────────── ENVÍO AL ERP ──────────────────────────────────

const DIAS_ATRAS = 7;         // solo revisa archivos de la carpeta de los últimos 7 días
const MAX_BYTES = 4000000;    // el ERP no acepta archivos de más de 4 MB
const MAX_POR_CORRIDA = 40;   // máximo de envíos en cada ejecución (para no pasar el tiempo límite)

function enviarFacturasAlERP() {
  const props = PropertiesService.getScriptProperties();
  const erpUrl = props.getProperty('ERP_URL');
  const clave = props.getProperty('ERP_CLAVE');
  if (!erpUrl || !clave) {
    console.log('Falta ERP_URL o ERP_CLAVE en las Propiedades del script. No se envía nada al ERP.');
    return;
  }
  const destino = erpUrl.replace(/\/+$/, '') + '/api/integraciones/bandeja-facturas';

  const desde = Utilities.formatDate(
    new Date(Date.now() - DIAS_ATRAS * 24 * 60 * 60 * 1000), 'UTC', "yyyy-MM-dd'T'HH:mm:ss");
  const carpeta = DriveApp.getFolderById(FOLDER_ID);
  const archivos = carpeta.searchFiles('modifiedDate > "' + desde + '"');

  let intentos = 0;
  while (archivos.hasNext() && intentos < MAX_POR_CORRIDA) {
    const archivo = archivos.next();
    const nombre = archivo.getName();

    // Solo zips y xml; los que ya se enviaron (o se descartaron) quedan marcados en su descripción.
    if (!/\.(zip|xml)$/i.test(nombre)) continue;
    if ((archivo.getDescription() || '').indexOf('ERP:') === 0) continue;
    if (archivo.getSize() > MAX_BYTES) {
      archivo.setDescription('ERP: omitido, pesa más de 4 MB');
      continue;
    }

    intentos++;
    let respuesta;
    try {
      respuesta = UrlFetchApp.fetch(destino, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-api-key': clave },
        payload: JSON.stringify({
          nombreArchivo: nombre,
          contenidoBase64: Utilities.base64Encode(archivo.getBlob().getBytes())
        }),
        muteHttpExceptions: true
      });
    } catch (e) {
      console.log('Sin conexión con el ERP (' + nombre + '): ' + e + '. Se reintenta en la próxima hora.');
      continue;
    }

    const codigo = respuesta.getResponseCode();
    if (codigo === 201) {
      // El ERP la dejó en la bandeja, o ya estaba en ella o ya estaba registrada.
      archivo.setDescription('ERP: enviada ' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm'));
    } else if (codigo === 422) {
      // No es una factura de compra que el ERP pueda leer (nota crédito, otro documento…).
      archivo.setDescription('ERP: no se pudo leer como factura de compra');
    } else if (codigo === 401 || codigo === 503) {
      console.log('El ERP rechazó la clave o no está configurado (' + codigo + '). Revisa ERP_CLAVE y BANDEJA_API_KEY.');
      return; // no tiene sentido seguir intentando con el resto
    } else {
      console.log('El ERP respondió ' + codigo + ' para ' + nombre + '. Se reintenta en la próxima hora.');
    }
  }
}
