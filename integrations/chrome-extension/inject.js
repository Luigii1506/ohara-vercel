/*
 * Ohara Live — se ejecuta en el MUNDO DE LA PÁGINA (world: MAIN) de
 * seller.palmstreet.com, antes que su código.
 *
 * Solo LEE; nunca cambia nada en Palmstreet:
 *  1. Los mensajes que llegan por el WebSocket (wss://wss.palmstreet.com).
 *     Truco: intercepta el getter de MessageEvent.data en vez de envolver
 *     `new WebSocket`, así ve también sockets abiertos antes de cargar.
 *  2. La respuesta del resumen de ventas del live que la propia página pide
 *     (/folia/ledger/live/summary/…) — para conciliar órdenes en Ohara.
 *  3. La lista de órdenes del live (GET /live/{id}/orders/merchant, la misma
 *     que muestra la pestaña "Sold"), cada ~2 min, con la sesión que la página
 *     ya tiene. Así se recuperan compras que el aviso en vivo no trajo
 *     (pestaña cerrada, sin internet) y se ven cancelaciones/reembolsos.
 *     El token de la sesión se queda AQUÍ (memoria de la página): a Ohara solo
 *     va la orden saneada — sin dirección, tarjeta, correo ni ids de pago.
 *
 *  4. Las repeticiones: el link del video (playback_url de
 *     /live/liveshows/{id}/summary/v2) de cada live pasado, en cualquier página
 *     del portal. Al abrir el portal repasa la lista de lives pasados (máx. 1
 *     vez cada 6 h) y pide el resumen de los que aún no mandó. Solo sale el
 *     link del video, el nombre y las horas del live.
 *
 *  5. El stock de los productos de la tienda (la lista de Listings:
 *     POST /shop/product_groups/seller_index, la misma que pide esa página),
 *     cada ~3 min en cualquier página del portal. Solo sale id, nombre,
 *     cantidad, disponibilidad y precio de cada producto: Ohara avisa si la
 *     cantidad del producto del mystery no cuadra con las cartas del pool.
 *
 *  6. Las direcciones de «Ready to ship» (Shipping orders: POST
 *     /oms/order/bundle/users/summary, la misma que pide esa página), cada
 *     ~10 min en cualquier página del portal. Solo sale usuario, nombre de
 *     quien recibe, calle, línea 2, ciudad, estado, C.P., país y cuántas
 *     órdenes esperan: Ohara arma el link /envio para que el comprador confirme
 *     y agregue su teléfono. Nada de pagos, notas ni ids de orden.
 *
 *  7. El export de órdenes (Orders → Export: POST /oms/order/bundle/exportOrders,
 *     el mismo botón del Seller Hub), cada ~6 h en cualquier página del portal:
 *     la primera vez todo el historial y luego los últimos 45 días. Palmstreet
 *     regresa un link firmado al .xlsx; a Ohara solo sale ESE link (el servidor
 *     lo baja): es lo único que trae el teléfono del comprador y el historial
 *     completo. Nada de la sesión sale de aquí.
 *
 *  8. Los números de cada live (el mismo /live/liveshows/{id}/summary/v2 del
 *     punto 4: «Show performance» y «Show earnings»): vistas, pico de
 *     espectadores, seguidores nuevos, comentarios, likes, compradores,
 *     comisiones y neto. Solo números (nada de nombres ni ids de personas).
 *     La primera vez todos los lives; después, los de los últimos 3 días
 *     se vuelven a leer (cancelaciones) en cada repaso.
 *
 *  9. El historial del saldo (Earnings → Payout: POST
 *     /folia/sfs/balance/list/completed, la misma que pide esa página), cada
 *     ~6 h: por movimiento solo id, monto, tipo, descripción, fecha y número de
 *     orden. Nada de cuentas de banco, direcciones ni datos del comprador.
 *
 * Todo se pasa a content.js con window.postMessage.
 */
