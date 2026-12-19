/*
 * Ohara Live — content script (mundo aislado) en seller.palmstreet.com.
 *
 * Puente entre la página (inject.js) y el service worker (background.js):
 * - Cada frame se reenvía AL MOMENTO (sin timers: Chrome congela los timers de
 *   pestañas en segundo plano hasta 1 vez por minuto). El service worker hace
 *   la cola, los lotes, los reintentos y el latido.
 * - Privacidad: solo pasa lo que pertenece al cuarto del live (roomId /
 *   channel_name = live_id). El socket del vendedor también recibe su inbox.
 * - Si la extensión se actualiza/recarga, este script queda huérfano: lo
 *   detecta y muestra un aviso en la página para recargarla.
 *
 * Chat/órdenes: solo en la página del broadcast (/seller/broadcast…?live_id=…).
 * Repeticiones (link del video de lives pasados), stock de los productos,
 * direcciones y el export de órdenes: en cualquier página del portal.
 */
(() => {
  if (window.__oharaLiveContent && window.__oharaLiveContent === chrome.runtime?.id) return;
  window.__oharaLiveContent = chrome.runtime?.id;

  const SOURCE = "ohara-live";
  const REC_RE = /^https:\/\/media\.palmstreet\.com\/live\/recordings\/v2\/\d{8}\/[A-Za-z0-9_-]{1,120}\/[a-f0-9]{16,64}_[A-Za-z0-9_-]{1,120}\.m3u8$/;
  const EXPORT_URL_RE = /^https:\/\/storage\.googleapis\.com\/export-signed-file\/seller_hub\/orders\/[A-Za-z0-9_-]{1,120}\.xlsx\?[^\s#]{1,4000}$/;
  let orphaned = false;

  const liveIdNow = () => {
    if (!location.pathname.includes("/broadcast")) return null;
    const id = new URLSearchParams(location.search).get("live_id");
    return id && /^[A-Za-z0-9_-]{1,120}$/.test(id) ? id : null;
  };

  /** Cuarto de un frame socket.io `42["Evento", payload]`. */
  const roomOf = (frame) => {
    try {
      const parsed = JSON.parse(frame.slice(2));
      const payload = Array.isArray(parsed) ? parsed[1] : null;
      if (!payload || typeof payload !== "object") return null;
      return payload.roomId || payload.channel_name || payload.channelId || null;
    } catch (_) {
      return null;
    }
  };

  function showOrphanBanner() {
    if (document.getElementById("ohara-live-orphan")) return;
    const banner = document.createElement("div");
    banner.id = "ohara-live-orphan";
    banner.textContent = "Ohara Live se actualizó — recarga esta pestaña para seguir leyendo el chat.";
    banner.style.cssText =
      "position:fixed;z-index:2147483647;left:50%;top:12px;transform:translateX(-50%);" +
      "background:#dc2626;color:#fff;font:600 14px system-ui,sans-serif;padding:10px 16px;" +
      "border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.3);cursor:pointer";
    banner.onclick = () => location.reload();
    (document.body || document.documentElement).appendChild(banner);
  }

  function send(message) {
    if (orphaned) return;
    try {
      if (!chrome.runtime?.id) throw new Error("orphaned");
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch (_) {
      orphaned = true;
      showOrphanBanner();
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== SOURCE) return;
    // Repeticiones: en cualquier página del portal; solo link + horas del live.
    if (msg.type === "recording") {
      if (typeof msg.url !== "string" || !REC_RE.test(msg.url)) return;
      const str = (v) => (typeof v === "string" && v.length < 300 ? v : null);
      send({ type: "recording", url: msg.url, title: str(msg.title), startedAt: str(msg.startedAt), endedAt: str(msg.endedAt) });
      return;
    }
    // Números de cada live (resumen del Seller Hub): solo números, en cualquier página del portal.
    if (msg.type === "show_stats") {
      if (typeof msg.liveId !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(msg.liveId)) return;
      if (!msg.stats || typeof msg.stats !== "object" || !msg.money || typeof msg.money !== "object") return;
      const str = (v) => (typeof v === "string" && v.length < 300 ? v : null);
      const nums = (o) => Object.fromEntries(Object.entries(o).slice(0, 40).map(([k, v]) => [k, typeof v === "number" && Number.isFinite(v) ? v : null]));
      send({
        type: "show_stats",
        liveId: msg.liveId,
        title: str(msg.title),
        startedAt: str(msg.startedAt),
        endedAt: str(msg.endedAt),
        isLive: msg.isLive === true,
        stats: nums(msg.stats),
        money: nums(msg.money),
      });
      return;
    }
    // Historial del saldo (Earnings → Payout): en cualquier página del portal.
    if (msg.type === "balance") {
      const rows = msg.data && Array.isArray(msg.data.rows) ? msg.data.rows : null;
      if (!rows || rows.length > 5000) return;
      send({ type: "balance", data: { rows, complete: msg.data.complete === true, start: msg.data.start, end: msg.data.end } });
      return;
    }
    // Stock de los productos (Listings): en cualquier página del portal.
    if (msg.type === "stock") {
      const products = msg.data && Array.isArray(msg.data.products) ? msg.data.products : null;
      if (!products || products.length > 2000) return;
      send({ type: "stock", data: { complete: msg.data.complete === true, products } });
      return;
    }
    // Direcciones de «Ready to ship»: en cualquier página del portal.
    if (msg.type === "shipping") {
      const buyers = msg.data && Array.isArray(msg.data.buyers) ? msg.data.buyers : null;
      if (!buyers || buyers.length > 2000) return;
      send({ type: "shipping", data: { complete: msg.data.complete === true, buyers } });
      return;
    }
    // Export de órdenes (link firmado del .xlsx): en cualquier página del portal.
    if (msg.type === "order_export") {
      if (typeof msg.url !== "string" || !EXPORT_URL_RE.test(msg.url)) return;
      send({ type: "order_export", url: msg.url, full: msg.full === true });
      return;
    }
    const liveId = liveIdNow();
    if (!liveId) return;

    if (msg.type === "ws" && typeof msg.data === "string") {
      const room = roomOf(msg.data);
      if (room && room !== liveId) return; // inbox / otro cuarto: no sale de aquí
      send({ type: "frame", liveId, t: msg.t, data: msg.data });
    } else if (msg.type === "summary" && msg.data && typeof msg.data === "object") {
      // Solo el resumen de ESTE live.
      if (typeof msg.url === "string" && !msg.url.includes(liveId)) return;
      send({ type: "summary", liveId, t: msg.t, data: msg.data });
    } else if (msg.type === "orders" && msg.data && typeof msg.data === "object") {
      // Solo la lista de ESTE live.
      if (msg.liveId !== liveId || !Array.isArray(msg.data.orders)) return;
      send({ type: "orders", liveId, t: msg.t, data: msg.data });
    }
  });

  // Avisar al service worker que esta pestaña existe (latido inmediato).
  const announce = () => {
    const liveId = liveIdNow();
    if (liveId) send({ type: "hello", liveId });
  };
  announce();
  // Palmstreet es una SPA: si se navega a otro live sin recargar, re-anunciar.
  // (Además el latido del service worker lee la URL de las pestañas cada 30 s.)
  try {
    window.navigation?.addEventListener("navigatesuccess", announce);
  } catch (_) {}
  window.addEventListener("popstate", announce);
})();
