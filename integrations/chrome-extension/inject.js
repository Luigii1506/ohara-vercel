/*
 * Ohara Live — se ejecuta en el MUNDO DE LA PÁGINA (world: MAIN) de
 * seller.palmstreet.com, antes que su código.
 *
 * Solo LEE; no envía nada a Palmstreet ni toca la sesión:
 *  1. Los mensajes que llegan por el WebSocket (wss://wss.palmstreet.com).
 *     Truco: intercepta el getter de MessageEvent.data en vez de envolver
 *     `new WebSocket`, así ve también sockets abiertos antes de cargar.
 *  2. La respuesta del resumen de ventas del live que la propia página pide
 *     (/folia/ledger/live/summary/…) — para conciliar órdenes en Ohara.
 *
 * Todo se pasa a content.js con window.postMessage.
 */
(() => {
  // Guard por versión: si se actualiza la extensión con la pestaña abierta, la
  // versión nueva se engancha igual (los frames repetidos se descartan en el
  // service worker).
  if (window.__oharaLiveInjectedV2) return;
  window.__oharaLiveInjectedV2 = true;

  const SOURCE = "ohara-live";
  const WS_HOST = "wss.palmstreet.com";
  const MAX_LEN = 64000;
  const SUMMARY_RE = /\/folia\/ledger\/live\/summary\//;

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

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    try {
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
})();
