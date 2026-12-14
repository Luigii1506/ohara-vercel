/*
 * Ohara Live — chat del Seller Hub (seller.palmstreet.com/seller/message/…).
 *
 * El panel de Ohara («Por confirmar» → Mandar link) abre el chat del comprador
 * (?user_id=…) y aquí se DEJA ESCRITO el mensaje con su link de envío.
 * NUNCA se envía: en esta caja Enter = enviar, y aquí no se simula ninguna
 * tecla ni clic. El dueño lo revisa y presiona Enter.
 *
 * Candados:
 *  - Solo toma el mensaje pendiente si es para el user_id con el que se abrió
 *    esta pestaña (y si tiene menos de 3 min).
 *  - Espera a que el encabezado del chat muestre a ese @usuario; si no, no escribe.
 *  - Si la caja ya tiene texto, no lo pisa.
 */
(() => {
  if (window.__oharaPsMessage) return;
  window.__oharaPsMessage = true;

  // Se lee al cargar: la página luego cambia la URL a ?channel_id=…
  const userId = new URLSearchParams(location.search).get("user_id");
  if (!userId || !/^[A-Za-z0-9_-]{1,80}$/.test(userId)) return;

  const banner = (text, tone) => {
    const show = () => {
      const old = document.getElementById("ohara-ps-banner");
      if (old) old.remove();
      const el = document.createElement("div");
      el.id = "ohara-ps-banner";
      el.textContent = text;
      Object.assign(el.style, {
        position: "fixed",
        right: "16px",
        bottom: "120px",
        zIndex: "2147483647",
        maxWidth: "360px",
        padding: "12px 14px",
        borderRadius: "14px",
        font: "600 13px/1.4 system-ui, sans-serif",
        color: "#fff",
        background: tone === "ok" ? "#15803d" : "#b45309",
        boxShadow: "0 10px 30px rgba(0,0,0,.25)",
        cursor: "pointer",
      });
      el.title = "Clic para cerrar";
      el.addEventListener("click", () => el.remove());
      document.body.appendChild(el);
      if (tone === "ok") setTimeout(() => el.remove(), 15000);
    };
    if (document.body) show();
    else document.addEventListener("DOMContentLoaded", show);
  };

  const wait = (check, timeoutMs) =>
    new Promise((resolve) => {
      const started = Date.now();
      const tick = () => {
        const found = check();
        if (found) return resolve(found);
        if (Date.now() - started > timeoutMs) return resolve(null);
        setTimeout(tick, 400);
      };
      tick();
    });

  const norm = (s) => String(s || "").replace(/^@+/, "").trim().toLowerCase();

  chrome.runtime.sendMessage({ type: "ps_message_take", userId }, async (pending) => {
    if (chrome.runtime.lastError || !pending || !pending.text) return;

    const textarea = await wait(() => document.querySelector("textarea"), 30000);
    if (!textarea) {
      banner("Ohara: no encontré la caja del mensaje. Usa «Copiar mensaje» en el panel.", "warn");
      return;
    }
    // ¿Es el chat correcto? El encabezado muestra "@usuario (Nombre)".
    const who = norm(pending.username);
    const header = who
      ? await wait(() => {
          const text = (document.body && document.body.innerText) || "";
          return text.toLowerCase().includes(`@${who}`) ? true : null;
        }, 20000)
      : true;
    if (!header) {
      banner(`Ohara: no pude confirmar que este es el chat de @${pending.username}. No escribí nada: usa «Copiar mensaje».`, "warn");
      return;
    }
    if (textarea.value && textarea.value.trim()) {
      banner("Ohara: la caja ya tenía texto; no lo toqué. Usa «Copiar mensaje» en el panel.", "warn");
      return;
    }
    // Setter nativo + evento input: React toma el valor como si se hubiera escrito.
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    setter.call(textarea, pending.text);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.focus();
    banner(`Mensaje listo para @${pending.username}. Revísalo y presiona Enter para enviarlo (Ohara no lo envía solo).`, "ok");
  });
})();
