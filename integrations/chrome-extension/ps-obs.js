/*
 * Ohara Live — plegar el cuadro de OBS de la página del live de Palmstreet (0.16.0; dueño 2027-01-01: «ocultar, desocultar o
 * minimizar como acordeón para tener más espacio en mis comentarios»).
 *
 * En /seller/broadcast/obs, arriba del chat está `.live-obs-controls` (título, Connect OBS, Start streaming, ayuda). Aquí se le pone
 * «Ocultar»; plegado queda UN renglón con el título y el estado de OBS (sigue vivo: si se desconecta, se ve), y el chat, que es
 * `flex-1`, crece solo. Un toque lo regresa. Se recuerda.
 *
 * No se quita nada de ellos ni se aprieta ningún botón suyo: solo se esconde con CSS mientras está plegado.
 */
(() => {
  if (window.__oharaPsObs && window.__oharaPsObs === chrome.runtime?.id) return;
  window.__oharaPsObs = chrome.runtime?.id;
  document.getElementById("ohara-obs")?.remove(); // el de una versión anterior, al actualizar el plugin

  const KEY = "psObs";
  const BOX = ".live-obs-controls";
  const MARK = "data-ohara-obs"; // "abierto" | "plegado", en su cuadro
  let folded = false;

  const pageSheet = new CSSStyleSheet();
  pageSheet.replaceSync(`
    [${MARK}] [data-ohara-card]{position:relative}
    [${MARK}=abierto] [data-ohara-card]>[data-slot=card-header]{padding-right:104px!important}
    [${MARK}=plegado]{flex:none!important;height:auto!important;padding-bottom:0!important}
    [${MARK}=plegado] [data-ohara-card]{padding:0!important;gap:0!important}
    [${MARK}=plegado] [data-ohara-card]>:not(#ohara-obs){display:none!important}
  `);

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host{all:initial;color:inherit}
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;cursor:pointer;color:inherit;font:600 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap}
    button:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
    button:focus-visible{outline:2px solid #e9b83f;outline-offset:-2px}
    .abierto{position:absolute;top:10px;right:10px;height:28px;padding:0 8px;border-radius:8px;gap:4px}
    .plegado{width:100%;height:36px;padding:0 12px;border-radius:8px}
    .titulo{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:13px;line-height:1.3}
    .estado{flex:none;line-height:1.3}
    .accion{display:flex;align-items:center;gap:4px;flex:none}
    svg{width:16px;height:16px;flex:none}.plegado svg{transform:rotate(180deg)}
  `);
  const span = (className) => Object.assign(document.createElement("span"), { className });
  const host = Object.assign(document.createElement("div"), { id: "ohara-obs" });
  const root = host.attachShadow({ mode: "open" });
  root.adoptedStyleSheets = [sheet];
  const titulo = span("titulo");
  const estado = span("estado");
  const accion = span("accion");
  const texto = span("");
  const flecha = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" })) flecha.setAttribute(k, v);
  const trazo = document.createElementNS("http://www.w3.org/2000/svg", "path");
  trazo.setAttribute("d", "m18 15-6-6-6 6");
  flecha.append(trazo);
  accion.append(texto, flecha);
  const boton = Object.assign(document.createElement("button"), { type: "button" });
  boton.append(titulo, estado, accion);
  root.append(boton);
  boton.addEventListener("click", (e) => {
    e.stopPropagation(); // su página no se entera
    folded = !folded;
    chrome.storage.local.set({ [KEY]: { folded } }).catch(() => {});
    place();
  });

  const put = (node, text) => node.textContent !== text && (node.textContent = text);
  /** El renglón «OBS status: …» de ellos, con su color (rojo = desconectado). */
  function statusOf(card) {
    const line = [...card.querySelectorAll("[data-slot=card-header] *")].find((n) => !n.children.length && /^\s*OBS\b/i.test(n.textContent));
    return line ? { text: line.textContent.trim().replace(/^OBS status/i, "OBS"), color: getComputedStyle(line).color } : null;
  }
  function clean() {
    host.remove();
    for (const n of document.querySelectorAll(`[${MARK}]`)) n.removeAttribute(MARK);
    for (const n of document.querySelectorAll("[data-ohara-card]")) n.removeAttribute("data-ohara-card");
  }
  function place() {
    const box = location.pathname.includes("/broadcast") ? document.querySelector(BOX) : null;
    const card = box?.querySelector("[data-slot=card]");
    if (!card) return void (host.isConnected && clean());
    if (!document.adoptedStyleSheets.includes(pageSheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageSheet];
    if (host.parentNode !== card) {
      clean();
      card.setAttribute("data-ohara-card", "");
      card.prepend(host);
    }
    const mode = folded ? "plegado" : "abierto";
    if (box.getAttribute(MARK) !== mode) box.setAttribute(MARK, mode);
    boton.className = mode;
    boton.setAttribute("aria-expanded", String(!folded));
    boton.title = folded ? "Mostrar el cuadro de OBS" : "Ocultar el cuadro de OBS para darle más espacio al chat";
    titulo.hidden = estado.hidden = !folded;
    put(texto, folded ? "Mostrar" : "Ocultar");
    if (!folded) return;
    put(titulo, card.querySelector("[data-slot=card-title]")?.textContent.trim() || "OBS");
    const status = statusOf(card);
    estado.hidden = !status;
    if (status) {
      put(estado, status.text);
      estado.style.color = status.color;
    }
  }

  let timer = 0;
  function tick() {
    if (chrome.runtime?.id) return place();
    // El plugin se actualizó: el nuevo pone el suyo.
    clearInterval(timer);
    if (host.isConnected) clean();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== pageSheet);
  }
  chrome.storage.local.get(KEY, (got) => {
    folded = got?.[KEY]?.folded === true;
    timer = setInterval(tick, 400);
    if (document.body) tick();
  });
})();
