/*
 * Ohara Live — en las páginas /admin y /studio (Ohara Studio, desde la 0.8.0) de Ohara.
 *
 * Puente con el panel de Envíos: marca <html data-ohara-ext="versión"> para que
 * el panel sepa que la extensión está, y pasa "Generar guía" (abre J&T) y
 * "Mandar link" (abre el chat de Palmstreet con el mensaje escrito) al service
 * worker. Los datos van por mensajes, nunca en la URL. 0.9.0: también el Excel
 * de «Pedido múltiple» (jt_batch) y «Revisar J&T ahora» (jt_sync).
 */
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  const mark = () => {
    document.documentElement.dataset.oharaExt = VERSION;
  };
  const announce = () => window.postMessage({ source: "ohara-ext", type: "ready", version: VERSION }, location.origin);
  mark();
  document.addEventListener("DOMContentLoaded", () => {
    mark();
    announce();
  });
  // React puede reescribir <html> al hidratar: volver a marcar un rato.
  let ticks = 0;
  const timer = setInterval(() => {
    mark();
    if (++ticks >= 10) clearInterval(timer);
  }, 1000);

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.source !== "ohara-page") return;
    if (data.type === "ps_message") {
      try {
        chrome.runtime.sendMessage(
          { type: "ps_message", userId: data.userId, username: data.username, text: data.text },
          (res) => {
            const ok = !chrome.runtime.lastError && Boolean(res && res.ok);
            window.postMessage({ source: "ohara-ext", type: "ps_message_ack", requestId: data.requestId, ok }, location.origin);
          }
        );
      } catch (_) {
        window.postMessage({ source: "ohara-ext", type: "ps_message_ack", requestId: data.requestId, ok: false }, location.origin);
      }
      return;
    }
    // 0.9.0: Excel de «Pedido múltiple» y «Revisar J&T ahora».
    if (data.type === "jt_batch" || data.type === "jt_sync") {
      const ack = `${data.type}_ack`;
      const message =
        data.type === "jt_batch" ? { type: "jt_batch", name: data.name, b64: data.b64, count: data.count } : { type: "jt_sync" };
      try {
        chrome.runtime.sendMessage(message, (res) => {
          const ok = !chrome.runtime.lastError && Boolean(res && res.ok);
          window.postMessage({ source: "ohara-ext", type: ack, requestId: data.requestId, ok, result: res || null }, location.origin);
        });
      } catch (_) {
        window.postMessage({ source: "ohara-ext", type: ack, requestId: data.requestId, ok: false }, location.origin);
      }
      return;
    }
    if (data.type !== "jt_fill" || !data.payload) return;
    try {
      chrome.runtime.sendMessage({ type: "jt_fill", payload: data.payload }, (res) => {
        const ok = !chrome.runtime.lastError && Boolean(res && res.ok);
        window.postMessage({ source: "ohara-ext", type: "jt_fill_ack", requestId: data.requestId, ok }, location.origin);
      });
    } catch (_) {
      // Extensión recargada: esta pestaña quedó con el script viejo.
      window.postMessage({ source: "ohara-ext", type: "jt_fill_ack", requestId: data.requestId, ok: false }, location.origin);
    }
  });
})();
