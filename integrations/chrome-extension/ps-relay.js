/*
 * Ohara Live — comentarios de TikTok → chat de Palmstreet (0.13.0; aviso al instante 0.14.0; dueño 2026-12-24).
 *
 * En la página del broadcast del Seller Hub (/seller/broadcast…?live_id=…) pregunta a Ohara cada ~1.5 s qué comentario
 * de TikTok toca y lo ESCRIBE Y ENVÍA en el chat del live desde la cuenta de la tienda («🎵 @usuario: texto»). El dueño
 * lo pidió así (a diferencia de los mensajes a compradores de ps-message.js, que nunca se envían solos). Se prende y
 * apaga en Studio → Live Desk → Efectos → Chat en pantalla → «Pasar los de TikTok a Palmstreet».
 *
 * Candados:
 *  - Si el cuadro del chat ya tiene texto (estás escribiendo tú), no toca nada y espera.
 *  - Si no logra enviarlo, borra lo que escribió y avisa en la página (no deja basura en tu cuadro).
 *  - Dos pestañas o compus no repiten: el servidor aparta cada comentario una sola vez.
 *  - Aprende el cuadro del chat la primera vez que TÚ envías un mensaje con Enter en esta página.
 *
 * Al instante (0.14.0): si Ohara tiene el worker configurado, el background se conecta al canal /relay del worker y
 * cada comentario llega aquí en cuanto TikTok lo manda (`relay_push`); preguntar queda de respaldo.
 *
 * Los timers de una pestaña en segundo plano van lentos: además del reloj, cada frame del chat (inject.js) le da un
 * empujón, y durante el live llegan varios por segundo.
 */
