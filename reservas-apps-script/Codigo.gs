/**
 * La Pasarela: reservas y pedidos.
 *
 * RESERVAS (las envía directamente el formulario del sitio):
 *   guarda cada solicitud en la hoja "Reservas", avisa al restaurante y envía acuse al cliente.
 *
 * PEDIDOS delivery / retiro (los envía el servidor del sitio, protegidos con SECRETO_PEDIDOS):
 *   guarda cada pedido en la hoja "Pedidos", avisa al restaurante y al cliente,
 *   actualiza el estado cuando Webpay confirma el pago y entrega el historial para el recomendador.
 *
 * Para cambiar el estado de un pedido, edita la columna "Estado" en la hoja Pedidos.
 * Instalación y actualización: ver GUIA_PEDIDOS.md.
 */

const CONFIG = {
  HOJA: 'Reservas',
  HOJA_PEDIDOS: 'Pedidos',
  CORREO_RESTAURANTE: 'contacto@lapasarela.cl',   // <- quién recibe los avisos (puede ser una lista separada por comas)
  NOMBRE: 'La Pasarela',
  DIRECCION: 'Av. Príncipe de Gales 6519-A, La Reina, Santiago',
  WHATSAPP: '+56 9 5795 0590',
  MAX_PERSONAS: 20,
  // Clave compartida con el servidor del sitio (Cloudflare → PEDIDOS_SECRET). Pégala aquí; no la publiques.
  SECRETO_PEDIDOS: 'PEGAR-AQUI-LA-CLAVE'
};

const ENCABEZADOS = ['Recibida', 'Fecha', 'Hora', 'Personas', 'Nombre', 'Correo', 'Teléfono', 'Comentarios', 'Idioma', 'Estado'];

const COLS_PEDIDOS = ['Recibido', 'Pedido', 'Estado', 'Tipo', 'Fecha entrega', 'Hora entrega', 'Pago', 'Cliente', 'Teléfono',
  'Correo', 'Dirección', 'Comuna', 'Detalle dirección', 'Productos', 'Subtotal', 'Envío', 'Total', 'Km', 'Hora punta',
  'Comentarios', 'Idioma', 'Autorización Webpay', 'Items (no editar)'];
const ESTADOS = ['pendiente_pago', 'pendiente_transferencia', 'pagado', 'transferencia_confirmada', 'en_preparacion',
  'listo_para_retiro', 'en_camino', 'entregado', 'cancelado', 'pago_rechazado', 'pago_anulado'];
const ESTADOS_FUERA_DE_HISTORIAL = ['pendiente_pago', 'cancelado', 'pago_rechazado', 'pago_anulado'];

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    if (d.tipo === 'pedido_crear' || d.tipo === 'pedido_estado' || d.tipo === 'pedidos_historial') return pedidos(d);
    if (d.empresa) return responder({ ok: true }); // trampa anti-spam

    const errores = validar(d);
    if (errores.length) return responder({ ok: false, error: errores.join(', ') });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      hoja().appendRow([new Date(), d.fecha, d.hora, Number(d.personas), limpiar(d.nombre, 80),
        limpiar(d.email, 120), limpiar(d.telefono, 30), limpiar(d.comentarios, 500), d.idioma || 'es', 'Pendiente']);
    } finally {
      lock.releaseLock();
    }

    avisarRestaurante(d);
    acusarRecibo(d);
    return responder({ ok: true });
  } catch (err) {
    console.error(err);
    return responder({ ok: false, error: 'server' });
  }
}

// Permite comprobar que el script está publicado abriendo su URL en el navegador.
function doGet() {
  return responder({ ok: true, servicio: 'reservas y pedidos La Pasarela' });
}

/* ============================== RESERVAS ============================== */

function validar(d) {
  const e = [];
  if (!d.nombre || String(d.nombre).trim().length < 2) e.push('nombre');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || ''))) e.push('email');
  if (!d.telefono || String(d.telefono).replace(/\D/g, '').length < 8) e.push('telefono');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || ''))) e.push('fecha');
  if (!/^\d{1,2}:\d{2}$/.test(String(d.hora || ''))) e.push('hora');
  const p = Number(d.personas);
  if (!(p >= 1 && p <= CONFIG.MAX_PERSONAS)) e.push('personas');
  return e;
}

