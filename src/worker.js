/**
 * La Pasarela: Worker de Cloudflare.
 *
 * Sirve el sitio estático tal como antes (los archivos se entregan directo) y agrega
 * la API de pedidos para delivery y retiro en local:
 *
 *   POST /api/pedidos/cotizar     total del pedido: productos + envío (km + horario punta) y validación del horario
 *   POST /api/pedidos/recomendar  productos extra para sumar al pedido (recomendador)
 *   POST /api/pedidos/crear       crea el pedido y, si es con tarjeta, inicia el pago (Getnet Web Checkout o Webpay Plus)
 *   GET  /api/getnet/retorno      vuelta desde Getnet: consulta el pago y vuelve al sitio
 *   POST /api/getnet/notificacion aviso servidor a servidor de Getnet (respaldo si el cliente cierra el navegador)
 *   GET|POST /api/webpay/retorno  vuelta desde Webpay (solo si PASARELA = "webpay")
 *
 * Los pedidos se guardan en la Google Sheet del restaurante a través del mismo Apps Script de
 * reservas (content/site.json → general.reservas_endpoint), protegido con la clave PEDIDOS_SECRET.
 *
 * Precios, tarifas y horarios se leen siempre de /content/*.json: el navegador no puede alterarlos.
 *
 * Variables (Cloudflare → lapasarela-web → Settings → Variables and Secrets):
 *   PEDIDOS_SECRET      (secreto, obligatorio) misma clave que SECRETO_PEDIDOS del Apps Script
 *   PASARELA            "getnet" (por defecto) o "webpay"
 *   GETNET_ENV          "test" (pagos de prueba) o "produccion"
 *   GETNET_LOGIN        (secreto) login de Web Checkout entregado por Getnet
 *   GETNET_SECRET       (secreto) secretKey de Web Checkout entregado por Getnet
 *   TBK_ENV, TBK_COMMERCE_CODE, TBK_API_KEY  solo si PASARELA = "webpay"
 */

const TZ = "America/Santiago";
const DIAS = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];

const TBK_HOSTS = { integracion: "https://webpay3gint.transbank.cl", produccion: "https://webpay3g.transbank.cl" };
// Credenciales públicas de prueba de Transbank (ambiente de integración): no cobran dinero real.
const TBK_TEST = { code: "597055555532", key: "579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C" };
const TBK_PATH = "/rswebpaytransaction/api/webpay/v1.2/transactions";
const GETNET_HOSTS = { test: "https://checkout.test.getnet.cl", produccion: "https://checkout.getnet.cl" };
const GETNET_LOCALE = { es: "es_CL", en: "en_US", pt: "pt_BR" };

// Qué categorías complementan a cuáles (base del recomendador cuando aún hay poco historial)
const COMPLEMENTOS = {
  burgers: ["entradas", "postres"],
  sanguches: ["entradas", "postres"],
  clasicos: ["entradas", "postres"],
  pizzas: ["entradas", "ensaladas", "postres"],
  fondos: ["entradas", "postres"],
  ensaladas: ["tartar", "postres"],
  tartar: ["entradas", "postres"],
  entradas: ["pizzas", "postres"],
  postres: ["entradas"],
};
const RAZON_CATEGORIA = { postres: "dulce", entradas: "compartir", tartar: "compartir", ensaladas: "fresco" };

const memo = new Map(); // caché simple dentro de la instancia del Worker

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      const p = url.pathname, m = request.method;
      if (p === "/api/pedidos/cotizar" && m === "POST") return await cotizar(request, env, url);
      if (p === "/api/pedidos/recomendar" && m === "POST") return await recomendar(request, env, url);
      if (p === "/api/pedidos/crear" && m === "POST") return await crearPedido(request, env, ctx, url);
      if (p === "/api/getnet/retorno" && m === "GET") return await retornoGetnet(request, env, url);
      if (p === "/api/getnet/notificacion" && m === "POST") return await notificacionGetnet(request, env, url);
      if (p === "/api/webpay/retorno") return await retornoWebpay(request, env, url);
      return json({ ok: false, error: "no_encontrado" }, 404);
    } catch (err) {
      console.error("api", url.pathname, err && err.stack || err);
      return json({ ok: false, error: "server" }, 500);
    }
  },
};

/* ------------------------------------------------------------------ */
/* Contenido                                                           */
/* ------------------------------------------------------------------ */