(() => {
  if (window.__oharaPsRelay && window.__oharaPsRelay === chrome.runtime?.id) return;
  window.__oharaPsRelay = chrome.runtime?.id;

  const TICK_MS = 1500; // el servidor manda esperar más si toca freno (2/4/8 s)
  const LEARN_KEY = "psRelayInput";
  let busy = false;
  let nextAt = 0;
  let learned = null;
  let warned = "";

  chrome.storage.local.get(LEARN_KEY, (cfg) => {
    learned = cfg && cfg[LEARN_KEY] ? cfg[LEARN_KEY] : null;
  });

  const liveIdNow = () => {
    if (!location.pathname.includes("/broadcast")) return null;
    const id = new URLSearchParams(location.search).get("live_id");
    return id && /^[A-Za-z0-9_-]{1,120}$/.test(id) ? id : null;
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function banner(text, tone) {
    if (!document.body) return;
    const old = document.getElementById("ohara-relay-banner");
    if (old) old.remove();
    const el = document.createElement("div");
    el.id = "ohara-relay-banner";
    el.textContent = text;
    Object.assign(el.style, {
      position: "fixed",
      right: "16px",
      top: "64px",
      zIndex: "2147483647",
      maxWidth: "340px",
      padding: "10px 14px",
      borderRadius: "12px",
      font: "600 13px/1.4 system-ui, sans-serif",
      color: "#fff",
      background: tone === "ok" ? "#15803d" : "#b45309",
      boxShadow: "0 10px 30px rgba(0,0,0,.25)",
      cursor: "pointer",
    });
    el.title = "Clic para cerrar";
    el.addEventListener("click", () => el.remove());
    document.body.appendChild(el);
    setTimeout(() => el.remove(), tone === "ok" ? 6000 : 20000);
  }

  // ── El cuadro del chat ────────────────────────────────────────────────────
  const visible = (el, minW = 40, minH = 12) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > minW && r.height > minH && getComputedStyle(el).visibility !== "hidden";
  };
  const textOf = (el) => (el.isContentEditable ? el.textContent || "" : el.value || "");
  const describe = (el) => ({
    tag: el.tagName.toLowerCase(),
    editable: el.isContentEditable === true,
    placeholder: (el.getAttribute("placeholder") || el.getAttribute("data-placeholder") || "").slice(0, 80),
    aria: (el.getAttribute("aria-label") || "").slice(0, 80),
  });
  const CHAT_HINT_RE = /(chat|coment|comment|say|message|mensaje|escrib|type|send|enviar)/i;
  const NOT_CHAT_RE = /(search|buscar|price|precio|title|t[ií]tulo|quantity|cantidad)/i;

  function candidates() {
    const list = Array.from(
      document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable="true"], [role="textbox"]')
    ).filter((el) => visible(el) && !el.disabled && !el.readOnly);
    return list;
  }

  function findChatInput() {
    const list = candidates();
    if (learned) {
      const hit = list.find((el) => {
        const d = describe(el);
        return d.tag === learned.tag && d.editable === learned.editable && d.placeholder === learned.placeholder && d.aria === learned.aria;
      });
      if (hit) return hit;
    }
    const scored = list
      .map((el) => {
        const d = describe(el);
        const label = `${d.placeholder} ${d.aria}`;
        let score = 0;
        if (CHAT_HINT_RE.test(label)) score += 3;
        if (NOT_CHAT_RE.test(label)) score -= 5;
        if (d.tag === "textarea" || d.editable) score += 1;
        return { el, score };
      })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length) return scored[0].el;
    return list.length === 1 ? list[0] : null;
  }

  // Aprende el cuadro cuando el dueño envía un mensaje a mano (Enter real, no el nuestro).
  document.addEventListener(
    "keydown",
    (event) => {
      if (!event.isTrusted || event.key !== "Enter" || event.shiftKey || !liveIdNow()) return;
      const el = event.target;
      if (!(el instanceof HTMLElement)) return;
      if (!(el.matches("textarea, input") || el.isContentEditable)) return;
      if (!textOf(el).trim()) return;
      learned = describe(el);
      chrome.storage.local.set({ [LEARN_KEY]: learned });
    },
    true
  );

  function setText(el, text) {
    el.focus({ preventScroll: true });
    if (el.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand("insertText", false, text);
      return;
    }
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function pressEnter(el) {
    for (const type of ["keydown", "keypress", "keyup"]) {
      el.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
  }

  function sendButtonNear(el) {
    let box = el.parentElement;
    for (let depth = 0; box && depth < 5; depth += 1, box = box.parentElement) {
      const buttons = Array.from(box.querySelectorAll('button, [role="button"]')).filter((b) => visible(b, 8, 8) && !b.disabled);
      if (!buttons.length) continue;
      const named = buttons.find((b) => /(send|enviar|submit)/i.test(`${b.getAttribute("aria-label") || ""} ${b.title || ""} ${b.textContent || ""}`));
      if (named) return named;
      const afterInput = buttons.filter((b) => el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      const withIcon = afterInput.find((b) => b.querySelector("svg, img"));
      if (withIcon) return withIcon;
    }
    return null;
  }

  /** Escribe y envía. ok = el cuadro quedó vacío (Palmstreet lo tomó). */
  async function typeAndSend(el, text) {
    setText(el, text);
    await sleep(120);
    pressEnter(el);
    await sleep(450);
    if (!textOf(el).trim()) return true;
    const button = sendButtonNear(el);
    if (button) {
      button.click();
      await sleep(450);
      if (!textOf(el).trim()) return true;
    }
    setText(el, ""); // no dejar nuestro texto en tu cuadro
    return false;
  }

  function ask(liveId) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "relay_take", liveId }, (res) => resolve(chrome.runtime.lastError ? null : res));
      } catch (_) {
        resolve(null);
      }
    });
  }

  /** Escribe un mensaje (uno a la vez). Si estás escribiendo tú, espera hasta 8 s. ok = se envió. */
  let typing = Promise.resolve(true);
  function deliver(message) {
    typing = typing.then(async () => {
      let target = findChatInput();
      const until = Date.now() + 8000;
      while (target && textOf(target).trim() && Date.now() < until) {
        await sleep(300);
        target = findChatInput();
      }
      if (target && textOf(target).trim()) return false; // sigues escribiendo: este se pierde (ya habrá más)
      const sent = target ? await typeAndSend(target, String(message).slice(0, 400)) : false;
      if (!sent) {
        const reason = target
          ? "Ohara: no pude enviar el comentario de TikTok en el chat. Envía tú un mensaje con Enter una vez para que aprenda el cuadro."
          : "Ohara: no encontré el cuadro del chat del live para pasar los comentarios de TikTok.";
        if (warned !== reason) banner(reason, "warn");
        warned = reason;
        return false;
      }
      if (warned) banner("Ohara: ya está pasando los comentarios de TikTok al chat.", "ok");
      warned = "";
      return true;
    });
    return typing;
  }

  // Aviso al instante (0.14.0): el worker manda el comentario → background → aquí.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== "relay_push" || typeof message.message !== "string" || !liveIdNow()) return false;
    deliver(message.message).then((ok) => sendResponse({ ok }));
    return true; // respuesta asíncrona
  });

  // Respaldo: preguntar (si el aviso al instante está conectado, el background contesta sin red).
  async function tick() {
    if (busy || Date.now() < nextAt) return;
    const liveId = liveIdNow();
    if (!liveId || !chrome.runtime?.id) return;
    busy = true;
    try {
      const input = findChatInput();
      // Antes de pedir (pedir aparta los comentarios): con tu texto en el cuadro, esperar.
      if (input && textOf(input).trim()) {
        nextAt = Date.now() + 2000;
        return;
      }
      const res = await ask(liveId);
      if (!res || !res.ok) {
        nextAt = Date.now() + 15000;
        return;
      }
      const data = res.json || {};
      if (!data.enabled) {
        nextAt = Date.now() + (data.waitMs || 30000);
        return;
      }
      if (data.message && !(await deliver(data.message))) {
        nextAt = Date.now() + 10000;
        return;
      }
      nextAt = Date.now() + Math.max(TICK_MS, Number(data.waitMs) || 0);
    } finally {
      busy = false;
    }
  }

  setInterval(tick, 1000);
  // Empujón con cada frame del chat (los timers de una pestaña oculta van lentos).
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "ohara-live") return;
    tick();
  });
})();
