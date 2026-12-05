/*
 * Ohara Live — content script (mundo aislado) en seller.palmstreet.com.
 *
 * - Junta los frames que manda inject.js y cada segundo los envía en lote al
 *   background (que hace el POST a Ohara). Si el envío falla, los conserva y
 *   reintenta (hasta MAX_BUFFER).
 * - Manda un latido cada 15 s aunque no haya chat, para que el panel sepa que
 *   la extensión sigue viva.
 * - Respaldo opcional (apagado por defecto): lee del DOM los avisos
 *   "X purchased “…”" por si algún día el WebSocket cambia.
 *
 * Solo trabaja en la página del broadcast (/seller/broadcast…?live_id=…).
 */
(() => {
  const SOURCE = "ohara-live";
  const FLUSH_MS = 1000;
  const HEARTBEAT_MS = 15000;
  const MAX_BUFFER = 2000;
  const MAX_BATCH = 400;
  const VERSION = chrome.runtime.getManifest().version;

  let buffer = [];
  let sending = false;
  let lastSentAt = 0;
  const stats = { framesSeen: 0, framesSent: 0, sendErrors: 0, domSeen: 0 };

  const liveIdNow = () => {
    if (!location.pathname.includes("/broadcast")) return null;
    return new URLSearchParams(location.search).get("live_id");
  };

  const push = (frame) => {
    if (!liveIdNow()) return;
    buffer.push(frame);
    if (buffer.length > MAX_BUFFER) buffer = buffer.slice(-MAX_BUFFER);
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== SOURCE || msg.type !== "ws" || typeof msg.data !== "string") return;
    stats.framesSeen += 1;
    push({ type: "ws", t: msg.t, data: msg.data });
  });

  async function flush() {
    const liveId = liveIdNow();
    if (sending || !liveId) return;
    const heartbeatDue = Date.now() - lastSentAt > HEARTBEAT_MS;
    if (buffer.length === 0 && !heartbeatDue) return;

    const batch = buffer.slice(0, MAX_BATCH);
    sending = true;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "ingest",
        payload: { platform: "palmstreet", liveId, extVersion: VERSION, frames: batch, stats },
      });
      if (response && response.ok) {
        buffer = buffer.slice(batch.length);
        stats.framesSent += batch.length;
        lastSentAt = Date.now();
      } else {
        stats.sendErrors += 1;
        // Sin configurar / apagada: no acumular para siempre.
        if (response && response.disabled) buffer = [];
        lastSentAt = Date.now(); // no martillar con latidos fallidos
      }
    } catch (_) {
      // El service worker se reinició (extensión recargada): reintento luego.
      stats.sendErrors += 1;
    } finally {
      sending = false;
    }
  }

  setInterval(flush, FLUSH_MS);

  // ── Respaldo DOM (opcional): avisos de compra en pantalla ───────────────
  const PURCHASE_RE = /^\s*(.+?)\s+purchased\s+(?:\d+\s*[x×]\s*)?[“"].+[”"]\s*$/i;
  let observer = null;
  let observingSince = 0;

  function startDomFallback() {
    if (observer || !document.body) return;
    observingSince = Date.now();
    observer = new MutationObserver((mutations) => {
      // Ignora lo que ya estaba pintado al empezar (historial viejo).
      if (Date.now() - observingSince < 3000) return;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
          if (!el || !el.querySelectorAll) continue;
          const candidates = [el, ...el.querySelectorAll("span,div")];
          for (const candidate of candidates) {
            if (candidate.children.length > 0) continue;
            const text = (candidate.textContent || "").trim();
            const match = PURCHASE_RE.exec(text);
            if (match) {
              stats.domSeen += 1;
              push({ type: "dom", t: Date.now(), username: match[1], text });
            }
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopDomFallback() {
    if (observer) observer.disconnect();
    observer = null;
  }

  function applySettings(settings) {
    if (settings && settings.domFallback) {
      if (document.body) startDomFallback();
      else document.addEventListener("DOMContentLoaded", startDomFallback, { once: true });
    } else {
      stopDomFallback();
    }
  }

  chrome.storage.local.get(["domFallback"], applySettings);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.domFallback) applySettings({ domFallback: changes.domFallback.newValue });
  });
})();