function hoja() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(CONFIG.HOJA);
  if (!h) {
    h = ss.insertSheet(CONFIG.HOJA);
    h.appendRow(ENCABEZADOS);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, ENCABEZADOS.length).setFontWeight('bold');
  }
  return h;
}

function limpiar(s, max) {
  return String(s == null ? '' : s).slice(0, max).replace(/^([=+\-@])/, "'$1"); // texto literal: evita fórmulas y conserva el '+' de los teléfonos
}

function fechaLegible(iso) {
  const p = String(iso).split('-');
  return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : iso;
}

function avisarRestaurante(d) {
  const cuerpo = [
    'Nueva solicitud de reserva desde lapasarela.cl',
    '',
    `Fecha: ${fechaLegible(d.fecha)}  Hora: ${d.hora}  Personas: ${d.personas}`,
    `Nombre: ${d.nombre}`,
    `Correo: ${d.email}`,
    `Teléfono: ${d.telefono}`,
    `Idioma: ${d.idioma || 'es'}`,
    d.comentarios ? `Comentarios: ${d.comentarios}` : '',
    '',
    'Queda como "Pendiente" en la planilla. Confirma al cliente y cambia el estado.'
  ].join('\n');
  MailApp.sendEmail({
    to: CONFIG.CORREO_RESTAURANTE,
    replyTo: d.email,
    subject: `Reserva: ${fechaLegible(d.fecha)} ${d.hora}, ${d.personas} pers., ${d.nombre}`,
    body: cuerpo
  });
}

function acusarRecibo(d) {
  const f = fechaLegible(d.fecha);
  const textos = {
    es: {
      asunto: `Recibimos tu solicitud de reserva en ${CONFIG.NOMBRE}`,
      cuerpo: `Hola ${d.nombre}:\n\nRecibimos tu solicitud para el ${f} a las ${d.hora}, ${d.personas} personas. ` +
        `Te confirmaremos la mesa a la brevedad.\n\nSi necesitas cambiar algo, responde este correo o escríbenos al ${CONFIG.WHATSAPP}.\n\n` +
        `${CONFIG.NOMBRE}\n${CONFIG.DIRECCION}`
    },
    en: {
      asunto: `We've received your booking request at ${CONFIG.NOMBRE}`,
      cuerpo: `Hi ${d.nombre},\n\nWe've received your request for ${f} at ${d.hora}, ${d.personas} guests. ` +
        `We'll confirm your table shortly.\n\nIf you need to change anything, reply to this email or message us at ${CONFIG.WHATSAPP}.\n\n` +
        `${CONFIG.NOMBRE}\n${CONFIG.DIRECCION}`
    },
    pt: {
      asunto: `Recebemos sua solicitação de reserva no ${CONFIG.NOMBRE}`,
      cuerpo: `Olá, ${d.nombre}.\n\nRecebemos sua solicitação para ${f} às ${d.hora}, ${d.personas} pessoas. ` +
        `Confirmaremos a mesa em breve.\n\nSe precisar alterar algo, responda este e-mail ou fale conosco pelo ${CONFIG.WHATSAPP}.\n\n` +
        `${CONFIG.NOMBRE}\n${CONFIG.DIRECCION}`
    }
  };
  const t = textos[d.idioma] || textos.es;
  MailApp.sendEmail({ to: d.email, replyTo: CONFIG.CORREO_RESTAURANTE, name: CONFIG.NOMBRE, subject: t.asunto, body: t.cuerpo });
}

/* ============================== PEDIDOS ============================== */

