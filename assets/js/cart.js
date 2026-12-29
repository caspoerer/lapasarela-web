/* La Pasarela: pedidos para delivery o retiro en local.
   Carro, horario (lo antes posible o agendado), envío por distancia y hora punta,
   ventana de productos recomendados antes de pagar, y pago con tarjeta (Webpay) o transferencia.
   app.js lo conecta con window.LPCart.update({ site, menu, lang }). */
(function () {
  "use strict";

  var TX = {
    es: {
      add: "Agregar", added: "Agregado", less: "Quitar uno", more: "Agregar uno", bar: "Ver pedido", order: "Pedir delivery o retiro",
      title: "Tu pedido", stepEntrega: "Entrega", stepPago: "Pago", close: "Cerrar", back: "Volver",
      empty: "Tu pedido está vacío. Agrega platos desde el menú.", subtotal: "Subtotal", shipping: "Envío", total: "Total", free: "Gratis",
      cont: "Continuar", delivery: "Delivery", retiro: "Retiro en local",
      when: "¿Cuándo?", asap: "Lo antes posible", asapAt: "Lo antes posible (aprox. {h})", closedNow: "Ahora no estamos recibiendo pedidos inmediatos. Agenda el tuyo:",
      schedule: "Agendar", day: "Día", time: "Hora", today: "Hoy", tomorrow: "Mañana", noSlots: "No hay horarios disponibles en los próximos días.",
      address: "Dirección (calle y número)", comuna: "Comuna", details: "Depto, casa o indicaciones (opcional)",
      pickupAt: "Retira en {a}", contact: "Tus datos", name: "Nombre", phone: "Teléfono", email: "Correo",
      notes: "Comentarios para la cocina (opcional)", quoting: "Calculando…", km: "km", peak: "hora punta",
      deliveryAt: "Entrega {d} a las {h}", pickupWhen: "Retiro {d} a las {h}", deliverTo: "Entregamos en: {a}",
      toPay: "Continuar al pago", check: "Revisa los campos marcados.",
      recTitle: "¿Le sumamos algo?", recSub: "Elegidos para acompañar tu pedido.", recNo: "No, gracias", recCont: "Continuar al pago",
      why: { frecuente: "Lo piden con platos como los tuyos", dulce: "Para cerrar con algo dulce", compartir: "Para compartir", fresco: "Algo fresco para acompañar", casa: "Recomendado de la casa" },
      payTitle: "¿Cómo quieres pagar?", card: "Tarjeta de débito, crédito o prepago", cardSub: "Pago seguro con Getnet (Santander)",
      transfer: "Transferencia bancaria", transferSub: "Preparamos tu pedido al recibir el comprobante",
      testMode: "Modo prueba: no se cobrará dinero real. Usa una tarjeta de prueba.",
      payCard: "Pagar {t}", payTransfer: "Confirmar pedido por {t}", sending: "Procesando…",
      okPaid: "¡Pago aprobado!", okPaidTx: "Recibimos tu pedido {id}. Te enviamos el detalle por correo.",
      transferTitle: "Pedido recibido", transferTx: "Tu pedido {id} está reservado. Transfiere {t} a esta cuenta y envía el comprobante a {m} con el número de pedido.",
      bankHolder: "Titular", bankRut: "RUT", bankName: "Banco", bankType: "Tipo de cuenta", bankNum: "Número",
      failTitle: "El pago no se completó", failTx: "No se hizo ningún cargo. Tu pedido sigue en el carro para que lo intentes de nuevo.",
      retry: "Volver al pedido", done: "Listo",
      pendTitle: "Pago en verificación", pendTx: "Tu pedido {id} quedó registrado y el pago se está verificando. Te confirmaremos por correo apenas se apruebe.",
      err: {
        cerrado_ahora: "En este momento no recibimos pedidos inmediatos. Agenda tu pedido para más tarde.",
        horario_invalido: "Ese horario no está disponible. Elige otro.",
        horario_muy_pronto: "Ese horario ya no alcanza. Elige uno un poco más tarde.",
        pedidos_inactivos: "Los pedidos en línea no están disponibles por ahora.",
        tipo_no_disponible: "Esa forma de entrega no está disponible.",
        carro_vacio: "Tu pedido está vacío.", minimo: "El pedido mínimo para delivery es {m}.",
        direccion_no_encontrada: "No encontramos esa dirección. Revisa la calle y el número.",
        fuera_de_zona: "Esa dirección está fuera de nuestra zona de reparto. Puedes retirar en el local.",
        datos_invalidos: "Revisa tu nombre, teléfono y correo.",
        pago_no_disponible: "Ese medio de pago no está disponible en este momento. Prueba con otro.",
        pedidos_no_configurado: "Los pedidos en línea aún no están activos. Escríbenos por WhatsApp.",
        server: "Algo falló. Inténtalo de nuevo en un momento."
      }
    },
    en: {
      add: "Add", added: "Added", less: "Remove one", more: "Add one", bar: "View order", order: "Order delivery or pick-up",
      title: "Your order", stepEntrega: "Delivery", stepPago: "Payment", close: "Close", back: "Back",
      empty: "Your order is empty. Add dishes from the menu.", subtotal: "Subtotal", shipping: "Delivery fee", total: "Total", free: "Free",
      cont: "Continue", delivery: "Delivery", retiro: "Pick-up",
      when: "When?", asap: "As soon as possible", asapAt: "As soon as possible (approx. {h})", closedNow: "We're not taking immediate orders right now. Schedule yours:",
      schedule: "Schedule", day: "Day", time: "Time", today: "Today", tomorrow: "Tomorrow", noSlots: "There are no times available in the next few days.",
      address: "Address (street and number)", comuna: "District (comuna)", details: "Apartment, house or directions (optional)",
      pickupAt: "Pick up at {a}", contact: "Your details", name: "Name", phone: "Phone", email: "Email",
      notes: "Notes for the kitchen (optional)", quoting: "Calculating…", km: "km", peak: "peak hours",
      deliveryAt: "Delivery {d} at {h}", pickupWhen: "Pick-up {d} at {h}", deliverTo: "Delivering to: {a}",
      toPay: "Continue to payment", check: "Please check the highlighted fields.",
      recTitle: "Anything else?", recSub: "Picked to go with your order.", recNo: "No, thanks", recCont: "Continue to payment",
      why: { frecuente: "Often ordered with dishes like yours", dulce: "Finish with something sweet", compartir: "Great for sharing", fresco: "Something fresh on the side", casa: "House recommendation" },
      payTitle: "How would you like to pay?", card: "Debit, credit or prepaid card", cardSub: "Secure payment with Getnet (Santander)",
      transfer: "Bank transfer", transferSub: "We start your order once we receive the receipt",
      testMode: "Test mode: no real money will be charged. Use a test card.",
      payCard: "Pay {t}", payTransfer: "Place order for {t}", sending: "Processing…",
      okPaid: "Payment approved!", okPaidTx: "We've received order {id}. We've emailed you the details.",
      transferTitle: "Order received", transferTx: "Order {id} is on hold. Transfer {t} to this account and email the receipt to {m} with your order number.",
      bankHolder: "Account holder", bankRut: "RUT (tax ID)", bankName: "Bank", bankType: "Account type", bankNum: "Account number",
      failTitle: "The payment wasn't completed", failTx: "You haven't been charged. Your order is still in the cart so you can try again.",
      retry: "Back to order", done: "Done",
      pendTitle: "Payment being verified", pendTx: "Order {id} has been registered and the payment is being verified. We'll confirm by email as soon as it's approved.",
      err: {
        cerrado_ahora: "We're not taking immediate orders right now. Please schedule your order for later.",
        horario_invalido: "That time isn't available. Please choose another.",
        horario_muy_pronto: "That time is too soon. Please choose a slightly later one.",
        pedidos_inactivos: "Online ordering isn't available right now.",
        tipo_no_disponible: "That option isn't available.",
        carro_vacio: "Your order is empty.", minimo: "The minimum delivery order is {m}.",
        direccion_no_encontrada: "We couldn't find that address. Please check the street and number.",
        fuera_de_zona: "That address is outside our delivery area. You can pick up at the restaurant.",
        datos_invalidos: "Please check your name, phone and email.",
        pago_no_disponible: "That payment method isn't available right now. Please try another.",
        pedidos_no_configurado: "Online ordering isn't active yet. Please message us on WhatsApp.",
        server: "Something went wrong. Please try again shortly."
      }
    },
    pt: {
      add: "Adicionar", added: "Adicionado", less: "Remover um", more: "Adicionar um", bar: "Ver pedido", order: "Pedir delivery ou retirada",
      title: "Seu pedido", stepEntrega: "Entrega", stepPago: "Pagamento", close: "Fechar", back: "Voltar",
      empty: "Seu pedido está vazio. Adicione pratos do cardápio.", subtotal: "Subtotal", shipping: "Entrega", total: "Total", free: "Grátis",
      cont: "Continuar", delivery: "Delivery", retiro: "Retirada no local",
      when: "Quando?", asap: "O quanto antes", asapAt: "O quanto antes (aprox. {h})", closedNow: "No momento não recebemos pedidos imediatos. Agende o seu:",
      schedule: "Agendar", day: "Dia", time: "Horário", today: "Hoje", tomorrow: "Amanhã", noSlots: "Não há horários disponíveis nos próximos dias.",
      address: "Endereço (rua e número)", comuna: "Bairro (comuna)", details: "Apto, casa ou referências (opcional)",
      pickupAt: "Retire em {a}", contact: "Seus dados", name: "Nome", phone: "Telefone", email: "E-mail",
      notes: "Observações para a cozinha (opcional)", quoting: "Calculando…", km: "km", peak: "horário de pico",
      deliveryAt: "Entrega {d} às {h}", pickupWhen: "Retirada {d} às {h}", deliverTo: "Entregamos em: {a}",
      toPay: "Continuar para o pagamento", check: "Verifique os campos destacados.",
      recTitle: "Vamos adicionar algo?", recSub: "Escolhidos para acompanhar seu pedido.", recNo: "Não, obrigado", recCont: "Continuar para o pagamento",
      why: { frecuente: "Pedido junto com pratos como os seus", dulce: "Para fechar com um doce", compartir: "Para compartilhar", fresco: "Algo fresco para acompanhar", casa: "Recomendação da casa" },
      payTitle: "Como você quer pagar?", card: "Cartão de débito, crédito ou pré-pago", cardSub: "Pagamento seguro com Getnet (Santander)",
      transfer: "Transferência bancária", transferSub: "Preparamos seu pedido ao receber o comprovante",
      testMode: "Modo de teste: nenhum dinheiro real será cobrado. Use um cartão de teste.",
      payCard: "Pagar {t}", payTransfer: "Confirmar pedido de {t}", sending: "Processando…",
      okPaid: "Pagamento aprovado!", okPaidTx: "Recebemos o pedido {id}. Enviamos os detalhes por e-mail.",
      transferTitle: "Pedido recebido", transferTx: "Seu pedido {id} está reservado. Transfira {t} para esta conta e envie o comprovante para {m} com o número do pedido.",
      bankHolder: "Titular", bankRut: "RUT", bankName: "Banco", bankType: "Tipo de conta", bankNum: "Número",
      failTitle: "O pagamento não foi concluído", failTx: "Nenhuma cobrança foi feita. Seu pedido continua no carrinho para tentar novamente.",
      retry: "Voltar ao pedido", done: "Pronto",
      pendTitle: "Pagamento em verificação", pendTx: "Seu pedido {id} foi registrado e o pagamento está sendo verificado. Confirmaremos por e-mail assim que for aprovado.",
      err: {
        cerrado_ahora: "No momento não recebemos pedidos imediatos. Agende seu pedido para mais tarde.",
        horario_invalido: "Esse horário não está disponível. Escolha outro.",
        horario_muy_pronto: "Esse horário é muito próximo. Escolha um pouco mais tarde.",
        pedidos_inactivos: "Os pedidos online não estão disponíveis no momento.",
        tipo_no_disponible: "Essa opção não está disponível.",
        carro_vacio: "Seu pedido está vazio.", minimo: "O pedido mínimo para delivery é {m}.",
        direccion_no_encontrada: "Não encontramos esse endereço. Verifique a rua e o número.",
        fuera_de_zona: "Esse endereço está fora da nossa área de entrega. Você pode retirar no restaurante.",
        datos_invalidos: "Verifique nome, telefone e e-mail.",
        pago_no_disponible: "Esse meio de pagamento não está disponível agora. Tente outro.",
        pedidos_no_configurado: "Os pedidos online ainda não estão ativos. Fale conosco pelo WhatsApp.",
        server: "Algo deu errado. Tente novamente em instantes."
      }
    }
  };
  var DIAS = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];

  var S = {
    site: null, menu: null, lang: "es", items: {}, view: "carro", tipo: "delivery",
    cuando: { modo: "asap", fecha: "", hora: "" }, form: {}, quote: null, quoteErr: null, quoting: false,
    pago: "tarjeta", recs: null, result: null, busy: false
  };
  var catalog = {}, order = [];
  var dlg, body, bar, recDlg, quoteSeq = 0;

  /* ---------- utilidades ---------- */
  function t(k) { var L = TX[S.lang] || TX.es; return L[k] != null ? L[k] : TX.es[k]; }
  function money(n) { return "$" + Math.round(n || 0).toLocaleString("es-CL"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function slug(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function price(p) { return parseInt(String(p == null ? "" : p).replace(/[^\d]/g, ""), 10) || 0; }
  function cfg() { return (S.site && S.site.pedidos) || {}; }
  function enabled() { return !!(S.site && S.site.pedidos && S.site.pedidos.activo !== false); }
  function tiposDisponibles() { var c = cfg(), r = []; if (c.delivery !== false) r.push("delivery"); if (c.retiro !== false) r.push("retiro"); return r; }

  function save() { try { localStorage.setItem("lp_cart", JSON.stringify({ items: S.items, tipo: S.tipo, form: S.form })); } catch (e) {} }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem("lp_cart") || "{}") || {};
      S.items = d.items || {}; if (d.tipo) S.tipo = d.tipo; S.form = d.form || {};
    } catch (e) { S.items = {}; }
  }

  function buildCatalog() {
    catalog = {}; order = [];
    (S.menu.categorias || []).forEach(function (c) {
      (c.platos || []).forEach(function (p) {
        var pr = price(p.precio);
        if (p.visible === false || p.delivery === false || !pr) return;
        var id = slug(p.nombre);
        catalog[id] = { id: id, nombre: p.nombre, precio: pr, cat: c.id, p: p };
        order.push(id);
      });
    });
    Object.keys(S.items).forEach(function (id) { if (!catalog[id]) delete S.items[id]; });
  }
  function desc(id) { var p = catalog[id].p; return p["desc_" + S.lang] || p.desc_es || ""; }
  function lines() {
    return order.filter(function (id) { return S.items[id] > 0; })
      .map(function (id) { var p = catalog[id]; return { id: id, nombre: p.nombre, precio: p.precio, qty: S.items[id] }; });
  }
  function count() { return lines().reduce(function (s, l) { return s + l.qty; }, 0); }
  function subtotal() { return lines().reduce(function (s, l) { return s + l.qty * l.precio; }, 0); }
  function envio() { return S.tipo === "retiro" ? 0 : (S.quote && S.quote.ok ? S.quote.envio : null); }

  function setQty(id, q) {
    q = Math.max(0, Math.min(30, q));
    if (q) S.items[id] = q; else delete S.items[id];
    save(); refresh();
  }

  /* ---------- horarios (hora de Santiago, igual que el servidor) ---------- */
  function minutos(h) { var m = String(h || "").match(/^(\d{1,2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : NaN; }
  function hhmm(m) { return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2); }
  function rangos(txt) {
    return String(txt || "").split(",").map(function (r) { return r.trim(); }).filter(Boolean).map(function (r) {
      var ab = r.split("-"); return [minutos(ab[0] && ab[0].trim()), minutos(ab[1] && ab[1].trim())];
    }).filter(function (r) { return !isNaN(r[0]) && !isNaN(r[1]) && r[1] > r[0]; });
  }
  function ahora() {
    var parts = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return { iso: parts.year + "-" + parts.month + "-" + parts.day, min: +parts.hour * 60 + +parts.minute };
  }
  function diaNum(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; }
  function isoDe(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function dia(iso) { return DIAS[new Date(diaNum(iso) * 864e5).getUTCDay()]; }
  function lead() { var c = cfg(); return S.tipo === "retiro" ? (+c.anticipacion_retiro_min || 25) : (+c.anticipacion_delivery_min || 50); }
  function rangosDia(iso) { var h = cfg().horario || {}; return rangos(h[dia(iso)]); }

  function asapHora() {
    var a = ahora(), rs = rangosDia(a.iso), L = lead(), listo = Math.ceil((a.min + L) / 5) * 5;
    for (var i = 0; i < rs.length; i++) {
      if (a.min >= rs[i][0] - L && listo <= rs[i][1]) return hhmm(Math.max(listo, rs[i][0]));
    }
    return null;
  }
  function slots(iso) {
    var a = ahora(), rs = rangosDia(iso), out = [], step = 15;
    var desde = iso === a.iso ? a.min + lead() : -1;
    rs.forEach(function (r) {
      for (var m = Math.ceil(r[0] / step) * step; m <= r[1]; m += step) if (m >= desde) out.push(hhmm(m));
    });
    return out;
  }
  function dias() {
    var a = ahora(), n0 = diaNum(a.iso), out = [], max = +cfg().dias_agenda || 7;
    for (var i = 0; i <= max; i++) { var iso = isoDe(n0 + i); if (slots(iso).length) out.push(iso); }
    return out;
  }
  function diaLabel(iso) {
    var a = ahora(), d = diaNum(iso) - diaNum(a.iso);
    var txt = new Date(diaNum(iso) * 864e5).toLocaleDateString(S.lang === "pt" ? "pt-BR" : S.lang === "en" ? "en-GB" : "es-CL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    return d === 0 ? t("today") + " · " + txt : d === 1 ? t("tomorrow") + " · " + txt : txt;
  }
  function ajustarCuando() {
    var asap = asapHora();
    if (S.cuando.modo === "asap" && !asap) S.cuando.modo = "programado";
    if (S.cuando.modo === "programado") {
      var ds = dias();
      if (ds.indexOf(S.cuando.fecha) < 0) S.cuando.fecha = ds[0] || "";
      var ss = S.cuando.fecha ? slots(S.cuando.fecha) : [];
      if (ss.indexOf(S.cuando.hora) < 0) S.cuando.hora = ss[0] || "";
    }
  }

  /* ---------- botones en el menú, barra y contador ---------- */
  function decorateMenu() {
    document.querySelectorAll(".dish-act").forEach(function (el) {
      var id = el.getAttribute("data-id");
      if (!enabled() || !catalog[id]) { el.innerHTML = ""; return; }
      el.innerHTML = stepper(id, true);
    });
  }
  function stepper(id, withName) {
    var q = S.items[id] || 0, n = esc(catalog[id].nombre);
    return q
      ? '<div class="stepper"><button type="button" data-dec="' + id + '" aria-label="' + t("less") + ": " + n + '">−</button><span aria-live="polite">' + q +
        '</span><button type="button" data-inc="' + id + '" aria-label="' + t("more") + ": " + n + '">+</button></div>'
      : '<button type="button" class="add" data-inc="' + id + '">' + t("add") + (withName ? '<span class="sr"> ' + n + "</span>" : "") + "</button>";
  }

  function refresh() {
    decorateMenu();
    var c = count(), on = enabled();
    bar.hidden = !on || !c;
    bar.innerHTML = '<span class="bar-n">' + c + '</span><span>' + t("bar") + '</span><span class="bar-t">' + money(subtotal()) + "</span>";
    document.body.classList.toggle("has-cart", !bar.hidden);
    var hb = document.querySelector(".cart-btn");
    if (hb) {
      hb.hidden = !on; hb.classList.toggle("has", c > 0);
      hb.querySelector(".cart-count").textContent = c; hb.setAttribute("aria-label", t("bar") + " (" + c + ")");
    }
    var ol = document.querySelector(".order-link");
    if (ol) { ol.hidden = !on; ol.textContent = t("order"); }
    if (dlg.open && S.view === "carro") renderDialog(true); else updateResumen();
    if (recDlg.open) renderRecs();
  }

  /* ---------- diálogo principal ---------- */
  function open(view) { S.view = view || "carro"; renderDialog(); if (!dlg.open) dlg.showModal(); }

  function renderDialog(keepScroll) {
    var y = body.scrollTop, h = "", title = t("title"), back = false;
    if (S.view === "carro") h = viewCart();
    else if (S.view === "entrega") { h = viewEntrega(); title = t("stepEntrega"); back = true; }
    else if (S.view === "pago") { h = viewPago(); title = t("stepPago"); back = true; }
    else { h = viewResult(); title = S.result && S.result.title; }
    dlg.querySelector(".cart-h").textContent = title;
    dlg.querySelector(".cart-back").hidden = !back;
    dlg.querySelector(".cart-back").setAttribute("aria-label", t("back"));
    dlg.querySelector(".cart-close").setAttribute("aria-label", t("close"));
    var foco = document.activeElement && body.contains(document.activeElement) ? document.activeElement.name : null;
    body.innerHTML = h;
    if (keepScroll) body.scrollTop = y;
    if (foco) { var f = body.querySelector('[name="' + foco + '"]'); if (f && f.type !== "radio") f.focus({ preventScroll: true }); }
  }

  function viewCart() {
    var ls = lines();
    if (!ls.length) return '<p class="muted">' + t("empty") + "</p>";
    return '<ul class="lines">' + ls.map(function (l) {
      return '<li><div><strong>' + esc(l.nombre) + '</strong><span class="muted">' + money(l.precio) + '</span></div>' +
        stepper(l.id) + '<span class="line-t">' + money(l.precio * l.qty) + "</span></li>";
    }).join("") + "</ul>" +
      '<div class="sum"><div><span>' + t("subtotal") + "</span><strong>" + money(subtotal()) + "</strong></div></div>" +
      '<button type="button" class="btn block" data-go="entrega">' + t("cont") + "</button>";
  }

  function field(name, label, type, extra) {
    return '<label><span>' + label + '</span><input name="' + name + '" type="' + (type || "text") + '" value="' + esc(S.form[name] || "") + '" ' + (extra || "") + "></label>";
  }

  function resumenCuando() {
    var q = S.quote && S.quote.ok ? S.quote : null;
    var fecha = q ? q.fecha : (S.cuando.modo === "asap" ? ahora().iso : S.cuando.fecha);
    var hora = q ? q.hora : (S.cuando.modo === "asap" ? asapHora() : S.cuando.hora);
    if (!fecha || !hora) return "";
    return (S.tipo === "retiro" ? t("pickupWhen") : t("deliveryAt")).replace("{d}", diaLabel(fecha).split(" · ")[0].toLowerCase()).replace("{h}", hora);
  }

  function viewEntrega() {
    ajustarCuando();
    var c = cfg(), tipos = tiposDisponibles(), asap = asapHora(), ds = dias();
    var comunas = String(c.comunas || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    var h = '<form class="co" novalidate>';
    if (tipos.length > 1) {
      h += '<div class="seg" role="radiogroup" aria-label="' + t("stepEntrega") + '">' + tipos.map(function (k) {
        return '<label class="seg-o"><input type="radio" name="tipo" value="' + k + '"' + (S.tipo === k ? " checked" : "") + '><span>' + t(k) + "</span></label>";
      }).join("") + "</div>";
    }
    h += '<fieldset><legend>' + t("when") + "</legend>";
    if (asap) h += '<label class="opt"><input type="radio" name="modo" value="asap"' + (S.cuando.modo === "asap" ? " checked" : "") + '><span><strong>' + t("asapAt").replace("{h}", asap) + "</strong></span></label>";
    else h += '<p class="muted small">' + t("closedNow") + "</p>";
    if (ds.length) {
      if (asap) h += '<label class="opt"><input type="radio" name="modo" value="programado"' + (S.cuando.modo === "programado" ? " checked" : "") + '><span><strong>' + t("schedule") + "</strong></span></label>";
      if (S.cuando.modo === "programado") {
        h += '<div class="two when"><label><span>' + t("day") + '</span><select name="fecha">' + ds.map(function (d) {
          return '<option value="' + d + '"' + (S.cuando.fecha === d ? " selected" : "") + ">" + esc(diaLabel(d)) + "</option>"; }).join("") +
          '</select></label><label><span>' + t("time") + '</span><select name="hora">' + slots(S.cuando.fecha).map(function (s) {
          return "<option" + (S.cuando.hora === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></label></div>";
      }
    } else if (!asap) h += '<p class="co-status bad">' + t("noSlots") + "</p>";
    h += "</fieldset>";

    if (S.tipo === "delivery") {
      if (comunas.indexOf(S.form.comuna) < 0) S.form.comuna = comunas[0] || "";
      h += '<fieldset><legend>' + t("delivery") + "</legend>" +
        field("direccion", t("address"), "text", 'autocomplete="street-address" required maxlength="140"') +
        '<label><span>' + t("comuna") + '</span><select name="comuna">' + comunas.map(function (x) {
          return "<option" + (S.form.comuna === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
        field("detalle", t("details"), "text", 'maxlength="200"') + "</fieldset>";
    } else {
      h += '<p class="pickup">' + esc(t("pickupAt").replace("{a}", (S.site.general && S.site.general.direccion) || "")) + "</p>";
    }

    h += '<fieldset><legend>' + t("contact") + "</legend>" +
      field("nombre", t("name"), "text", 'autocomplete="name" required maxlength="80"') +
      '<div class="two">' + field("telefono", t("phone"), "tel", 'autocomplete="tel" required maxlength="30"') +
      field("email", t("email"), "email", 'autocomplete="email" required maxlength="120"') + "</div>" +
      '<label><span>' + t("notes") + '</span><textarea name="notas" rows="2" maxlength="300">' + esc(S.form.notas || "") + "</textarea></label></fieldset>";

    h += resumenHtml();
    h += '<p class="co-status bad" role="status" aria-live="polite">' + (S.quoteErr ? esc(S.quoteErr) : "") + "</p>";
    var listo = S.quote && S.quote.ok && !S.quoting;
    h += '<button type="submit" class="btn block"' + (listo ? "" : " disabled") + ">" + t("toPay") + "</button></form>";
    return h;
  }

  function resumenHtml() {
    var q = S.quote && S.quote.ok ? S.quote : null, env = envio();
    var envTxt = S.tipo === "retiro" ? t("free") : S.quoting ? t("quoting") : env == null ? "—" :
      money(env) + (q ? ' <small class="muted">(' + String(q.km).replace(".", ",") + " " + t("km") + (q.punta ? ", " + t("peak") + " +" + q.recargoPunta + "%" : "") + ")</small>" : "");
    var tot = env == null ? "—" : money(subtotal() + env);
    var cuando = resumenCuando();
    return '<div class="co-quote">' + (cuando ? '<p class="muted small">' + esc(cuando) + "</p>" : "") +
      (q && q.direccionEncontrada && S.tipo === "delivery" ? '<p class="muted small">' + esc(t("deliverTo").replace("{a}", q.direccionEncontrada)) + "</p>" : "") +
      "<div><span>" + t("subtotal") + "</span><span>" + money(subtotal()) + "</span></div>" +
      "<div><span>" + t("shipping") + "</span><span>" + envTxt + "</span></div>" +
      '<div class="tot"><span>' + t("total") + "</span><strong>" + tot + "</strong></div></div>";
  }

  function viewPago() {
    var b = (S.site && S.site.banco) || {}, c = cfg(), q = S.quote || {};
    var tarjeta = c.pago_tarjeta !== false, transf = c.pago_transferencia !== false && !!b.numero;
    if (S.pago === "tarjeta" && !tarjeta) S.pago = "transferencia";
    if (S.pago === "transferencia" && !transf) S.pago = "tarjeta";
    var total = subtotal() + (envio() || 0);
    var h = '<form class="co pay-form" novalidate>' + resumenHtml() + '<fieldset class="pay"><legend>' + t("payTitle") + "</legend>";
    if (tarjeta) h += '<label class="opt"><input type="radio" name="pago" value="tarjeta"' + (S.pago === "tarjeta" ? " checked" : "") + '><span><strong>' + t("card") + "</strong><em>" + t("cardSub") + "</em></span></label>";
    if (transf) h += '<label class="opt"><input type="radio" name="pago" value="transferencia"' + (S.pago === "transferencia" ? " checked" : "") + '><span><strong>' + t("transfer") + "</strong><em>" + t("transferSub") + "</em></span></label>";
    h += "</fieldset>";
    if (S.pago === "tarjeta" && q.modoPrueba) h += '<p class="test-note">' + t("testMode") + "</p>";
    h += '<label class="hp" aria-hidden="true">Empresa<input name="empresa" tabindex="-1" autocomplete="off"></label>';
    h += '<p class="co-status bad" role="status" aria-live="polite"></p>';
    h += '<button type="submit" class="btn block">' + (S.pago === "tarjeta" ? t("payCard") : t("payTransfer")).replace("{t}", money(total)) + "</button></form>";
    return h;
  }

  function viewResult() {
    var r = S.result || {};
    var h = '<div class="result ' + (r.ok ? "ok" : "fail") + '"><p>' + esc(r.text) + "</p>";
    if (r.banco) {
      var b = r.banco;
      h += '<dl class="bank">' + [["bankHolder", b.titular], ["bankRut", b.rut], ["bankName", b.banco], ["bankType", b.tipo_cuenta], ["bankNum", b.numero]]
        .filter(function (x) { return x[1]; }).map(function (x) { return "<div><dt>" + t(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd></div>"; }).join("") + "</dl>";
    }
    h += "</div>" + (r.ok ? '<button type="button" class="btn block" data-close>' + t("done") + "</button>"
      : '<button type="button" class="btn block" data-go="carro">' + t("retry") + "</button>");
    return h;
  }

  /* ---------- formulario de entrega ---------- */
  function readForm(f) {
    if (!f) return;
    ["direccion", "comuna", "detalle", "nombre", "telefono", "email", "notas"].forEach(function (n) { if (f[n]) S.form[n] = f[n].value.trim(); });
    var tp = f.querySelector("input[name=tipo]:checked"); if (tp) S.tipo = tp.value;
    var md = f.querySelector("input[name=modo]:checked"); if (md) S.cuando.modo = md.value;
    if (f.fecha) S.cuando.fecha = f.fecha.value;
    if (f.hora) S.cuando.hora = f.hora.value;
    var pg = f.querySelector("input[name=pago]:checked"); if (pg) S.pago = pg.value;
    save();
  }
  function payload() {
    return {
      items: lines().map(function (l) { return { id: l.id, qty: l.qty }; }),
      tipo: S.tipo,
      cuando: S.cuando.modo === "asap" ? { modo: "asap" } : { modo: "programado", fecha: S.cuando.fecha, hora: S.cuando.hora },
      entrega: { direccion: S.form.direccion, comuna: S.form.comuna, detalle: S.form.detalle },
      cliente: { nombre: S.form.nombre, telefono: S.form.telefono, email: S.form.email },
      notas: S.form.notas, pago: S.pago, lang: S.lang
    };
  }
  function errText(d) {
    var e = t("err"), m = e[d && d.error] || e.server;
    return m.replace("{m}", money(d && d.minimo || 0));
  }

  var quoteTimer;
  function requestQuote(delay) {
    clearTimeout(quoteTimer);
    var listoParaCotizar = S.tipo === "retiro" || (S.form.direccion || "").length >= 4;
    if (!listoParaCotizar || !lines().length) { S.quote = null; S.quoteErr = null; S.quoting = false; updateResumen(); return; }
    S.quoting = true; updateResumen();
    quoteTimer = setTimeout(function () {
      var seq = ++quoteSeq;
      fetch("/api/pedidos/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload()) })
        .then(function (r) { return r.json(); })
        .catch(function () { return { ok: false, error: "server" }; })
        .then(function (d) {
          if (seq !== quoteSeq) return;
          S.quoting = false; S.quote = d.ok ? d : null; S.quoteErr = d.ok ? null : errText(d);
          updateResumen();
        });
    }, delay || 0);
  }

  // Actualiza solo el resumen, el aviso y el botón (no redibuja el formulario mientras el cliente escribe)
  function updateResumen() {
    if (!dlg.open || (S.view !== "entrega" && S.view !== "pago")) return;
    var f = body.querySelector("form"); if (!f) return;
    var box = f.querySelector(".co-quote"); if (box) box.outerHTML = resumenHtml();
    if (S.view !== "entrega") return;
    var st = f.querySelector(".co-status"); if (st) st.textContent = S.quoteErr || "";
    var b = f.querySelector("button[type=submit]"); if (b) b.disabled = !(S.quote && S.quote.ok && !S.quoting);
  }

  function validarContacto(f) {
    var bad = null;
    ["nombre", "telefono", "email"].concat(S.tipo === "delivery" ? ["direccion"] : []).forEach(function (n) {
      if (!f[n]) return;
      var v = f[n].value.trim(), ok = f[n].checkValidity() && v !== "";
      if (n === "telefono") ok = ok && v.replace(/\D/g, "").length >= 8;
      f[n].setAttribute("aria-invalid", String(!ok)); if (!ok && !bad) bad = f[n];
    });
    return bad;
  }

  /* ---------- ventana de recomendados ---------- */
  function abrirRecomendados() {
    S.recs = null; renderRecs(); recDlg.showModal();
    var ids = lines().map(function (l) { return l.id; });
    var fin = false, timer = setTimeout(function () { if (!fin) { fin = true; S.recs = []; cerrarRecs(true); } }, 4000);
    fetch("/api/pedidos/recomendar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: ids }) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false }; })
      .then(function (d) {
        if (fin) return; fin = true; clearTimeout(timer);
        S.recs = (d && d.ok ? d.items : []).filter(function (r) { return catalog[r.id] && !S.items[r.id]; });
        if (!S.recs.length) { cerrarRecs(true); return; }
        S.recsShown = S.recs.map(function (r) { return r.id; });
        renderRecs();
      });
  }
  function renderRecs() {
    var b = recDlg.querySelector(".recs-body");
    recDlg.querySelector(".recs-h").textContent = t("recTitle");
    if (!S.recs) { b.innerHTML = '<p class="muted">' + t("recSub") + '</p><ul class="rec-list">' + '<li class="sk"></li><li class="sk"></li><li class="sk"></li>' + "</ul>"; return; }
    var why = t("why"), env = envio() || 0;
    b.innerHTML = '<p class="muted">' + t("recSub") + '</p><ul class="rec-list">' + (S.recsShown || []).map(function (id) {
      var r = (S.recs.filter(function (x) { return x.id === id; })[0]) || {}, p = catalog[id], d = desc(id);
      return '<li class="rec' + (S.items[id] ? " on" : "") + '"><div class="rec-txt"><span class="rec-why">' + esc(why[r.razon] || why.casa) + "</span><strong>" + esc(p.nombre) + "</strong>" +
        (d ? '<span class="muted rec-d">' + esc(d) + "</span>" : "") + '</div><div class="rec-act"><span class="rec-p">' + money(p.precio) + "</span>" + stepper(id) + "</div></li>";
    }).join("") + "</ul>" +
      '<div class="co-quote"><div class="tot"><span>' + t("total") + "</span><strong>" + money(subtotal() + env) + "</strong></div></div>" +
      '<div class="rec-foot"><button type="button" class="btn block" data-recs="ok">' + t("recCont") + '</button>' +
      '<button type="button" class="link-btn" data-recs="no">' + t("recNo") + "</button></div>";
  }
  function cerrarRecs(seguir) {
    if (recDlg.open) recDlg.close();
    if (seguir) { S.view = "pago"; renderDialog(); body.scrollTop = 0; }
  }

  /* ---------- pagar ---------- */
  function pagar(f) {
    readForm(f);
    if (f.empresa && f.empresa.value) return;
    var btn = f.querySelector("button[type=submit]"), st = f.querySelector(".co-status");
    btn.disabled = true; btn.textContent = t("sending"); st.textContent = "";
    var data = payload(); data.empresa = "";
    fetch("/api/pedidos/crear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: "server" }; })
      .then(function (d) {
        if (!d.ok) {
          st.textContent = errText(d); btn.disabled = false;
          btn.textContent = (S.pago === "tarjeta" ? t("payCard") : t("payTransfer")).replace("{t}", money(subtotal() + (envio() || 0)));
          if (/horario|cerrado|direccion|zona|minimo/.test(d.error || "")) { S.quoteErr = errText(d); S.quote = null; S.view = "entrega"; renderDialog(); }
          return;
        }
        if (d.pago === "tarjeta" && d.pasarela === "getnet") { window.location.href = d.url; return; }
        if (d.pago === "tarjeta") { // Webpay exige enviar el token por POST
          var form = document.createElement("form"); form.method = "POST"; form.action = d.url;
          var i = document.createElement("input"); i.type = "hidden"; i.name = "token_ws"; i.value = d.token;
          form.appendChild(i); document.body.appendChild(form); form.submit(); return;
        }
        S.items = {}; S.quote = null; save();
        S.result = { ok: true, title: t("transferTitle"), banco: d.banco,
          text: t("transferTx").replace("{id}", d.pedido).replace("{t}", money(d.total)).replace("{m}", (d.banco && d.banco.email_comprobante) || "") };
        S.view = "resultado"; refresh(); renderDialog();
      });
  }

  /* ---------- vuelta desde Webpay ---------- */
  function checkReturn() {
    var q = new URLSearchParams(location.search), estado = q.get("pedido_estado"), id = q.get("pedido");
    if (!estado) return;
    history.replaceState(null, "", location.pathname + "#menu");
    if (estado === "pagado") {
      S.items = {}; S.quote = null; save();
      S.result = { ok: true, title: t("okPaid"), text: t("okPaidTx").replace("{id}", id || "") };
    } else if (estado === "pendiente") {
      S.items = {}; S.quote = null; save();
      S.result = { ok: true, title: t("pendTitle"), text: t("pendTx").replace("{id}", id || "") };
    } else S.result = { ok: false, title: t("failTitle"), text: t("failTx") };
    refresh(); open("resultado");
  }

  /* ---------- eventos ---------- */
  function onClick(e) {
    var el = e.target.closest("[data-inc],[data-dec],[data-go],[data-close],[data-recs]");
    if (!el) return;
    if (el.hasAttribute("data-inc")) { var id = el.getAttribute("data-inc"); setQty(id, (S.items[id] || 0) + 1); }
    else if (el.hasAttribute("data-dec")) { var id2 = el.getAttribute("data-dec"); setQty(id2, (S.items[id2] || 0) - 1); }
    else if (el.hasAttribute("data-go")) {
      readForm(body.querySelector("form"));
      S.view = el.getAttribute("data-go"); if (S.view !== "carro" && !lines().length) S.view = "carro";
      renderDialog(); body.scrollTop = 0;
      if (S.view === "entrega") requestQuote(0);
    }
    else if (el.hasAttribute("data-close")) dlg.close();
    else if (el.hasAttribute("data-recs")) cerrarRecs(true);
  }

  function init() {
    bar = document.querySelector(".cart-bar"); dlg = document.getElementById("carro"); body = dlg.querySelector(".cart-body");
    recDlg = document.getElementById("recomendados");
    load();
    document.addEventListener("click", function (e) { if (e.target.closest(".panels, .cart-body, .recs-body")) onClick(e); });
    bar.addEventListener("click", function () { open("carro"); });
    var hb = document.querySelector(".cart-btn"); if (hb) hb.addEventListener("click", function () { open("carro"); });
    var ol = document.querySelector(".order-link");
    if (ol) ol.addEventListener("click", function () { setTimeout(function () { if (count()) open("carro"); }, 400); });
    dlg.querySelector(".cart-close").addEventListener("click", function () { dlg.close(); });
    dlg.querySelector(".cart-back").addEventListener("click", function () {
      readForm(body.querySelector("form")); S.view = S.view === "pago" ? "entrega" : "carro"; renderDialog();
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    recDlg.addEventListener("click", function (e) { if (e.target === recDlg) cerrarRecs(true); });
    recDlg.addEventListener("cancel", function (e) { e.preventDefault(); cerrarRecs(true); });

    body.addEventListener("submit", function (e) {
      e.preventDefault(); var f = e.target;
      if (S.view === "pago") { pagar(f); return; }
      readForm(f);
      var bad = validarContacto(f), st = f.querySelector(".co-status");
      if (bad) { st.textContent = t("check"); bad.scrollIntoView({ behavior: "smooth", block: "center" }); bad.focus({ preventScroll: true }); return; }
      if (!S.quote || !S.quote.ok) { requestQuote(0); return; }
      abrirRecomendados();
    });
    body.addEventListener("change", function (e) {
      var f = e.target.form; if (!f || S.view !== "entrega") return;
      var n = e.target.name;
      readForm(f);
      if (n === "tipo" || n === "modo" || n === "fecha") { ajustarCuando(); S.quote = null; renderDialog(true); requestQuote(0); return; }
      if (n === "hora" || n === "comuna" || n === "direccion") requestQuote(n === "direccion" ? 300 : 0);
    });
    body.addEventListener("input", function (e) {
      var f = e.target.form; if (!f || S.view !== "entrega") return;
      if (e.target.name !== "direccion") { readForm(f); return; }
      S.form.direccion = e.target.value.trim(); save();
      if (S.quote) { S.quote = null; var sb = f.querySelector("button[type=submit]"); if (sb) sb.disabled = true; }
    });
  }

  var started = false;
  window.LPCart = {
    update: function (ctx) {
      S.site = ctx.site; S.menu = ctx.menu; S.lang = ctx.lang;
      if (tiposDisponibles().indexOf(S.tipo) < 0) S.tipo = tiposDisponibles()[0] || "delivery";
      if (!started) { init(); started = true; buildCatalog(); refresh(); checkReturn(); return; }
      buildCatalog(); refresh();
    }
  };
})();