export function slug(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function precioInt(p) { return parseInt(String(p == null ? "" : p).replace(/[^\d]/g, ""), 10) || 0; }
const num = (v, def) => (v === "" || v == null || isNaN(Number(v)) ? def : Number(v));

async function leerContenido(env, url) {
  const get = async (path) => {
    const r = await env.ASSETS.fetch(new Request(new URL(path, url.origin)));
    if (!r.ok) throw new Error("no se pudo leer " + path);
    return r.json();
  };
  const [site, menu] = await Promise.all([get("/content/site.json"), get("/content/menu.json")]);
  const catalogo = new Map();
  for (const c of menu.categorias || []) {
    for (const pl of c.platos || []) {
      const precio = precioInt(pl.precio);
      if (pl.visible === false || pl.delivery === false || !precio) continue;
      catalogo.set(slug(pl.nombre), { id: slug(pl.nombre), nombre: pl.nombre, precio, categoria: c.id,
        opciones: Array.isArray(c.opciones) ? c.opciones : [], def: pl.opciones_default || {} });
    }
  }
  return { site, catalogo, cfg: normalizarConfig(site.pedidos || {}) };
}

export function normalizarConfig(d) {
  const horario = {};
  for (const k of DIAS) horario[k] = rangos(d.horario && d.horario[k]);
  return {
    activo: d.activo !== false,
    delivery: d.delivery !== false,
    retiro: d.retiro !== false,
    horario,
    anticipacion: { delivery: num(d.anticipacion_delivery_min, 50), retiro: num(d.anticipacion_retiro_min, 25) },
    diasAgenda: num(d.dias_agenda, 7),
    minimoDelivery: num(d.pedido_minimo_delivery, 0),
    lat: num(d.restaurante_lat, null), lng: num(d.restaurante_lng, null),
    comunas: String(d.comunas || "").split(",").map((s) => s.trim()).filter(Boolean),
    tarifaBase: num(d.tarifa_base, 1990), kmIncluidos: num(d.km_incluidos, 2), precioKm: num(d.precio_km, 500),
    factorRuta: num(d.factor_ruta, 1.35), kmMax: num(d.km_max, 8),
    horasPunta: rangos(d.horas_punta), recargoPunta: num(d.recargo_punta_pct, 30),
    pagoTarjeta: d.pago_tarjeta !== false, pagoTransferencia: d.pago_transferencia !== false,
  };
}

/* ------------------------------------------------------------------ */
/* Horarios (siempre en hora de Santiago)                              */
/* ------------------------------------------------------------------ */

function rangos(txt) {
  return String(txt || "").split(",").map((r) => r.trim()).filter(Boolean).map((r) => {
    const [a, b] = r.split("-").map((x) => x.trim());
    return [minutos(a), minutos(b)];
  }).filter(([a, b]) => !isNaN(a) && !isNaN(b) && b > a);
}
function minutos(hhmm) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}
const hhmm = (min) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
const diaNum = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const isoDeDia = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const diaSemana = (iso) => DIAS[new Date(diaNum(iso) * 864e5).getUTCDay()];

export function ahoraSantiago(fecha = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(fecha).map((p) => [p.type, p.value]));
  const iso = `${parts.year}-${parts.month}-${parts.day}`;
  return { iso, min: Number(parts.hour) * 60 + Number(parts.minute) };
}

/**
 * Valida cuándo se entrega o retira el pedido.
 * cuando = { modo: "asap" } o { modo: "programado", fecha: "YYYY-MM-DD", hora: "HH:MM" }
 * Devuelve { ok, fecha, hora, min } o { error }
 */
export function resolverHorario(cfg, tipo, cuando, ahora = ahoraSantiago()) {
  const lead = cfg.anticipacion[tipo];
  const hoyN = diaNum(ahora.iso);
  if (!cuando || cuando.modo !== "programado") {
    const rs = cfg.horario[diaSemana(ahora.iso)] || [];
    const listo = Math.ceil((ahora.min + lead) / 5) * 5;
    const abierto = rs.some(([a, b]) => ahora.min >= a - lead && ahora.min <= b && listo <= b);
    if (!abierto) return { error: "cerrado_ahora" };
    const r = rs.find(([a, b]) => listo <= b);
    const min = Math.max(listo, r[0]);
    return { ok: true, modo: "asap", fecha: ahora.iso, hora: hhmm(min), min };
  }
  const fecha = String(cuando.fecha || ""), min = minutos(cuando.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(min)) return { error: "horario_invalido" };
  const dN = diaNum(fecha);
  if (dN < hoyN || dN > hoyN + cfg.diasAgenda) return { error: "horario_invalido" };
  const rs = cfg.horario[diaSemana(fecha)] || [];
  if (!rs.some(([a, b]) => min >= a && min <= b)) return { error: "horario_invalido" };
  if ((dN - hoyN) * 1440 + min < ahora.min + lead - 5) return { error: "horario_muy_pronto" };
  return { ok: true, modo: "programado", fecha, hora: hhmm(min), min };
}