function pedidos(d) {
  if (!CONFIG.SECRETO_PEDIDOS || CONFIG.SECRETO_PEDIDOS === 'PEGAR-AQUI-LA-CLAVE' || d.secreto !== CONFIG.SECRETO_PEDIDOS) {
    return responder({ ok: false, error: 'no_autorizado' });
  }
  if (d.tipo === 'pedidos_historial') return responder({ ok: true, pedidos: historialPedidos() });

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let aviso = null;
  try {
    if (d.tipo === 'pedido_crear') {
      const p = d.pedido || {};
      if (!/^LP[0-9A-Z]{6,24}$/.test(String(p.id || ''))) return responder({ ok: false, error: 'pedido_invalido' });
      hojaPedidos().appendRow(filaPedido(p));
      if (p.estado === 'pendiente_transferencia') aviso = p;
    } else {
      if (ESTADOS.indexOf(d.estado) < 0) return responder({ ok: false, error: 'estado_invalido' });
      const h = hojaPedidos();
      const fila = buscarFila(h, d.id);
      if (!fila) return responder({ ok: false, error: 'no_encontrado' });
      const col = (n) => COLS_PEDIDOS.indexOf(n) + 1;
      const actual = h.getRange(fila, col('Estado')).getValue();
      if (actual === 'pagado' && d.estado !== 'pagado') return responder({ ok: true, sin_cambios: true });
      if (actual !== d.estado) {
        h.getRange(fila, col('Estado')).setValue(d.estado);
        const dat = d.datos || {};
        if (dat.autorizacion) {
          h.getRange(fila, col('Autorización Webpay')).setValue(`${dat.autorizacion} · ${dat.tipo_pago || ''} ****${dat.tarjeta || ''}`);
        }
        if (d.estado === 'pagado') aviso = leerPedido(h, fila);
      }
    }
  } finally {
    lock.releaseLock();
  }
  if (aviso) {
    try { avisarPedidoRestaurante(aviso); } catch (err) { console.error('aviso restaurante', err); }
    try { confirmarPedidoCliente(aviso); } catch (err) { console.error('aviso cliente', err); }
  }
  return responder({ ok: true });
}

function hojaPedidos() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(CONFIG.HOJA_PEDIDOS);
  if (!h) {
    h = ss.insertSheet(CONFIG.HOJA_PEDIDOS);
    h.appendRow(COLS_PEDIDOS);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, COLS_PEDIDOS.length).setFontWeight('bold').setBackground('#003C71').setFontColor('#FFFFFF');
    const regla = SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS, true).setAllowInvalid(false).build();
    h.getRange(2, COLS_PEDIDOS.indexOf('Estado') + 1, 2000, 1).setDataValidation(regla);
    h.hideColumns(COLS_PEDIDOS.indexOf('Items (no editar)') + 1);
  }
  return h;
}

function filaPedido(p) {
  const c = p.cliente || {};
  const items = (p.items || []).map(function (i) { return `${i.qty} x ${i.nombre}`; }).join('\n');
  return [new Date(), p.id, p.estado, p.tipo === 'retiro' ? 'Retiro en local' : 'Delivery',
    p.fecha, p.hora + (p.modo === 'asap' ? ' (lo antes posible)' : ''), p.pago === 'tarjeta' ? (p.prueba ? 'Tarjeta (PRUEBA)' : 'Tarjeta') : 'Transferencia',
    limpiar(c.nombre, 80), limpiar(c.telefono, 30), limpiar(c.email, 120), limpiar(p.direccion, 140), limpiar(p.comuna, 60),
    limpiar(p.detalle, 200), limpiar(items, 2000), p.subtotal, p.envio, p.total, p.km, p.punta ? 'Sí' : 'No',
    limpiar(p.notas, 300), p.lang || 'es', '',
    JSON.stringify({ items: p.items, cliente: c, tipo: p.tipo, fecha: p.fecha, hora: p.hora, modo: p.modo, pago: p.pago,
      direccion: p.direccion, comuna: p.comuna, detalle: p.detalle, notas: p.notas, subtotal: p.subtotal, envio: p.envio,
      total: p.total, km: p.km, punta: p.punta, lang: p.lang, prueba: p.prueba, banco: p.banco })];
}

