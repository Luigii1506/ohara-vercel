/*
 * Ohara Live — en las páginas de TikTok del dueño (Seller Center de TikTok Shop, LIVE Manager, TikTok Studio), mundo
 * aislado (0.12.0, dueño 2026-12-24).
 *
 * 1. Aviso: «esta página está abierta» → Ohara le dice al worker que revise si ya empezó el live de TikTok (así se
 *    conecta al instante, sin esperar su vuelta de 20 min del plan gratis). background lo manda como mucho cada 10 min.
 * 2. Pasa a background lo que tiktok-hook.js (mundo MAIN) copió y limpió en «modo aprender».
 */
(() => {
  const TAG = "__ohara_tiktok__";
  const alive = () => {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  };
  // Al actualizar, background lo vuelve a inyectar: solo se salta si el que ya está sigue vivo.
  if (typeof window.__oharaTikTokRelay === "function" && window.__oharaTikTokRelay()) return;
  window.__oharaTikTokRelay = alive;
  const send = (message) => {
    if (!alive()) return;
    try {
      const result = chrome.runtime.sendMessage(message);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch (_) {}
  };

  const ping = () => {
    if (document.visibilityState === "visible") send({ type: "tt_seen", host: location.hostname });
  };
  ping();
  document.addEventListener("visibilitychange", ping);

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data[TAG] !== "capture") return;
    const { host, url, at, data } = event.data;
    if (typeof url !== "string" || typeof host !== "string") return;
    send({ type: "tt_capture", item: { host, url, at, data } });
  });
})();