function enRangos(min, rs) { return rs.some(([a, b]) => min >= a && min < b); }

/* ------------------------------------------------------------------ */
/* Distancia                                                           */
/* ------------------------------------------------------------------ */

async function geocodificar(direccion, comuna, contacto) {
  const q = `${direccion}, ${comuna}, Región Metropolitana, Chile`.replace(/\s+/g, " ").trim();
  const key = "geo:" + q.toLowerCase();
  if (memo.has(key)) return memo.get(key);
  const cacheKey = new Request("https://cache.lapasarela.cl/geo?q=" + encodeURIComponent(q.toLowerCase()));
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null);
    if (hit) { const v = await hit.json(); memo.set(key, v); return v; }
  }
  const buscar = async (texto) => {
    const u = new URL("https://nominatim.openstreetmap.org/search");
    u.search = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "cl", q: texto }).toString();
    const r = await fetch(u, {
      headers: { "User-Agent": `LaPasarelaPedidos/1.0 (${contacto})`, "Accept-Language": "es", Referer: "https://www.lapasarela.cl/" },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return null;
    const arr = await r.json();
    return arr.length ? { lat: Number(arr[0].lat), lng: Number(arr[0].lon), display: arr[0].display_name } : null;
  };
  const res = await buscar(q);
  if (!res) return null;
  memo.set(key, res);
  if (cache) await cache.put(cacheKey, new Response(JSON.stringify(res), { headers: { "Cache-Control": "max-age=2592000" } })).catch(() => {});
  return res;
}

export function haversineKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function tarifaEnvio(cfg, km, punta) {
  let envio = cfg.tarifaBase + Math.max(0, km - cfg.kmIncluidos) * cfg.precioKm;
  if (punta) envio *= 1 + cfg.recargoPunta / 100;
  return Math.ceil(envio / 10) * 10; // redondeo a la decena (respeta tarifas como $1.990)
}

/* ------------------------------------------------------------------ */
/* Cotización                                                          */
/* ------------------------------------------------------------------ */

/**
 * Opciones de un plato (definidas por categoría en menu.json → "opciones"):
 *   unica    → se elige 1 valor (por defecto el de "opciones_default" del plato o el primero)
 *   multiple → 0 o más valores, cada uno con su precio
 *   cantidad → 0..max unidades a "precio" cada una
 * Devuelve las opciones normalizadas, el recargo y el texto para la planilla y el correo.
 */
export function normalizarOpciones(pl, op = {}, lang = "es") {
  const out = {}, partes = []; let extra = 0;
  for (const g of pl.opciones || []) {
    const vals = g.valores || [];
    if (g.tipo === "unica") {
      const elegido = vals.find((v) => v.id === op[g.id]) || vals.find((v) => v.id === pl.def[g.id]) || vals[0];
      if (!elegido) continue;
      out[g.id] = elegido.id; extra += precioInt(elegido.precio); partes.push(elegido[lang] || elegido.es);
    } else if (g.tipo === "multiple") {
      const pedidos = Array.isArray(op[g.id]) ? op[g.id].map(String) : [];
      const elegidos = vals.filter((v) => pedidos.includes(v.id));
      if (elegidos.length) out[g.id] = elegidos.map((v) => v.id);
      for (const v of elegidos) { extra += precioInt(v.precio); partes.push(v[lang] || v.es); }
    } else if (g.tipo === "cantidad") {
      const n = Math.min(num(g.max, 3), Math.max(0, parseInt(op[g.id], 10) || 0));
      if (n) { out[g.id] = n; extra += n * precioInt(g.precio); partes.push(`${g["nombre_" + lang] || g.nombre_es} x${n}`); }
    }
  }
  return { op: out, extra, texto: partes.join(", ") };
}

