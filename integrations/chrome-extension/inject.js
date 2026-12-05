/*
 * Ohara Live — se ejecuta en el MUNDO DE LA PÁGINA (world: MAIN) de
 * seller.palmstreet.com, antes que su código.
 *
 * Escucha los mensajes que llegan por el WebSocket de Palmstreet
 * (wss://wss.palmstreet.com/socket.io) y se los pasa a content.js con
 * window.postMessage. NO envía nada a Palmstreet ni toca la sesión.
 *
 * Truco: en vez de envolver `new WebSocket` (no ve sockets abiertos antes de
 * cargar), intercepta el getter de MessageEvent.data. Así ve cualquier socket,
 * incluso si la extensión se activó con la página ya abierta.
 */
(() => {
  if (window.__oharaLiveInjected) return;
  window.__oharaLiveInjected = true;

  const SOURCE = "ohara-live";
  const WS_HOST = "wss.palmstreet.com";
  const MAX_LEN = 64000;

  const descriptor = Object.getOwnPropertyDescriptor(MessageEvent.prototype, "data");
  if (!descriptor || !descriptor.get) return;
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
          // Fuera pings/pongs y handshakes de socket.io; solo eventos (42…).
          if (value.startsWith("42") && value.length <= MAX_LEN) {
            window.postMessage({ source: SOURCE, type: "ws", t: Date.now(), data: value }, window.location.origin);
          }
        }
      } catch (_) {
        // Nunca romper la página.
      }
      return value;
    },
  });
})();