function buscarFila(h, id) {
  const r = h.getRange(2, COLS_PEDIDOS.indexOf('Pedido') + 1, Math.max(h.getLastRow() - 1, 1), 1)
    .createTextFinder(String(id)).matchEntireCell(true).findNext();
  return r ? r.getRow() : null;
}

function leerPedido(h, fila) {
  const v = h.getRange(fila, 1, 1, COLS_PEDIDOS.length).getValues()[0];
  const p = JSON.parse(v[COLS_PEDIDOS.indexOf('Items (no editar)')] || '{}');
  p.id = v[COLS_PEDIDOS.indexOf('Pedido')];
  p.estado = v[COLS_PEDIDOS.indexOf('Estado')];
  p.autorizacion = v[COLS_PEDIDOS.indexOf('Autorización Webpay')];
  return p;
}

// Pedidos recientes (lista de productos de cada uno) para el recomendador del sitio
function historialPedidos() {
  const h = hojaPedidos();
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  const desde = Math.max(2, h.getLastRow() - 499);
  const v = h.getRange(desde, 1, h.getLastRow() - desde + 1, COLS_PEDIDOS.length).getValues();
  const iEstado = COLS_PEDIDOS.indexOf('Estado'), iItems = COLS_PEDIDOS.indexOf('Items (no editar)');
  const out = [];
  v.forEach(function (fila) {
    if (ESTADOS_FUERA_DE_HISTORIAL.indexOf(fila[iEstado]) > -1) return;
    try {
      const ids = (JSON.parse(fila[iItems] || '{}').items || []).map(function (i) { return i.id; });
      if (ids.length) out.push(ids);
    } catch (err) { /* fila editada a mano */ }
  });
  return out;
}

function datosBanco(b) {
  if (!b || !b.numero) return '';
  return '\n\n' + [b.titular, b.rut ? 'RUT ' + b.rut : '', b.banco, b.tipo_cuenta, 'N° ' + b.numero,
    b.email_comprobante ? 'Comprobante a: ' + b.email_comprobante : ''].filter(String).join('\n');
}

function peso(n) { return '$' + Math.round(Number(n) || 0).toLocaleString('es-CL'); }

function avisarPedidoRestaurante(p) {
  const c = p.cliente || {};
  const lista = (p.items || []).map(function (i) { return `  ${i.qty} x ${i.nombre}  ${peso(i.qty * i.precio)}`; }).join('\n');
  const entrega = p.tipo === 'retiro'
    ? `RETIRO EN LOCAL: ${fechaLegible(p.fecha)} a las ${p.hora}${p.modo === 'asap' ? ' (lo antes posible)' : ''}`
    : `DELIVERY: ${fechaLegible(p.fecha)} a las ${p.hora}${p.modo === 'asap' ? ' (lo antes posible)' : ''}\n` +
      `Dirección: ${p.direccion}, ${p.comuna}${p.detalle ? ' · ' + p.detalle : ''}  (${p.km} km${p.punta ? ', hora punta' : ''})`;
  const pago = p.pago === 'tarjeta'
    ? `Pagado con tarjeta (Webpay)${p.prueba ? ' — PAGO DE PRUEBA, NO ES DINERO REAL' : ''}. ${p.autorizacion || ''}`
    : 'TRANSFERENCIA PENDIENTE: verifica el depósito antes de preparar y cambia el estado a "transferencia_confirmada".';
  MailApp.sendEmail({
    to: CONFIG.CORREO_RESTAURANTE,
    replyTo: c.email,
    subject: `${p.prueba ? '[PRUEBA] ' : ''}Pedido ${p.id}: ${p.tipo === 'retiro' ? 'Retiro' : 'Delivery'} ${fechaLegible(p.fecha)} ${p.hora} · ${peso(p.total)}`,
    body: [`Nuevo pedido ${p.id}`, '', entrega, '', lista, '',
      `Subtotal ${peso(p.subtotal)}   Envío ${peso(p.envio)}   TOTAL ${peso(p.total)}`, pago, '',
      `Cliente: ${c.nombre}  ${c.telefono}  ${c.email}`, p.notas ? `Comentarios: ${p.notas}` : '', '',
      'Gestiona el estado en la hoja "Pedidos" de la planilla.'].join('\n')
  });
}