function precioCarro(items, catalogo) {
  const lineas = [];
  for (const it of (items || []).slice(0, 60)) {
    const pl = catalogo.get(String(it && it.id));
    const qty = Math.min(30, Math.max(0, parseInt(it && it.qty, 10) || 0));
    if (!pl || !qty) continue;
    const o = normalizarOpciones(pl, (it && typeof it.op === "object" && it.op) || {});
    const unit = pl.precio + o.extra;
    lineas.push({ ...pl, precio: unit, qty, total: unit * qty, op: o.op, opcionesTexto: o.texto,
      nombre: o.texto ? `${pl.nombre} (${o.texto})` : pl.nombre });
  }
  return { lineas, subtotal: lineas.reduce((s, l) => s + l.total, 0) };
}

async function calcular(env, url, body) {
  const { site, catalogo, cfg } = await leerContenido(env, url);
  if (!cfg.activo) return { error: "pedidos_inactivos" };
  const tipo = body.tipo === "retiro" ? "retiro" : "delivery";
  if (!cfg[tipo]) return { error: "tipo_no_disponible" };

  const { lineas, subtotal } = precioCarro(body.items, catalogo);
  if (!lineas.length) return { error: "carro_vacio" };

  const horario = resolverHorario(cfg, tipo, body.cuando);
  if (horario.error) return horario;

  const base = {
    ok: true, tipo, lineas, subtotal, horario, site, cfg,
    modoPrueba: !pasarela(env).prod,
  };
  if (tipo === "retiro") return { ...base, envio: 0, total: subtotal, km: 0, punta: false, recargoPunta: 0 };

  if (cfg.minimoDelivery && subtotal < cfg.minimoDelivery) return { error: "minimo", minimo: cfg.minimoDelivery };
  const e = body.entrega || {};
  const direccion = String(e.direccion || "").trim().slice(0, 140);
  const comuna = String(e.comuna || "").trim();
  if (direccion.length < 4) return { error: "direccion_no_encontrada" };
  if (cfg.comunas.length && !cfg.comunas.includes(comuna)) return { error: "fuera_de_zona" };

  const contacto = (site.general && site.general.email) || "contacto@lapasarela.cl";
  const destino = await geocodificar(direccion, comuna, contacto);
  if (!destino) return { error: "direccion_no_encontrada" };
  let origen = cfg.lat != null && cfg.lng != null ? { lat: cfg.lat, lng: cfg.lng } : null;
  if (!origen) {
    const dir = String((site.general && site.general.direccion) || "").split(",")[0].replace(/-[A-Za-z]$/, "");
    origen = await geocodificar(dir, "La Reina", contacto);
  }
  if (!origen) return { error: "server" };

  const km = Math.round(haversineKm(origen, destino) * cfg.factorRuta * 10) / 10;
  if (km > cfg.kmMax) return { error: "fuera_de_zona", km };
  const punta = enRangos(horario.min, cfg.horasPunta);
  const envio = tarifaEnvio(cfg, km, punta);
  return { ...base, envio, total: subtotal + envio, km, punta, recargoPunta: punta ? cfg.recargoPunta : 0, destino, direccion, comuna };
}

function publico(r) {
  return {
    ok: true, tipo: r.tipo, subtotal: r.subtotal, envio: r.envio, total: r.total, km: r.km, punta: r.punta,
    recargoPunta: r.recargoPunta, fecha: r.horario.fecha, hora: r.horario.hora, modo: r.horario.modo,
    direccionEncontrada: r.destino ? r.destino.display : "", modoPrueba: r.modoPrueba,
  };
}

async function cotizar(request, env, url) {
  const body = await request.json().catch(() => ({}));
  const r = await calcular(env, url, body);
  return json(r.ok ? publico(r) : { ok: false, error: r.error, minimo: r.minimo, km: r.km });
}

/* ------------------------------------------------------------------ */
/* Google Sheet (Apps Script)                                          */
/* ------------------------------------------------------------------ */

async function gas(env, site, payload) {
  const endpoint = site.general && site.general.reservas_endpoint;
  if (!endpoint || !env.PEDIDOS_SECRET) throw new Error("pedidos_no_configurado");
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, secreto: env.PEDIDOS_SECRET }),
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  const d = await r.json().catch(() => ({ ok: false, error: "respuesta_invalida" }));
  if (!d.ok) throw new Error("apps_script: " + (d.error || r.status));
  return d;
}

/* ------------------------------------------------------------------ */
/* Recomendador                                                        */
/* ------------------------------------------------------------------ */

