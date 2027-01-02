/*
 * Ohara Live — plegar el cuadro de OBS de la página del live de Palmstreet (0.16.0; dueño 2027-01-01: «ocultar, desocultar o
 * minimizar como acordeón para tener más espacio en mis comentarios»).
 *
 * En /seller/broadcast/obs, arriba del chat está `.live-obs-controls` (título, Connect OBS, Start streaming, ayuda). Aquí se le pone
 * «Ocultar»; plegado queda UN renglón con el título y el estado de OBS (sigue vivo: si se desconecta, se ve), y el chat, que es
 * `flex-1`, crece solo. Un toque lo regresa. Se recuerda.
 *
 * El renglón de arriba («palmstreet» y «Share LIVE») se esconde siempre (0.17.0; dueño 2027-01-01: «elimíname el header… y solo ponme
 * el botón de share live dentro del colapsable»): son 52 px más de chat. Su botón sale aquí, junto a «Ocultar», y al tocarlo se aprieta
 * el suyo (copia el link). Si un día ponen otro botón en ese renglón, también sale aquí.
 *
 * No se quita nada de ellos: solo se esconde con CSS. Ningún botón suyo se aprieta sin que lo toques.
 */
(() => {
  if (window.__oharaPsObs && window.__oharaPsObs === chrome.runtime?.id) return;
  window.__oharaPsObs = chrome.runtime?.id;
  document.getElementById("ohara-obs")?.remove(); // el de una versión anterior, al actualizar el plugin

  const KEY = "psObs";
  const BOX = ".live-obs-controls";
  const MARK = "data-ohara-obs"; // "abierto" | "plegado", en su cuadro
  const HEADER = ".live-console-header";
  const TOP = "data-ohara-arriba"; // "renglon" = su encabezado (escondido) | "columna" = donde va, que le reservaba 36 px
  const NARROW = 370; // con el cuadro más angosto, los botones van solo con su ícono
  let folded = false;

  const pageSheet = new CSSStyleSheet();
  pageSheet.replaceSync(`
    [${MARK}] [data-ohara-card]{position:relative}
    [${MARK}=abierto] [data-ohara-card]>[data-slot=card-header]>:first-child{padding-right:88px!important}
    [${MARK}=abierto] [data-ohara-card=compartir]>[data-slot=card-header]>:first-child{padding-right:190px!important}
    [${MARK}=abierto] [data-ohara-card=angosto]>[data-slot=card-header]>:first-child{padding-right:120px!important}
    [${TOP}=renglon]{display:none!important}
    @media (min-width:1024px){[${TOP}=columna]{grid-template-rows:minmax(0,1fr)!important}}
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
    .fila.abierto{position:absolute;top:10px;right:10px;display:flex;gap:2px}
    .fila.plegado .suyo{display:none}
    .suyo,button.abierto{height:28px;padding:0 8px;border-radius:8px;gap:5px}
    .suyo:disabled{opacity:.4;cursor:default}.suyo svg{width:14px;height:14px}
    .angosto .suyo span{display:none}
    button.plegado{width:100%;height:36px;padding:0 12px;border-radius:8px}
    .titulo{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:13px;line-height:1.3}
    .estado{flex:none;line-height:1.3}
    .accion{display:flex;align-items:center;gap:4px;flex:none}
    svg{width:16px;height:16px;flex:none}button.plegado svg{transform:rotate(180deg)}
  `);
  const span = (className) => Object.assign(document.createElement("span"), { className });
  const host = Object.assign(document.createElement("div"), { id: "ohara-obs" });
  const root = host.attachShadow({ mode: "open" });
  root.adoptedStyleSheets = [sheet];
  const titulo = span("titulo");
  const estado = span("estado");
  const accion = span("accion");
  const texto = span("");
  function dibujo(...path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" })) svg.setAttribute(k, v);
    for (const d of path) {
      const trazo = document.createElementNS("http://www.w3.org/2000/svg", "path");
      trazo.setAttribute("d", d);
      svg.append(trazo);
    }
    return svg;
  }
  accion.append(texto, dibujo("m18 15-6-6-6 6"));
  const boton = Object.assign(document.createElement("button"), { type: "button" });
  boton.append(titulo, estado, accion);
  const fila = Object.assign(document.createElement("div"), { className: "fila" });
  fila.append(boton);
  root.append(fila);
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
  /** Los botones de su encabezado (hoy solo «Share LIVE»), puestos junto a «Ocultar». Regresa cuántos son. */
  let suyos = [];
  const theirs = () => [...document.querySelectorAll(`${HEADER} button`)];
  function copyButtons() {
    const now = theirs();
    while (suyos.length > now.length) suyos.pop().remove();
    now.forEach((real, i) => {
      if (!suyos[i]) {
        const b = Object.assign(document.createElement("button"), { type: "button", className: "suyo" });
        b.append(dibujo("M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", "m16 6-4-4-4 4", "M12 2v13"), span(""));
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          theirs()[i]?.click(); // el de ahora: su página lo pudo volver a hacer
        });
        suyos[i] = b;
        fila.insertBefore(b, boton);
      }
      const label = real.textContent.trim() || real.getAttribute("aria-label") || "Abrir";
      put(suyos[i].lastChild, label);
      if (suyos[i].title !== label) suyos[i].title = label;
      if (suyos[i].disabled !== real.disabled) suyos[i].disabled = real.disabled;
    });
    return now.length;
  }
  function hideHeader() {
    const header = document.querySelector(HEADER);
    if (!header || header.getAttribute(TOP)) return;
    header.setAttribute(TOP, "renglon");
    header.parentElement.setAttribute(TOP, "columna");
  }
  function clean() {
    host.remove();
    for (const n of document.querySelectorAll(`[${TOP}]`)) n.removeAttribute(TOP);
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
    const narrow = card.clientWidth > 0 && card.clientWidth < NARROW;
    const kind = !copyButtons() ? "" : narrow ? "angosto" : "compartir";
    if (card.getAttribute("data-ohara-card") !== kind) card.setAttribute("data-ohara-card", kind);
    hideHeader();
    const mode = folded ? "plegado" : "abierto";
    if (box.getAttribute(MARK) !== mode) box.setAttribute(MARK, mode);
    boton.className = `plegar ${mode}`;
    fila.className = `fila ${mode} ${kind}`;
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