function confirmarPedidoCliente(p) {
  const c = p.cliente || {};
  if (!c.email) return;
  const lista = (p.items || []).map(function (i) { return `${i.qty} x ${i.nombre}  ${peso(i.qty * i.precio)}`; }).join('\n');
  const f = fechaLegible(p.fecha);
  const t = {
    es: {
      a: `Recibimos tu pedido ${p.id}`, h: 'Hola', g: 'Gracias por tu pedido en La Pasarela.',
      ent: p.tipo === 'retiro' ? `Retiro en el local (${CONFIG.DIRECCION}) el ${f} a las ${p.hora}.` : `Delivery a ${p.direccion}, ${p.comuna} el ${f} cerca de las ${p.hora}.`,
      sub: 'Subtotal', env: 'Envío', tot: 'Total',
      tr: 'Para confirmar tu pedido, transfiere el total a esta cuenta y envía el comprobante respondiendo este correo, con el número de pedido. Lo preparamos apenas se confirme el pago.',
      ok: 'Tu pago fue aprobado. ¡Ya lo estamos preparando!', dudas: 'Si necesitas algo, responde este correo o escríbenos al'
    },
    en: {
      a: `We've received order ${p.id}`, h: 'Hi', g: 'Thank you for ordering from La Pasarela.',
      ent: p.tipo === 'retiro' ? `Pick-up at the restaurant (${CONFIG.DIRECCION}) on ${f} at ${p.hora}.` : `Delivery to ${p.direccion}, ${p.comuna} on ${f} at around ${p.hora}.`,
      sub: 'Subtotal', env: 'Delivery', tot: 'Total',
      tr: 'To confirm your order, transfer the total to this account and reply to this email with the receipt and your order number. We start preparing it once the payment is confirmed.',
      ok: "Your payment was approved. We're already preparing it!", dudas: 'If you need anything, reply to this email or message us at'
    },
    pt: {
      a: `Recebemos seu pedido ${p.id}`, h: 'Olá', g: 'Obrigado pelo seu pedido no La Pasarela.',
      ent: p.tipo === 'retiro' ? `Retirada no restaurante (${CONFIG.DIRECCION}) em ${f} às ${p.hora}.` : `Entrega em ${p.direccion}, ${p.comuna} em ${f} por volta das ${p.hora}.`,
      sub: 'Subtotal', env: 'Entrega', tot: 'Total',
      tr: 'Para confirmar seu pedido, transfira o total para esta conta e responda este e-mail com o comprovante e o número do pedido. Começamos a preparar assim que o pagamento for confirmado.',
      ok: 'Seu pagamento foi aprovado. Já estamos preparando!', dudas: 'Se precisar de algo, responda este e-mail ou fale conosco pelo'
    }
  }[['es', 'en', 'pt'].indexOf(p.lang) > -1 ? p.lang : 'es'];
  MailApp.sendEmail({
    to: c.email, replyTo: CONFIG.CORREO_RESTAURANTE, name: CONFIG.NOMBRE, subject: t.a,
    body: `${t.h} ${c.nombre}:\n\n${t.g}\n${t.ent}\n\n${lista}\n\n${t.sub} ${peso(p.subtotal)}\n${t.env} ${peso(p.envio)}\n${t.tot} ${peso(p.total)}\n\n` +
      `${p.pago === 'transferencia' ? t.tr + datosBanco(p.banco) : t.ok}\n\n${t.dudas} ${CONFIG.WHATSAPP}.\n\n${CONFIG.NOMBRE}\n${CONFIG.DIRECCION}`
  });
}

// Ejecuta esta función una vez desde el editor para crear la hoja "Pedidos" y autorizar los permisos.
function prepararPedidos() {
  hojaPedidos();
  Logger.log('Hoja "Pedidos" lista. Clave configurada: ' + (CONFIG.SECRETO_PEDIDOS && CONFIG.SECRETO_PEDIDOS !== 'PEGAR-AQUI-LA-CLAVE' ? 'sí' : 'NO'));
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