async function historial(env, site) {
  const k = "historial";
  const hit = memo.get(k);
  if (hit && Date.now() - hit.t < 10 * 60e3) return hit.v;
  try {
    const d = await gas(env, site, { tipo: "pedidos_historial" });
    const v = (d.pedidos || []).filter(Array.isArray);
    memo.set(k, { t: Date.now(), v });
    return v;
  } catch (e) {
    console.warn("historial no disponible:", e.message);
    memo.set(k, { t: Date.now() - 8 * 60e3, v: hit ? hit.v : [] }); // reintenta en ~2 min
    return hit ? hit.v : [];
  }
}

/**
 * Puntúa cada plato que no está en el carro:
 *  - co-ocurrencia: pedidos anteriores que se parecen al carro (índice de Jaccard) y lo incluyeron
 *  - complemento: categorías que suelen acompañar lo que ya está en el carro (p. ej. burger → papas, postre)
 *  - popularidad general y un leve empuje a extras de menor precio (más fáciles de sumar)
 * Elige hasta 4, sin repetir categoría mientras haya alternativas.
 */
export function recomendarItems(catalogo, carroIds, pedidos, max = 4) {
  const enCarro = new Set(carroIds.filter((id) => catalogo.has(id)));
  if (!enCarro.size) return [];
  const catsCarro = new Set([...enCarro].map((id) => catalogo.get(id).categoria));
  const deseadas = new Set();
  for (const c of catsCarro) for (const d of COMPLEMENTOS[c] || []) if (!catsCarro.has(d)) deseadas.add(d);

  const co = new Map(), pop = new Map();
  for (const ped of pedidos) {
    const items = new Set(ped);
    for (const i of items) pop.set(i, (pop.get(i) || 0) + 1);
    let inter = 0;
    for (const i of items) if (enCarro.has(i)) inter++;
    if (!inter) continue;
    const sim = inter / new Set([...items, ...enCarro]).size;
    for (const i of items) if (!enCarro.has(i)) co.set(i, (co.get(i) || 0) + sim);
  }
  const maxCo = Math.max(0, ...co.values()) || 1, maxPop = Math.max(0, ...pop.values()) || 1;
  const precios = [...enCarro].map((id) => catalogo.get(id).precio);
  const precioRef = precios.reduce((a, b) => a + b, 0) / precios.length;

  const puntaje = [];
  for (const pl of catalogo.values()) {
    if (enCarro.has(pl.id) || pl.categoria === "bebidas") continue; // las bebidas se ofrecen aparte en el carrito
    const c = (co.get(pl.id) || 0) / maxCo, p = (pop.get(pl.id) || 0) / maxPop;
    const comp = deseadas.has(pl.categoria) ? 1 : 0;
    const barato = pl.precio <= precioRef ? 0.25 : 0;
    const total = 3 * c + 1.2 * comp + 0.6 * p + barato;
    if (total <= 0.25 && !c) continue;
    puntaje.push({ pl, total, c });
  }
  puntaje.sort((a, b) => b.total - a.total || a.pl.precio - b.pl.precio);

  const elegidos = [], porCat = new Map(); // primero una por categoría, luego hasta 2 por categoría
  for (const tope of [1, 2]) {
    for (const s of puntaje) {
      if (elegidos.length >= max) break;
      if (elegidos.includes(s) || (porCat.get(s.pl.categoria) || 0) >= tope) continue;
      elegidos.push(s); porCat.set(s.pl.categoria, (porCat.get(s.pl.categoria) || 0) + 1);
    }
  }
  return elegidos.map((s) => ({ id: s.pl.id, razon: s.c > 0 ? "frecuente" : RAZON_CATEGORIA[s.pl.categoria] || "casa" }));
}

async function recomendar(request, env, url) {
  const body = await request.json().catch(() => ({}));
  const ids = [...new Set((body.items || []).map(String))].slice(0, 40);
  const { site, catalogo } = await leerContenido(env, url);
  const pedidos = await historial(env, site);
  return json({ ok: true, items: recomendarItems(catalogo, ids, pedidos) });
}

/* ------------------------------------------------------------------ */
/* Crear pedido y pago                                                 */
/* ------------------------------------------------------------------ */

export function nuevoId(fecha = new Date()) {
  const a = ahoraSantiago(fecha).iso.replace(/-/g, "").slice(2);
  const rnd = [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(36).padStart(2, "0")).join("").toUpperCase();
  return `LP${a}${rnd}`;
}

