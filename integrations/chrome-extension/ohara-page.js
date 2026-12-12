/*
 * Ohara Live — en las páginas /admin de Ohara.
 *
 * Puente con el panel de Envíos: marca <html data-ohara-ext="versión"> para que
 * el panel sepa que la extensión está, y pasa "Generar guía" al service worker
 * (que abre J&T). Los datos van por mensajes, nunca en la URL.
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
    if (!data || data.source !== "ohara-page" || data.type !== "jt_fill" || !data.payload) return;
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