(() => {
  // Guard por versión: si se actualiza la extensión con la pestaña abierta, la
  // versión nueva se engancha igual (los frames repetidos se descartan en el
  // service worker).
  if (window.__oharaLiveInjectedV5) return;
  window.__oharaLiveInjectedV5 = true;

  const SOURCE = "ohara-live";
  const WS_HOST = "wss.palmstreet.com";
  const MAX_LEN = 64000;
  const SUMMARY_RE = /\/folia\/ledger\/live\/summary\//;
  const API_HOST_RE = /^https:\/\/api\.plantstory\.app\//;
  const ORDERS_RE = /\/live\/[^/]+\/orders\/merchant/;
  const ORDER_EVENT = "live_checkout_order_created";
  const ORDERS_PAGE = 50;
  const ORDERS_MAX_PAGES = 20;
  const ORDERS_EVERY_MS = 120000;
  const ORDERS_RESEND_MS = 10 * 60000;
  const SHOW_SUMMARY_RE = /\/live\/liveshows\/([A-Za-z0-9_-]{1,120})\/summary\/v2/;
  const PLAYBACK_RE = /https:\/\/media\.palmstreet\.com\/live\/recordings\/v2\/\d{8}\/([A-Za-z0-9_-]{1,120})\/[a-f0-9]{16,64}_\1\.m3u8/;
  const REC_SCAN_EVERY_MS = 6 * 3600000;
  const REC_MAX_AGE_MS = 75 * 86400000;
  const REC_STORE = "oharaRecordings";
  // Repaso de lives pasados (link del video + números). Llave nueva en 0.11.0: el
  // primer repaso tras actualizar corre ya (para traer los números de todos).
  const LIVE_SCAN_AT = "oharaLiveScanAt";
  const STATS_STORE = "oharaShowStats";
  const STATS_REFRESH_MS = 3 * 86400000;

  const liveIdNow = () => {
    if (!location.pathname.includes("/broadcast")) return null;
    const id = new URLSearchParams(location.search).get("live_id");
    return id && /^[A-Za-z0-9_-]{1,120}$/.test(id) ? id : null;
  };

  const post = (message) => {
    try {
      window.postMessage({ source: SOURCE, ...message }, window.location.origin);
    } catch (_) {
      // nunca romper la página
    }
  };

  // ── 1. WebSocket ───────────────────────────────────────────────────────
  const descriptor = Object.getOwnPropertyDescriptor(MessageEvent.prototype, "data");
  if (descriptor && descriptor.get) {
    const originalGet = descriptor.get;
    const seen = new WeakSet();
    Object.defineProperty(MessageEvent.prototype, "data", {
      configurable: true,
      enumerable: descriptor.enumerable,
      get() {
        const value = originalGet.call(this);
        try {
          const target = this.target;
          if (
            !seen.has(this) &&
            target instanceof WebSocket &&
            typeof value === "string" &&
            target.url.includes(WS_HOST)
          ) {
            seen.add(this);
            // Solo eventos socket.io (42…): fuera pings, pongs y acks.
            if (value.startsWith("42") && value.length <= MAX_LEN) {
              post({ type: "ws", t: Date.now(), data: value });
              // Compra nueva: releer la lista para tener número y estado del pago.
              if (value.includes(ORDER_EVENT)) syncOrdersSoon(15000);
            }
          }
        } catch (_) {}
        return value;
      },
    });
  }

  // ── 2. Resumen de ventas (respuesta de la API que la página ya pide) ───
  const forwardSummary = (url, text) => {
    try {
      if (!SUMMARY_RE.test(url) || !text || text.length > MAX_LEN) return;
      const data = JSON.parse(text);
      if (data && typeof data === "object") post({ type: "summary", t: Date.now(), url: String(url).split("?")[0], data });
    } catch (_) {}
  };

  // Headers de la API de Palmstreet (sesión + app). Solo en memoria, aquí.
  let apiBase = null;
  let apiHeaders = null;
  const xhrUrl = new WeakMap();

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try {
      const url = xhrUrl.get(this);
      if (url && API_HOST_RE.test(url)) {
        if (!this.__oharaHeaders) this.__oharaHeaders = {};
        this.__oharaHeaders[name] = String(value);
      }
    } catch (_) {}
    return originalSetHeader.call(this, name, value);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    try {
      const url = xhrUrl.get(this);
      const headers = this.__oharaHeaders;
      if (url && headers && headers.Authorization && API_HOST_RE.test(url)) {
        const first = !apiHeaders;
        apiBase = url.match(API_HOST_RE)[0].replace(/\/$/, "");
        apiHeaders = headers; // siempre el más reciente (el token se renueva)
        if (first) {
          syncOrdersSoon(5000);
          setTimeout(scanRecordings, 8000);
          setTimeout(syncStock, 12000);
        }
        // La página abrió su lista de órdenes: aprovechar para releer.
        if (ORDERS_RE.test(url)) syncOrdersSoon(3000);
      }
    } catch (_) {}
    return originalSend.apply(this, args);
  };

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    try {
      xhrUrl.set(this, String(url));
      this.__oharaHeaders = null;
      if (SHOW_SUMMARY_RE.test(String(url))) {
        this.addEventListener("load", () => {
          try {
            if (this.status === 200 && (this.responseType === "" || this.responseType === "text")) {
              forwardRecording(this.responseText, null);
              forwardShowStats(this.responseText, null, SHOW_SUMMARY_RE.exec(String(url))[1]);
            }
          } catch (_) {}
        });
      }
      if (SUMMARY_RE.test(String(url))) {
        this.addEventListener("load", () => {
          try {
            if (this.status === 200 && (this.responseType === "" || this.responseType === "text")) {
              forwardSummary(String(url), this.responseText);
            }
          } catch (_) {}
        });
      }
    } catch (_) {}
    return originalOpen.call(this, method, url, ...rest);
  };

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const promise = originalFetch.apply(this, args);
    try {
      const url = String((args[0] && args[0].url) || args[0]);
      if (SUMMARY_RE.test(url)) {
        promise
          .then((response) => (response.ok ? response.clone().text() : null))
          .then((text) => text && forwardSummary(url, text))
          .catch(() => {});
      }
    } catch (_) {}
    return promise;
  };

  // ── 3. Lista de órdenes del live ───────────────────────────────────────
  const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const text = (value) => (typeof value === "string" && value ? value : null);

  /** Solo lo necesario; nada de dirección, tarjeta, correo ni pagos. */
  const slimOrder = (order) => {
    if (!order || typeof order !== "object" || !order.order_id) return null;
    const payment = order.payment || {};
    const customer = order.customer_profile || {};
    return {
      orderId: String(order.order_id),
      orderNumber: text(order.order_number),
      status: text(order.status),
      paymentStatus: text(payment.status),
      reason: text(order.reason),
      createdAt: text(order.created_time),
      saleType: text(order.sale_type),
      scenario: text(order.scenario),
      stage: text(order.scenario_stage),
      currency: text(order.currency) || text(payment.currency),
      totalCents: num(payment.price && payment.price.amount),
      customer: {
        userId: text(customer.user_id) || text(order.customer_id),
        name: text(customer.name),
        photoURL: text(customer.photoURL),
      },
      items: (Array.isArray(order.order_items) ? order.order_items : []).map((item) => ({
        productId: text(item.product_id),
        title: text(item.product_title),
        quantity: num(item.quantity),
        priceCents: num(item.price && item.price.amount),
        totalCents: num(item.total_price && item.total_price.amount),
      })),
    };
  };

  const apiGet = (path) =>
    new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        // Métodos originales: esta petición no pasa por nuestros propios ganchos.
        originalOpen.call(xhr, "GET", apiBase + path);
        for (const name of Object.keys(apiHeaders)) originalSetHeader.call(xhr, name, apiHeaders[name]);
        xhr.timeout = 20000;
        xhr.onload = () => {
          try {
            resolve(xhr.status === 200 ? JSON.parse(xhr.responseText) : null);
          } catch (_) {
            resolve(null);
          }
        };
        xhr.onerror = xhr.ontimeout = () => resolve(null);
        originalSend.call(xhr);
      } catch (_) {
        resolve(null);
      }
    });

  let syncing = false;
  let lastSyncAt = 0;
  let lastPosted = "";
  let lastPostedAt = 0;
  let soonTimer = null;

  async function syncOrders() {
    const liveId = liveIdNow();
    if (!liveId || !apiBase || !apiHeaders || syncing) return;
    syncing = true;
    lastSyncAt = Date.now();
    try {
      const byId = new Map();
      let total = null;
      let gmvCents = null;
      let token = null;
      let complete = false;
      for (let page = 0; page < ORDERS_MAX_PAGES; page += 1) {
        const query = new URLSearchParams({ page_size: String(ORDERS_PAGE) });
        if (token) query.set("next_page_token", token);
        const res = await apiGet(`/live/${encodeURIComponent(liveId)}/orders/merchant?${query}`);
        if (!res || !Array.isArray(res.data_list)) return; // error: se reintenta en el siguiente ciclo
        if (page === 0) {
          total = num(res.total_count);
          gmvCents = num(res.gmv_amount);
        }
        for (const order of res.data_list) {
          const slim = slimOrder(order);
          if (slim) byId.set(slim.orderId, slim);
        }
        token = typeof res.next_page_token === "string" && res.next_page_token ? res.next_page_token : null;
        // El token siempre viene: el final es una página incompleta.
        if (res.data_list.length < ORDERS_PAGE || !token || (total !== null && byId.size >= total)) {
          complete = true;
          break;
        }
      }
      if (liveIdNow() !== liveId) return; // cambió de live mientras leía
      const data = { total, gmvCents, complete, orders: Array.from(byId.values()) };
      const key = JSON.stringify(data);
      // Sin cambios: no reenviar (salvo cada 10 min, por si Ohara no lo recibió).
      if (key === lastPosted && Date.now() - lastPostedAt < ORDERS_RESEND_MS) return;
      lastPosted = key;
      lastPostedAt = Date.now();
      post({ type: "orders", t: Date.now(), liveId, data });
    } catch (_) {
    } finally {
      syncing = false;
    }
  }

  function syncOrdersSoon(delay) {
    if (soonTimer) return;
    soonTimer = setTimeout(() => {
      soonTimer = null;
      syncOrders();
    }, delay);
  }

  // ── 4. Repeticiones de lives pasados ────────────────────────────────────
  const recDone = () => {
    try {
      return JSON.parse(localStorage.getItem(REC_STORE) || "{}") || {};
    } catch (_) {
      return {};
    }
  };
  const markDone = (liveId) => {
    try {
      const done = recDone();
      done[liveId] = Date.now();
      // Solo los recientes (las repeticiones caducan ~71 días).
      for (const id of Object.keys(done)) if (Date.now() - done[id] > REC_MAX_AGE_MS) delete done[id];
      localStorage.setItem(REC_STORE, JSON.stringify(done));
    } catch (_) {}
  };

  /** Del texto de un resumen saca SOLO el link del video. */
  function forwardRecording(textBody, show) {
    if (!textBody || textBody.length > 2000000) return false;
    const match = PLAYBACK_RE.exec(textBody);
    if (!match) return false;
    const liveId = match[1];
    if (show && show.live_id && show.live_id !== liveId) return false;
    post({
      type: "recording",
      t: Date.now(),
      liveId,
      url: match[0],
      title: show ? text(show.name) : null,
      startedAt: show ? text(show.actual_start_time) : null,
      endedAt: show ? text(show.actual_end_time) : null,
    });
    markDone(liveId);
    return true;
  }

  // ── 8. Números de cada live (del mismo resumen) ───────────────────────
  const statsDone = () => {
    try {
      return JSON.parse(localStorage.getItem(STATS_STORE) || "{}") || {};
    } catch (_) {
      return {};
    }
  };
  const markStats = (liveId) => {
    try {
      const sent = statsDone();
      sent[liveId] = Date.now();
      localStorage.setItem(STATS_STORE, JSON.stringify(sent));
    } catch (_) {}
  };
  const STAT_KEYS = [
    "order_count", "buyer_count", "first_time_buyer_count", "cancel_count", "listing_count", "listing_count_unique",
    "live_duration", "subscriber_count", "push_send_count", "total_viewer_count", "new_follower_count",
    "comment_user_count", "comment_count", "heart_hit_count", "max_concurrent_viewer_count", "share_count",
    "unsold_listings_count",
  ];
  const MONEY_KEYS = [
    "total_sales", "item_sales", "shipping_fee", "seller_coupon", "live_selling_fee", "live_selling_fee_rate",
    "selling_fee_deduction", "third_party_processing_fee", "cash_back", "net_earnings", "tax", "platform_subsides",
    "aov", "gmv_per_hour",
  ];
  /** Número que puede venir como texto ("19187.96"). */
  const numOf = (value) => {
    const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
    return Number.isFinite(n) ? n : null;
  };

  /** Del resumen de un live saca SOLO números (nada de nombres ni ids de personas). */
  function forwardShowStats(textBody, show, urlLiveId) {
    try {
      if (!textBody || textBody.length > 2000000) return false;
      const json = JSON.parse(textBody);
      const d = json && json.data;
      if (!d || typeof d !== "object") return false;
      const liveId = (d.channel_info && d.channel_info.source_id) || urlLiveId;
      if (!liveId || !/^[A-Za-z0-9_-]{1,120}$/.test(liveId)) return false;
      if (show && show.live_id && show.live_id !== liveId) return false;
      const stats = {};
      for (const key of STAT_KEYS) stats[key] = numOf(d[key]);
      const f = d.financial_metrics && typeof d.financial_metrics === "object" ? d.financial_metrics : {};
      const money = {};
      for (const key of MONEY_KEYS) money[key] = numOf(f[key]);
      const tips = f.tips && typeof f.tips === "object" ? f.tips : {};
      money.tips_amount = numOf(tips.total_amount);
      money.tips_count = numOf(tips.total_count);
      post({
        type: "show_stats",
        t: Date.now(),
        liveId,
        title: show ? text(show.name) : d.channel_info ? text(d.channel_info.live_title) : null,
        startedAt: show ? text(show.actual_start_time) : null,
        endedAt: show ? text(show.actual_end_time) : null,
        isLive: d.is_live_on === true,
        stats,
        money,
      });
      markStats(liveId);
      return true;
    } catch (_) {
      return false;
    }
  }

  const apiGetText = (path) =>
    new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        originalOpen.call(xhr, "GET", apiBase + path);
        for (const name of Object.keys(apiHeaders)) originalSetHeader.call(xhr, name, apiHeaders[name]);
        xhr.timeout = 20000;
        xhr.onload = () => resolve(xhr.status === 200 ? xhr.responseText : null);
        xhr.onerror = xhr.ontimeout = () => resolve(null);
        originalSend.call(xhr);
      } catch (_) {
        resolve(null);
      }
    });

  let recScanning = false;
  async function scanRecordings() {
    if (recScanning || !apiBase || !apiHeaders) return;
    try {
      const last = Number(localStorage.getItem(LIVE_SCAN_AT) || 0);
      if (Date.now() - last < REC_SCAN_EVERY_MS) return;
    } catch (_) {}
    recScanning = true;
    try {
      const done = recDone();
      const statsSent = statsDone();
      const shows = [];
      for (let page = 0; page < 5; page += 1) {
        const query = new URLSearchParams({ group: "past", query: "", page_index: String(page), page_size: "20" });
        const res = await apiGet(`/live/seller-hub/liveshows?${query}`);
        if (!res || !Array.isArray(res.data_list)) return; // se reintenta la próxima vez
        let old = false;
        for (const show of res.data_list) {
          const end = Date.parse(show && (show.actual_end_time || show.actual_start_time));
          if (!show || !show.live_id || !end) continue;
          if (Date.now() - end > REC_MAX_AGE_MS) {
            old = true;
            continue;
          }
          // Video que falta, números que faltan o live reciente (puede haber cancelaciones).
          if (!done[show.live_id] || !statsSent[show.live_id] || Date.now() - end < STATS_REFRESH_MS) shows.push(show);
        }
        if (old || !res.has_more) break;
      }
      for (const show of shows) {
        if (!/^[A-Za-z0-9_-]{1,120}$/.test(show.live_id)) continue;
        const body = await apiGetText(`/live/liveshows/${encodeURIComponent(show.live_id)}/summary/v2`);
        if (body && !done[show.live_id]) forwardRecording(body, show);
        if (body) forwardShowStats(body, show, show.live_id);
        await new Promise((r) => setTimeout(r, 1500)); // sin prisa: no saturar su API
      }
      localStorage.setItem(LIVE_SCAN_AT, String(Date.now()));
    } catch (_) {
    } finally {
      recScanning = false;
    }
  }

  // ── 5. Stock de los productos (Listings) ───────────────────────────────
  const STOCK_EVERY_MS = 3 * 60000;
  const STOCK_RESEND_MS = 15 * 60000;
  const STOCK_PAGE = 100;
  const STOCK_MAX_PAGES = 10;

  const apiPost = (path, body) =>
    new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        originalOpen.call(xhr, "POST", apiBase + path);
        for (const name of Object.keys(apiHeaders)) {
          if (name.toLowerCase() !== "content-type") originalSetHeader.call(xhr, name, apiHeaders[name]);
        }
        originalSetHeader.call(xhr, "Content-Type", "application/json");
        xhr.timeout = 20000;
        xhr.onload = () => {
          try {
            resolve(xhr.status >= 200 && xhr.status < 300 ? JSON.parse(xhr.responseText) : null);
          } catch (_) {
            resolve(null);
          }
        };
        xhr.onerror = xhr.ontimeout = () => resolve(null);
        originalSend.call(xhr, JSON.stringify(body));
      } catch (_) {
        resolve(null);
      }
    });

  let stockSyncing = false;
  let lastStockAt = 0;
  let lastStockPosted = "";
  let lastStockPostedAt = 0;

  async function syncStock() {
    if (stockSyncing || !apiBase || !apiHeaders) return;
    if (Date.now() - lastStockAt < STOCK_EVERY_MS) return;
    stockSyncing = true;
    lastStockAt = Date.now();
    try {
      const products = [];
      let complete = true;
      for (const visibility of ["public", "private"]) {
        let seen = 0;
        let total = null;
        let done = false;
        for (let page = 1; page <= STOCK_MAX_PAGES; page += 1) {
          const res = await apiPost("/shop/product_groups/seller_index", {
            page_index: page,
            page_size: STOCK_PAGE,
            visibility,
            order_by: "date_desc",
          });
          // Error: no mandar una lectura a medias (se reintenta en el siguiente ciclo).
          if (!res || !Array.isArray(res.data_list)) return;
          if (page === 1) total = num(res.total_count);
          for (const group of res.data_list) {
            if (!group || typeof group !== "object") continue;
            for (const product of Array.isArray(group.products) ? group.products : []) {
              if (!product || !product.product_id || num(product.quantity) === null) continue;
              products.push({
                productId: String(product.product_id),
                groupId: text(group.product_group_id),
                title: text(group.title) || text(product.title),
                quantity: num(product.quantity),
                availability: text(group.availability),
                visibility,
                priceCents: num(product.price_amount),
              });
            }
          }
          seen += res.data_list.length;
          if (res.data_list.length < STOCK_PAGE || (total !== null && seen >= total)) {
            done = true;
            break;
          }
        }
        if (!done) complete = false;
      }
      const data = { complete, products };
      const key = JSON.stringify(data);
      if (key === lastStockPosted && Date.now() - lastStockPostedAt < STOCK_RESEND_MS) return;
      lastStockPosted = key;
      lastStockPostedAt = Date.now();
      post({ type: "stock", t: Date.now(), data });
    } catch (_) {
    } finally {
      stockSyncing = false;
    }
  }

  // ── 6. Direcciones de «Ready to ship» ─────────────────────────────────
  const SHIP_EVERY_MS = 10 * 60000;
  const SHIP_RESEND_MS = 60 * 60000;
  const SHIP_PAGE = 30;
  const SHIP_MAX_PAGES = 30;
  let shipSyncing = false;
  let lastShipAt = 0;
  let lastShipPosted = "";
  let lastShipPostedAt = 0;

  const shipBody = (page) => ({
    page_size: SHIP_PAGE,
    page_index: page,
    shipment_method: "standard",
    shipment_status: "pending",
    payment_status: "",
    order_source: "",
    start_time: null,
    end_time: null,
    include_orders: true, // igual que la página (solo se leen los campos de arriba)
    sort_by: { field: "order_count", order: "desc" },
    key_word: "",
    country_state: null,
    group_by: "address_snapshot",
    live_ids: null,
    purge_ids: null,
    include_free_shipping_order_item: true,
    is_ignore_in_package_order: true,
  });

  async function syncShipping() {
    if (shipSyncing || !apiBase || !apiHeaders) return;
    if (Date.now() - lastShipAt < SHIP_EVERY_MS) return;
    shipSyncing = true;
    lastShipAt = Date.now();
    try {
      const buyers = [];
      let complete = false;
      for (let page = 1; page <= SHIP_MAX_PAGES; page += 1) {
        const res = await apiPost("/oms/order/bundle/users/summary", shipBody(page));
        const data = res && res.data;
        // Error: no mandar una lectura a medias (se reintenta en el siguiente ciclo).
        if (!data || !Array.isArray(data.list)) return;
        for (const row of data.list) {
          const user = row && row.user;
          const addr = row && row.shipping_to_address;
          if (!user || !addr || !text(addr.address_line1) || !text(addr.zip_code)) continue;
          const name = addr.recipient_name || user.recipient_name || {};
          buyers.push({
            userId: text(user.user_id),
            username: text(user.name),
            firstName: text(name.first_name),
            lastName: text(name.last_name),
            line1: text(addr.address_line1),
            line2: text(addr.address_line2),
            city: text(addr.city),
            state: text(addr.state),
            postalCode: text(addr.zip_code),
            country: text(addr.country),
            orderCount: num(row.order_count),
            oldestOrderAt: text(row.oldest_order_date),
          });
        }
        const totalPages = num(data.total_page);
        if (data.list.length < SHIP_PAGE || (totalPages !== null && page >= totalPages)) {
          complete = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 800)); // sin prisa: no saturar su API
      }
      const payload = { complete, buyers };
      const key = JSON.stringify(payload);
      if (key === lastShipPosted && Date.now() - lastShipPostedAt < SHIP_RESEND_MS) return;
      lastShipPosted = key;
      lastShipPostedAt = Date.now();
      post({ type: "shipping", t: Date.now(), data: payload });
    } catch (_) {
    } finally {
      shipSyncing = false;
    }
  }

  // ── 7. Export de órdenes (teléfonos + historial) ──────────────────────
  const EXPORT_EVERY_MS = 6 * 3600000;
  const EXPORT_DAYS = 45;
  const EXPORT_STORE = "oharaOrderExport";
  const EXPORT_URL_RE = /^https:\/\/storage\.googleapis\.com\/export-signed-file\/seller_hub\/orders\/[A-Za-z0-9_-]{1,120}\.xlsx\?[^\s#]{1,4000}$/;
  let exporting = false;

  const exportState = () => {
    try {
      return JSON.parse(localStorage.getItem(EXPORT_STORE) || "{}") || {};
    } catch (_) {
      return {};
    }
  };

  async function syncOrderExport() {
    if (exporting || !apiBase || !apiHeaders) return;
    const state = exportState();
    if (Date.now() - (Number(state.at) || 0) < EXPORT_EVERY_MS) return;
    exporting = true;
    try {
      // Marca antes de pedir: aunque falle, no se vuelve a pedir en cada ciclo (otra pestaña igual).
      localStorage.setItem(EXPORT_STORE, JSON.stringify({ ...state, at: Date.now() }));
      const end = Date.now();
      // La primera vez, todo el historial (la tienda abrió en 2026); después, los últimos 45 días.
      const start = state.full ? end - EXPORT_DAYS * 86400000 : Date.UTC(2025, 0, 1);
      const res = await apiPost("/oms/order/bundle/exportOrders", { start_time: start, end_time: end, include_customer: true });
      const url = res && res.status === "success" && typeof res.data === "string" ? res.data : null;
      if (!url || !EXPORT_URL_RE.test(url)) return;
      post({ type: "order_export", t: Date.now(), url, full: !state.full });
      localStorage.setItem(EXPORT_STORE, JSON.stringify({ at: Date.now(), full: true }));
    } catch (_) {
    } finally {
      exporting = false;
    }
  }

  // ── 9. Historial del saldo (Earnings → Payout) ────────────────────────
  const BAL_EVERY_MS = 6 * 3600000;
  const BAL_DAYS = 60;
  const BAL_PAGE = 20;
  const BAL_MAX_PAGES = 150;
  const BAL_STORE = "oharaBalance";
  let balSyncing = false;

  const balState = () => {
    try {
      return JSON.parse(localStorage.getItem(BAL_STORE) || "{}") || {};
    } catch (_) {
      return {};
    }
  };
  const short = (value, max) => (typeof value === "string" && value ? value.slice(0, max) : null);

  /** Un movimiento del saldo: solo id, monto, tipo, descripción, fecha y número de orden. */
  const balanceRow = (rec) => {
    if (!rec || typeof rec !== "object" || typeof rec.id !== "string") return null;
    return {
      id: rec.id.slice(0, 80),
      amount: numOf(rec.amount),
      currency: short(rec.currency, 8),
      source: short(rec.source, 40),
      direction: short(rec.direction, 20),
      description: short(rec.description, 200),
      createdAt: short(rec.created_at, 40),
      orderNumber: rec.order && typeof rec.order === "object" ? short(rec.order.order_number, 40) : null,
      payout: Boolean(rec.payout_id),
      refund: Boolean(rec.refund_id),
      tip: Boolean(rec.tip_order_id),
    };
  };

  async function syncBalance() {
    if (balSyncing || !apiBase || !apiHeaders) return;
    const state = balState();
    if (Date.now() - (Number(state.at) || 0) < BAL_EVERY_MS) return;
    balSyncing = true;
    try {
      // Marca antes de pedir: aunque falle, no se repite en cada ciclo.
      localStorage.setItem(BAL_STORE, JSON.stringify({ ...state, at: Date.now() }));
      const end = Date.now();
      // La primera vez, todo; después, los últimos 60 días (lo pendiente se completa después).
      const start = state.full ? end - BAL_DAYS * 86400000 : Date.UTC(2025, 0, 1);
      const rows = [];
      let complete = false;
      for (let page = 1; page <= BAL_MAX_PAGES; page += 1) {
        const res = await apiPost("/folia/sfs/balance/list/completed", { page, page_size: BAL_PAGE, start, end, live_ids: [] });
        const list = res && Array.isArray(res.data) ? res.data : null;
        if (!list) return; // se reintenta en el siguiente repaso
        for (const rec of list) {
          const row = balanceRow(rec);
          if (row) rows.push(row);
        }
        if (list.length < BAL_PAGE) {
          complete = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 700)); // sin prisa: no saturar su API
      }
      if (!rows.length) return;
      post({ type: "balance", t: Date.now(), data: { rows, complete, start, end } });
      localStorage.setItem(BAL_STORE, JSON.stringify({ at: Date.now(), full: state.full || complete }));
    } catch (_) {
    } finally {
      balSyncing = false;
    }
  }

  // Chrome frena los timers de pestañas en segundo plano a ~1/min: suficiente.
  setInterval(() => {
    if (Date.now() - lastSyncAt >= ORDERS_EVERY_MS) syncOrders();
    scanRecordings(); // se frena sola (1 vez cada 6 h)
    syncStock(); // se frena sola (1 vez cada 3 min)
    syncShipping(); // se frena sola (1 vez cada 10 min)
    syncOrderExport(); // se frena sola (1 vez cada 6 h)
    syncBalance(); // se frena sola (1 vez cada 6 h)
  }, 30000);
})();
