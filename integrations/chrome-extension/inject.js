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
 * Todo se pasa a content.js con window.postMessage.
 */
(() => {
  // Guard por versión: si se actualiza la extensión con la pestaña abierta, la
  // versión nueva se engancha igual (los frames repetidos se descartan en el
  // service worker).
  if (window.__oharaLiveInjectedV3) return;
  window.__oharaLiveInjectedV3 = true;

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
        if (first) syncOrdersSoon(5000);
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

  // Chrome frena los timers de pestañas en segundo plano a ~1/min: suficiente.
  setInterval(() => {
    if (Date.now() - lastSyncAt >= ORDERS_EVERY_MS) syncOrders();
  }, 30000);
})();