export function pasarela(env) {
  if ((env.PASARELA || "getnet") === "webpay") {
    const prod = env.TBK_ENV === "produccion";
    return { nombre: "webpay", prod, listo: !prod || !!(env.TBK_COMMERCE_CODE && env.TBK_API_KEY) };
  }
  const prod = env.GETNET_ENV === "produccion";
  return { nombre: "getnet", prod, listo: !!(env.GETNET_LOGIN && env.GETNET_SECRET), host: GETNET_HOSTS[prod ? "produccion" : "test"] };
}

/* ---------- Getnet Web Checkout ---------- */

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
async function sha(alg, texto) { return crypto.subtle.digest(alg, new TextEncoder().encode(texto)); }
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

// Autenticación Web Checkout: tranKey = Base64(SHA-256(nonce + seed + secretKey)); el nonce viaja en Base64.
export async function authGetnet(env, ahora = new Date()) {
  const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const seed = ahora.toISOString();
  const tranKey = b64(await sha("SHA-256", nonce + seed + env.GETNET_SECRET));
  return { login: env.GETNET_LOGIN, tranKey, nonce: btoa(nonce), seed };
}
// Getnet no acepta estos caracteres en los textos
const textoGetnet = (s, max) => String(s || "").replace(/[\[\]{}|"'\\*=~¡!]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

async function iniciarGetnet(request, env, ctx, url, q, pedido, resumen) {
  const pas = pasarela(env), id = pedido.id, c = pedido.cliente;
  const nombre = textoGetnet(c.nombre, 60).split(" ");
  const retorno = `${url.origin}/api/getnet/retorno?ref=${id}&lang=${pedido.lang}`;
  const sesion = {
    locale: GETNET_LOCALE[pedido.lang] || "es_CL",
    buyer: { name: nombre[0] || "Cliente", surname: nombre.slice(1).join(" ") || "-", email: c.email, mobile: c.telefono.replace(/[^\d+]/g, "") },
    payment: { reference: id, description: textoGetnet(`Pedido ${id} La Pasarela`, 100), amount: { currency: "CLP", total: q.total } },
    expiration: new Date(Date.now() + 20 * 60e3).toISOString(),
    returnUrl: retorno,
    cancelUrl: retorno + "&cancelado=1",
    ipAddress: request.headers.get("CF-Connecting-IP") || "127.0.0.1",
    userAgent: (request.headers.get("User-Agent") || "La Pasarela").slice(0, 250),
    auth: await authGetnet(env),
  };
  const r = await fetch(pas.host + "/api/session/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sesion) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.processUrl || !data.requestId) {
    console.error("getnet session", r.status, JSON.stringify(data && data.status));
    ctx.waitUntil(gas(env, q.site, { tipo: "pedido_estado", id, estado: "pago_rechazado" }).catch(() => {}));
    return json({ ok: false, error: "pago_no_disponible" });
  }
  // La cookie guarda qué sesión de Getnet corresponde al pedido, para consultarla a la vuelta
  const res = json({ ok: true, pago: "tarjeta", pasarela: "getnet", ...resumen, url: data.processUrl });
  res.headers.append("Set-Cookie", `lp_pago=${id}.${data.requestId}; Path=/api/getnet; Max-Age=3600; HttpOnly; Secure; SameSite=Lax`);
  return res;
}

async function consultarGetnet(env, requestId) {
  const pas = pasarela(env);
  const r = await fetch(`${pas.host}/api/session/${encodeURIComponent(requestId)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auth: await authGetnet(env) }),
  });
  return r.json().catch(() => ({}));
}

// Consulta la sesión en Getnet y deja el estado en la planilla. Devuelve "pagado", "rechazado" o "pendiente".
async function confirmarGetnet(env, site, ref, requestId, cancelado) {
  const d = await consultarGetnet(env, requestId);
  const st = d && d.status && d.status.status;
  const reqRef = d && d.request && d.request.payment && d.request.payment.reference;
  if (!st || String(reqRef) !== String(ref)) { console.error("getnet consulta", requestId, JSON.stringify(d && d.status)); return "pendiente"; }
  if (st === "APPROVED") {
    const pg = (d.payment || []).find((x) => x.status && x.status.status === "APPROVED") || (d.payment || [])[0] || {};
    const datos = { autorizacion: pg.authorization || "", tipo_pago: pg.paymentMethodName || pg.franchise || "Getnet", tarjeta: "", recibo: pg.receipt || "" };
    for (let i = 0; i < 2; i++) { try { await gas(env, site, { tipo: "pedido_estado", id: ref, estado: "pagado", datos }); break; } catch (e) { console.error("pedido_estado", ref, e.message); } }
    return "pagado";
  }
  if (st === "REJECTED") {
    await gas(env, site, { tipo: "pedido_estado", id: ref, estado: cancelado ? "pago_anulado" : "pago_rechazado" }).catch(() => {});
    return "rechazado";
  }
  return "pendiente"; // PENDING: Getnet avisará por notificación cuando termine
}

async function retornoGetnet(request, env, url) {
  const ref = url.searchParams.get("ref") || "";
  const lang = url.searchParams.get("lang");
  const cancelado = url.searchParams.get("cancelado") === "1";
  const cookie = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)lp_pago=([^;]+)/);
  const [cRef, requestId] = cookie ? cookie[1].split(".") : [];
  if (!/^LP[0-9A-Z]{6,24}$/.test(ref) || cRef !== ref || !requestId) return volver(url, lang, ref || null, cancelado ? "anulado" : "pendiente");
  const { site } = await leerContenido(env, url);
  const estado = await confirmarGetnet(env, site, ref, requestId, cancelado);
  const res = volver(url, lang, ref, estado === "rechazado" && cancelado ? "anulado" : estado);
  const out = new Response(null, res);
  out.headers.append("Set-Cookie", "lp_pago=; Path=/api/getnet; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
  return out;
}

// Notificación de Getnet: firma = SHA-1(requestId + status + date + secretKey)
async function notificacionGetnet(request, env, url) {
  const b = await request.json().catch(() => ({}));
  const st = (b && b.status) || {};
  const firma = hex(await sha("SHA-1", `${b.requestId}${st.status}${st.date}${env.GETNET_SECRET || ""}`));
  if (!env.GETNET_SECRET || !b.signature || firma !== String(b.signature).toLowerCase()) return json({ ok: false, error: "firma_invalida" }, 401);
  const { site } = await leerContenido(env, url);
  const estado = await confirmarGetnet(env, site, b.reference, b.requestId, false);
  return json({ ok: true, estado });
}

function credencialesTbk(env) {
  const prod = env.TBK_ENV === "produccion";
  return {
    prod,
    host: TBK_HOSTS[prod ? "produccion" : "integracion"],
    headers: {
      "Tbk-Api-Key-Id": prod ? env.TBK_COMMERCE_CODE : TBK_TEST.code,
      "Tbk-Api-Key-Secret": prod ? env.TBK_API_KEY : TBK_TEST.key,
      "Content-Type": "application/json",
    },
  };
}

async function crearPedido(request, env, ctx, url) {
  const body = await request.json().catch(() => ({}));
  if (body.empresa) return json({ ok: false, error: "datos_invalidos" }); // trampa anti-spam
  const c = body.cliente || {};
  const cliente = {
    nombre: String(c.nombre || "").trim().slice(0, 80),
    telefono: String(c.telefono || "").trim().slice(0, 30),
    email: String(c.email || "").trim().slice(0, 120),
  };
  if (cliente.nombre.length < 2 || cliente.telefono.replace(/\D/g, "").length < 8 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.email)) {
    return json({ ok: false, error: "datos_invalidos" });
  }
  const lang = ["es", "en", "pt"].includes(body.lang) ? body.lang : "es";

  const q = await calcular(env, url, body);
  if (!q.ok) return json({ ok: false, error: q.error, minimo: q.minimo });

  const banco = q.site.banco || {};
  const transferenciaDisponible = q.cfg.pagoTransferencia && !!banco.numero;
  let pago = body.pago === "transferencia" ? "transferencia" : "tarjeta";
  if (pago === "transferencia" && !transferenciaDisponible) return json({ ok: false, error: "pago_no_disponible" });
  if (pago === "tarjeta" && !q.cfg.pagoTarjeta) return json({ ok: false, error: "pago_no_disponible" });
  const pas = pasarela(env);
  if (pago === "tarjeta" && !pas.listo) return json({ ok: false, error: "pago_no_disponible" });

  const id = nuevoId();
  const pedido = {
    id, estado: pago === "tarjeta" ? "pendiente_pago" : "pendiente_transferencia", pago, tipo: q.tipo,
    fecha: q.horario.fecha, hora: q.horario.hora, modo: q.horario.modo,
    cliente, direccion: q.direccion || "", comuna: q.comuna || "",
    detalle: String((body.entrega && body.entrega.detalle) || "").trim().slice(0, 200),
    notas: String(body.notas || "").trim().slice(0, 300),
    items: q.lineas.map((l) => ({ id: l.id, nombre: l.nombre, qty: l.qty, precio: l.precio, op: l.op })),
    subtotal: q.subtotal, envio: q.envio, total: q.total, km: q.km, punta: q.punta, lang,
    prueba: pago === "tarjeta" && !pas.prod,
    banco: pago === "transferencia" ? banco : undefined,
  };

  try {
    await gas(env, q.site, { tipo: "pedido_crear", pedido });
  } catch (e) {
    console.error("pedido_crear", e.message);
    return json({ ok: false, error: e.message === "pedidos_no_configurado" ? "pedidos_no_configurado" : "server" });
  }

  const resumen = { pedido: id, tipo: q.tipo, fecha: q.horario.fecha, hora: q.horario.hora, total: q.total };
  if (pago === "transferencia") return json({ ok: true, pago: "transferencia", ...resumen, banco });

  if (pas.nombre === "getnet") return await iniciarGetnet(request, env, ctx, url, q, pedido, resumen);
  return await iniciarWebpay(env, ctx, url, q, pedido, resumen);
}

/* ---------- Webpay Plus (alternativa) ---------- */

async function iniciarWebpay(env, ctx, url, q, pedido, resumen) {
  const tbk = credencialesTbk(env), id = pedido.id;
  const r = await fetch(tbk.host + TBK_PATH, {
    method: "POST", headers: tbk.headers,
    body: JSON.stringify({ buy_order: id, session_id: `${pedido.lang}|${q.total}`, amount: q.total, return_url: `${url.origin}/api/webpay/retorno` }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.token) {
    console.error("webpay create", r.status, JSON.stringify(data));
    ctx.waitUntil(gas(env, q.site, { tipo: "pedido_estado", id, estado: "pago_rechazado" }).catch(() => {}));
    return json({ ok: false, error: "pago_no_disponible" });
  }
  return json({ ok: true, pago: "tarjeta", pasarela: "webpay", ...resumen, url: data.url, token: data.token });
}

async function retornoWebpay(request, env, url) {
  let params = url.searchParams;
  if (request.method === "POST") {
    const form = await request.formData().catch(() => null);
    if (form) params = new URLSearchParams([...form.entries()].map(([k, v]) => [k, String(v)]));
  }
  const tokenWs = params.get("token_ws");
  const orden = params.get("TBK_ORDEN_COMPRA");
  const sesion = params.get("TBK_ID_SESION") || "";
  const { site } = await leerContenido(env, url);

  // El cliente anuló el pago o se agotó el tiempo en Webpay
  if (!tokenWs) {
    if (orden) await gas(env, site, { tipo: "pedido_estado", id: orden, estado: "pago_anulado" }).catch(() => {});
    return volver(url, sesion.split("|")[0], orden, "anulado");
  }

  const tbk = credencialesTbk(env);
  const r = await fetch(`${tbk.host}${TBK_PATH}/${encodeURIComponent(tokenWs)}`, { method: "PUT", headers: tbk.headers });
  const d = await r.json().catch(() => ({}));
  const [lang, totalSesion] = String(d.session_id || "").split("|");
  const aprobado = r.ok && d.response_code === 0 && d.status === "AUTHORIZED" && Number(d.amount) === Number(totalSesion);

  if (!d.buy_order) return volver(url, lang, null, "rechazado");
  const estado = aprobado ? "pagado" : "pago_rechazado";
  const datos = aprobado ? { autorizacion: d.authorization_code || "", tarjeta: (d.card_detail && d.card_detail.card_number) || "", tipo_pago: d.payment_type_code || "" } : {};
  for (let intento = 0; intento < 2; intento++) {
    try { await gas(env, site, { tipo: "pedido_estado", id: d.buy_order, estado, datos }); break; }
    catch (e) { console.error("pedido_estado", d.buy_order, estado, e.message); }
  }
  return volver(url, lang, d.buy_order, aprobado ? "pagado" : "rechazado");
}

function volver(url, lang, id, estado) {
  const base = lang === "en" || lang === "pt" ? `/${lang}/` : "/";
  const q = new URLSearchParams({ pedido_estado: estado });
  if (id) q.set("pedido", id);
  return Response.redirect(`${url.origin}${base}?${q}#menu`, 303);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
