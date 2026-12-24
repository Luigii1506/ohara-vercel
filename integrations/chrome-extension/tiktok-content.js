/*
 * Ohara Live — en el Seller Center de TikTok Shop / LIVE Manager / TikTok Studio, mundo aislado (0.12.0, dueño
 * 2026-12-24). Pasa a background lo que tiktok-hook.js (mundo MAIN) copió y limpió en «modo aprender».
 * (Saber si estás en vivo NO depende de esta página: background le pregunta a TikTok cada minuto.)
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

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data[TAG] !== "capture") return;
    const { host, url, at, data } = event.data;
    if (typeof url !== "string" || typeof host !== "string") return;
    send({ type: "tt_capture", item: { host, url, at, data } });
  });
})();
