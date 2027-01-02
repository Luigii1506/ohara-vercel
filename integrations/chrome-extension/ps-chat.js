/*
 * Ohara Live — el chat junto (Palmstreet + TikTok) dentro de la página del live de Palmstreet (0.15.0; dueño 2027-01-02:
 * «nuestro chat custom donde puedo ver TikTok y la palmerita y puedo cambiar el tamaño de la letra… o un modal flotante»).
 *
 * En /seller/broadcast…?live_id=…, tres lugares (se recuerda cuál):
 *  - "pagina": encima de la lista del chat de Palmstreet (`.host-console-chat-viewport`). Su cuadro para escribir se queda
 *    abajo, tal cual. No se quita ni se cambia nada de ellos: solo se tapa, y «Original» lo destapa (para silenciar a alguien…).
 *  - "flota": una ventana que se mueve y se estira.
 *  - "no": el chat de ellos, con un botón «Chat Ohara» para regresar.
 * Si Palmstreet cambia su página y no aparece ese lugar, sale flotando.
 *
 * Pestaña «Eventos» (0.17.0; dueño 2027-01-01): compras, giveaways ganados (los de Palmstreet y el nuestro de fichas), propinas y
 * suscriptores nuevos de Palmstreet y regalos de TikTok, con su hora. Si llega uno mientras ves el chat, la pestaña lo cuenta.
 *
 * Comentario fijado (0.17.2; dueño 2027-01-02: «se chinga el chat»): Palmstreet lo pone encima de su lista, pegado abajo, y tapaba los
 * últimos comentarios del nuestro. Ahora lo de ellos queda debajo y el fijado sale hasta arriba de nuestro chat. Se lee de su página
 * (`[data-testid="pinned-comment-layer"]`); «Quitar» aprieta su propio «Dejar de fijar mensaje», solo cuando tú lo tocas.
 *
 * Solo lee: los comentarios los da Ohara (GET /api/live/stream/chat, por background.js, que tiene la llave). Pregunta cada 1.5 s y
 * al momento en que Ohara guarda algo nuevo de Palmstreet (`chat_ready`). Todo va en un shadow DOM: sus estilos no nos tocan.
 */
(() => {
  if (window.__oharaPsChat && window.__oharaPsChat === chrome.runtime?.id) return;
  window.__oharaPsChat = chrome.runtime?.id;
  document.getElementById("ohara-chat")?.remove(); // el de una versión anterior, al actualizar el plugin

  const KEY = "psChat";
  const MIN_PX = 12;
  const MAX_PX = 40;
  const MAX_ROWS = 400;
  const POLL_MS = 1500;
  const WAIT_PAGE_MS = 12_000;
  const cfg = { donde: "pagina", letra: 18, ver: "todos", x: null, y: null, w: 380, h: 520 };
  const save = () => chrome.storage.local.set({ [KEY]: { ...cfg } }).catch(() => {});

  const liveIdNow = () => {
    if (!location.pathname.includes("/broadcast")) return null;
    const id = new URLSearchParams(location.search).get("live_id");
    return id && /^[A-Za-z0-9_-]{1,120}$/.test(id) ? id : null;
  };

  // ── Piezas ────────────────────────────────────────────────────────────────
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const svg = (path, stroke) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    for (const [k, v] of Object.entries(stroke ? { fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" } : { fill: "currentColor" })) s.setAttribute(k, v);
    for (const d of path) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d);
      s.append(p);
    }
    return s;
  };
  // Los mismos íconos que Studio (PlatformIcon): la palmera de lucide y la nota de TikTok.
  const PALMA = ["M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4", "M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3", "M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35", "M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14"];
  const NOTA = ["M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"];
  const icon = (p) => (p === "tiktok" ? svg(NOTA) : svg(PALMA, true));

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host{all:initial}
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    .ic{display:none}
    @container (max-width:450px){.ic{display:block}.w,.barra:has(.n:not([hidden])) .px{display:none}.barra{gap:4px;padding:7px 6px}.barra button{min-width:26px;padding:0 5px}}
    .caja{container-type:inline-size;display:flex;flex-direction:column;min-height:0;background:#15171c;color:#f4f5f7;font:500 14px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}
    .pagina{position:absolute;inset:0;z-index:11} /* arriba de su fijado y de su «Último mensaje» (10), debajo de lo que sale de su cuadro para escribir (20) */
    .flota{position:fixed;z-index:2147483000;border:1px solid #3a3f4a;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.55)}
    .barra{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:7px 8px;border-bottom:1px solid #2b2f38;background:#1b1e25;flex:none}
    .flota .barra{cursor:grab;touch-action:none;user-select:none}.flota .barra.va{cursor:grabbing}
    .grupo{display:flex;border:1px solid #3a3f4a;border-radius:8px;overflow:hidden}
    .grupo>*+*{border-left:1px solid #3a3f4a}
    button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:28px;height:30px;padding:0 6px;cursor:pointer;color:#c9cdd6;font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap}
    button:hover{background:#2b2f38;color:#fff}button:focus-visible{outline:2px solid #e9b83f;outline-offset:-2px}
    button[aria-pressed=true]{background:#e9b83f;color:#15171c}
    button:disabled{opacity:.35;cursor:default}
    button svg{width:16px;height:16px}
    .px{min-width:24px;display:grid;place-items:center;color:#fff;font:700 13px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums}
    .hueco{flex:1}
    .suelto{border:1px solid #3a3f4a;border-radius:8px}
    .marco{position:relative;flex:1;min-height:0}
    .lista{position:absolute;inset:0;overflow-y:auto;overscroll-behavior:contain;padding:10px 12px;display:flex;flex-direction:column;font-size:var(--letra);line-height:1.32;scrollbar-color:#4a505d transparent;scrollbar-width:thin}
    .lista>:first-child{margin-top:auto}
    .r{padding:.5em 0;overflow-wrap:anywhere}
    .q{display:flex;align-items:center;gap:.5em;margin-bottom:.08em}
    .t{padding-left:2em} /* la foto (1.5) + su espacio (.5): empieza justo debajo del @ */
    .foto{position:relative;flex:none;width:1.5em;height:1.5em}
    .foto img,.foto b{width:100%;height:100%;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#3a3f4a;color:#fff;font-size:.8em}
    .foto b{font-size:inherit}.foto b span{font-size:.8em;font-weight:700}
    .de{position:absolute;right:-.28em;bottom:-.22em;width:.98em;height:.98em;padding:.14em;border-radius:50%;background:#15171c;display:grid;place-items:center}
    .de svg{width:100%;height:100%}
    .u{min-width:0;font-weight:700}
    .palmstreet .u,.palmstreet .de{color:#c3e84f}.tiktok .u{color:#5fe3ea}.tiktok .de{color:#fff}
    .vip{flex:none;padding:.1em .38em;border-radius:.3em;background:#e9b83f;color:#15171c;font-size:.68em;font-weight:800}
    .n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e5484d;color:#fff;font-size:11px;font-variant-numeric:tabular-nums}
    .ev{margin:.4em 0;padding:.5em .6em;border-radius:.5em;background:#1f232b;border-left:.22em solid var(--tono)}
    .ev .que{display:block;color:var(--tono);font-weight:700}.ev .mas{color:#aab0bd;font-weight:500}
    .ev time{flex:none;margin-left:auto;color:#aab0bd;font-size:max(.72em,11px);line-height:1.9;font-variant-numeric:tabular-nums;white-space:nowrap}
    .compra{--tono:#7cc4ff}.giveaway{--tono:#ff8f8f}.propina{--tono:#7ee08a}.suscriptor{--tono:#f4cc62}.regalo{--tono:#ff9d5c}
    .aviso{margin:auto;padding:16px;text-align:center;color:#aab0bd;font-size:15px;line-height:1.45;text-wrap:balance}
    .fijo{flex:none;max-height:45%;overflow-y:auto;padding:.45em 12px .5em;border-bottom:1px solid #6b5620;background:#2a2413;font-size:var(--letra);line-height:1.32;overflow-wrap:anywhere}
    .fijo .u{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .fijo .pin{flex:none;width:.95em;height:.95em;color:#e9b83f}
    .fijo button{flex:none;margin-left:auto;height:26px;border-color:#6b5620;color:#ffe9b0}
    .fijo .t{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
    .fijo .t.mas{cursor:pointer}.fijo .t.todo{display:block}
    .franja{flex:none;padding:6px 12px;background:#5b3410;color:#ffe2b8;font-size:13px}
    .nuevos{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);height:32px;padding:0 14px;border-radius:16px;background:#e9b83f;color:#15171c;box-shadow:0 4px 14px rgba(0,0,0,.5)}.nuevos:hover{background:#f4cc62;color:#15171c}
    .jala{position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;touch-action:none;z-index:2;color:#8b92a0}.jala svg{width:100%;height:100%}
    .abre{height:34px;padding:0 12px;border-radius:9px;background:#e9b83f;color:#15171c;box-shadow:0 4px 14px rgba(0,0,0,.45)}.abre:hover{background:#f4cc62;color:#15171c}
    .abre.dentro{position:absolute;right:10px;top:8px;z-index:5}.abre.fuera{position:fixed;right:18px;bottom:18px;z-index:2147483000}
  `);
  const host = el("div", { id: "ohara-chat" });
  const root = host.attachShadow({ mode: "open" });
  root.adoptedStyleSheets = [sheet];
  host.style.setProperty("display", "contents", "important");
  // Lo que tecleas o arrastras aquí no le llega a la página de Palmstreet.
  for (const type of ["keydown", "keyup", "keypress", "wheel", "pointerdown", "mousedown", "click", "dragstart"]) host.addEventListener(type, (e) => e.stopPropagation());

  const button = (title, kids, onclick, className = "") => {
    const b = el("button", { type: "button", title, className, onclick }, ...kids);
    b.setAttribute("aria-label", title);
    return b;
  };
  const globo = el("span", { className: "n", hidden: true }); // eventos que llegaron mientras veías el chat
  const filters = [
    ["todos", "Ver las dos", ["Todos"]],
    ["palmstreet", "Solo Palmstreet", [icon("palmstreet")]],
    ["tiktok", "Solo TikTok", [icon("tiktok")]],
    ["eventos", "Compras, giveaways ganados, propinas, suscriptores nuevos y regalos de TikTok", ["Eventos", globo]],
  ].map(([key, title, kids]) => [key, button(title, kids, () => set({ ver: key }))]);
  const menos = button("Letra más chica", ["A−"], () => size(-2));
  const mas = button("Letra más grande", ["A+"], () => size(2));
  const px = el("span", { className: "px", title: "Tamaño de la letra" });
  // En la columna angosta los botones van solo con su ícono, para que la barra quede en un renglón.
  const palabra = (text) => el("span", { className: "w", textContent: text });
  const dibujo = (...path) => {
    const s = svg(path, true);
    s.setAttribute("class", "ic");
    return s;
  };
  const moverText = palabra("");
  const mover = button("", [dibujo("M14 4h6v6", "M20 4l-9 9", "M10 5H5v14h14v-5"), moverText], () => set({ donde: cfg.donde === "flota" ? "pagina" : "flota" }), "suelto");
  const cerrar = button("Ver el chat original de Palmstreet", [dibujo("M18 6 6 18", "M6 6l12 12"), palabra("Original")], () => set({ donde: "no" }), "suelto");
  const barra = el("div", { className: "barra" }, el("div", { className: "grupo" }, ...filters.map(([, b]) => b)), el("div", { className: "grupo" }, menos, px, mas), el("span", { className: "hueco" }), mover, cerrar);
  const franja = el("div", { className: "franja", hidden: true });
  const fijo = el("div", { className: "fijo palmstreet", hidden: true });
  const lista = el("div", { className: "lista" });
  const nuevos = button("Ir al último comentario", [], () => bottom(), "nuevos");
  const jala = el("div", { className: "jala", title: "Jala para cambiar el tamaño" }, svg(["M20 11 11 20", "M20 16l-4 4"], true));
  const caja = el("div", { className: "caja" }, barra, franja, fijo, el("div", { className: "marco" }, lista, nuevos), jala);
  const abre = button("Ver el chat junto de Palmstreet y TikTok", ["Chat Ohara"], () => set({ donde: "pagina" }), "abre");
  nuevos.hidden = true;
  root.append(caja, abre);

  // ── La lista ──────────────────────────────────────────────────────────────
  let liveId = null;
  let items = []; // comentarios, en orden de llegada
  let events = []; // compras, giveaways, propinas… (traen `ev`)
  let missed = 0;
  let ids = new Set();
  let atBottom = true;
  let unseen = 0;
  let loaded = false;
  let problem = "";

  const wanted = (item) => (item.ev ? cfg.ver === "eventos" : cfg.ver === "todos" || item.p === cfg.ver);
  const inView = () => (cfg.ver === "eventos" ? events : items).filter(wanted);
  const count = (n) => {
    missed = n;
    globo.textContent = n > 99 ? "99+" : String(n);
    globo.hidden = !n;
  };
  const hour = (at) => new Date(at).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  const num = (n) => Number(n).toLocaleString("es-MX", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 });
  /** [lo que hizo, lo demás] */
  function what(item) {
    if (item.ev === "propina") return [`Propina de $${num(item.amount)}`, ""];
    if (item.ev === "compra") return [item.total ? `Compra de $${num(item.total)}` : "Compra", `${item.quantity > 1 ? `${num(item.quantity)}× ` : ""}${item.product}${item.first ? " · Primera compra" : ""}`];
    if (item.ev === "giveaway") return ["Ganó un giveaway", item.product ?? "Ficha de juego · sorteo de Ohara"];
    if (item.ev === "suscriptor") return ["Nuevo suscriptor", item.plan ?? ""];
    return [`Regalo: ${item.gift}${item.count > 1 ? ` ×${num(item.count)}` : ""}`, item.coins ? `${num(item.coins)} ${item.coins === 1 ? "moneda" : "monedas"}` : ""];
  }
  const initial = (user) => el("b", {}, el("span", { textContent: (user[0] || "?").toUpperCase() }));
  function photo(item) {
    const face = el("span", { className: "foto" });
    if (item.avatar) {
      const img = el("img", { src: item.avatar, alt: "", referrerPolicy: "no-referrer" });
      img.onerror = () => img.replaceWith(initial(item.user));
      face.append(img);
    } else face.append(initial(item.user));
    face.append(el("span", { className: "de", title: item.p === "tiktok" ? "TikTok" : "Palmstreet" }, icon(item.p)));
    return face;
  }
  function row(item) {
    // Arriba la foto y quién; abajo lo que dijo, empezando debajo del @ (dueño 2027-01-01).
    const who = el("div", { className: "q" }, photo(item), el("span", { className: "u", textContent: `@${item.user}` }));
    const text = el("div", { className: "t" });
    if (item.vip) who.append(el("span", { className: "vip", textContent: "VIP" }));
    if (item.ev) {
      const [main, more] = what(item);
      text.append(el("span", { className: "que", textContent: main }));
      if (more) text.append(el("span", { className: "mas", textContent: more }));
      who.append(el("time", { textContent: hour(item.at) }));
      return el("div", { className: `r ev ${item.p} ${item.ev}` }, who, text);
    }
    text.append(document.createTextNode(item.text)); // siempre como texto: nunca HTML de un comentario
    return el("div", { className: `r ${item.p}`, title: hour(item.at) }, who, text);
  }
  function bottom() {
    lista.scrollTop = lista.scrollHeight;
    atBottom = true;
    unseen = 0;
    nuevos.hidden = true;
  }
  let sized = "";
  lista.addEventListener("scroll", () => {
    // Si se movió porque cambió de tamaño (estirar, letra, comentario nuevo), no fue alguien leyendo arriba: sigue pegado abajo.
    const now = `${lista.scrollHeight}.${lista.clientHeight}`;
    const moved = now === sized;
    sized = now;
    if (!moved && atBottom) return void (lista.scrollTop = lista.scrollHeight);
    atBottom = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
    if (atBottom) {
      unseen = 0;
      nuevos.hidden = true;
    }
  });
  new ResizeObserver(() => atBottom && bottom()).observe(lista);

  function paint() {
    if (cfg.ver === "eventos") count(0);
    const shown = inView();
    const empty = problem && !items.length && !events.length ? problem : !loaded ? "Cargando…" : cfg.ver === "eventos" ? "Todavía no hay eventos en este live. Aquí salen las compras, los giveaways ganados, las propinas, los suscriptores nuevos y los regalos de TikTok." : cfg.ver === "tiktok" ? "Todavía no hay comentarios de TikTok en este live." : "Todavía no hay comentarios en este live.";
    lista.replaceChildren(...(shown.length ? shown.map(row) : [el("div", { className: "aviso", textContent: empty })]));
    bottom();
  }
  function add(list, first) {
    const fresh = list.filter((item) => item && Number.isSafeInteger(item.id) && !ids.has(item.id));
    if (!fresh.length) return;
    for (const item of fresh) {
      ids.add(item.id);
      (item.ev ? events : items).push(item);
    }
    if (!first && cfg.ver !== "eventos") count(missed + fresh.filter((item) => item.ev).length);
    const before = lista.scrollHeight;
    const old = [items, events].flatMap((all) => all.splice(0, Math.max(0, all.length - MAX_ROWS)));
    if (old.length) {
      const gone = old.filter(wanted).length;
      for (let i = 0; i < gone; i += 1) lista.firstElementChild?.remove();
      if (!atBottom) lista.scrollTop -= before - lista.scrollHeight; // leyendo arriba: no se mueve lo que lees
      ids = new Set([...[...items, ...events].map((item) => item.id), ...[...ids].filter((id) => id < 0)]); // los negativos (nuestro giveaway) Ohara los repite
    }
    const shown = fresh.filter(wanted);
    if (!shown.length) return;
    lista.querySelector(".aviso")?.remove();
    const stay = atBottom;
    lista.append(...shown.map(row));
    if (stay) return bottom();
    unseen += shown.length;
    nuevos.hidden = false;
    nuevos.textContent = `${unseen} ${unseen === 1 ? "nuevo" : "nuevos"} ↓`;
  }

  // ── El comentario fijado ──────────────────────────────────────────────────
  const PIN = ["M12 17v5", "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"];
  const pinLayer = () => document.querySelector('.host-console-chat-viewport [data-testid="pinned-comment-layer"]');
  const pinMenu = () => pinLayer()?.querySelector('button[aria-haspopup="menu"]:not([disabled])') ?? null;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  let shownPin = "";
  function pinned() {
    const layer = pinLayer();
    const text = ((layer?.querySelector('[data-testid="pinned-comment-text"]') ?? layer)?.textContent ?? "").trim();
    const user = (layer?.querySelector('button [class*="truncate"]')?.textContent ?? "").trim().replace(/^@+/, "");
    const avatar = layer?.querySelector("img")?.src ?? null;
    const now = text ? JSON.stringify([user, text, avatar, Boolean(pinMenu()), cfg.letra, caja.clientWidth]) : "";
    if (now === shownPin) return;
    shownPin = now;
    fijo.hidden = !now;
    if (!now) return fijo.replaceChildren();
    const mark = svg(PIN, true);
    mark.setAttribute("class", "pin");
    const who = el("div", { className: "q" }, photo({ p: "palmstreet", user, avatar }), el("span", { className: "u", textContent: user ? `@${user}` : "Fijado" }), mark);
    if (pinMenu()) who.append(button("Quitar el comentario fijado, para todos", ["Quitar"], (e) => unpin(e.currentTarget), "suelto"));
    const body = el("div", { className: "t", textContent: text });
    fijo.replaceChildren(who, body);
    const long = body.scrollHeight > body.clientHeight + 1;
    if (!long) return;
    body.classList.add("mas");
    body.title = "Toca para verlo completo";
    body.onclick = () => body.classList.toggle("todo");
  }
  /** Aprieta el «Dejar de fijar mensaje» de Palmstreet. Si cambiaron su menú, lo dice y se quita desde «Original». */
  async function unpin(b) {
    b.disabled = true;
    b.textContent = "Quitando…";
    const before = shownPin;
    const item = () => document.querySelector('[role="menuitem"][data-action="unpin-message"]:not([aria-disabled="true"])');
    const menu = pinMenu();
    if (menu && menu.getAttribute("aria-expanded") !== "true") menu.click();
    for (let i = 0; i < 30 && !item(); i += 1) await wait(50);
    if (item()) item().click();
    else if (pinMenu()?.getAttribute("aria-expanded") === "true") pinMenu().click(); // se abrió sin esa opción: se cierra
    for (let i = 0; i < 60 && shownPin === before; i += 1) await wait(100);
    if (shownPin !== before) return;
    b.textContent = "No se pudo";
    b.title = "Quítalo desde «Original»: toca el nombre de quien lo escribió";
    await wait(4000);
    b.textContent = "Quitar";
    b.disabled = false;
  }

  // ── Pedirle a Ohara ───────────────────────────────────────────────────────
  let asking = false;
  let again = false;
  let nextAt = 0;
  const ask = (message) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (res) => resolve(chrome.runtime.lastError ? null : res));
      } catch (_) {
        resolve(null);
      }
    });
  async function pull() {
    if (!liveId || cfg.donde === "no" || document.hidden) return;
    if (asking) {
      again = true;
      return;
    }
    asking = true;
    nextAt = Date.now() + POLL_MS;
    const of = liveId;
    // Se pide un poquito de atrás: dos comentarios a la vez pueden guardarse en desorden (los repetidos se quitan aquí).
    const last = Math.max(0, ...[...items.slice(-50), ...events.slice(-50)].map((item) => item.id));
    const res = await ask({ type: "chat_read", liveId: of, after: Math.max(0, last - 30) });
    asking = false;
    if (of !== liveId) return pull();
    if (res?.ok && Array.isArray(res.json?.items)) {
      const first = !loaded;
      loaded = true;
      problem = "";
      franja.hidden = true;
      add([...res.json.items, ...(Array.isArray(res.json.events) ? res.json.events : [])], first);
      if (first && !inView().length) paint();
    } else {
      problem = res?.off ? "Falta la URL o la llave de Ohara: ábrelas en el ícono del plugin." : res?.status === 401 ? "La llave del plugin no es la correcta. Revísala en el ícono del plugin." : "Ohara no contesta. Sigo intentando…";
      nextAt = Date.now() + 6000;
      if (items.length || events.length) {
        franja.textContent = problem;
        franja.hidden = false;
      } else paint();
    }
    if (again) {
      again = false;
      pull();
    }
  }
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "chat_ready" && (!message.liveId || message.liveId === liveId)) pull();
    return false;
  });
  document.addEventListener("visibilitychange", () => pull());

  // ── Dónde va ──────────────────────────────────────────────────────────────
  let since = 0;
  let found = false;
  const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v));
  function place() {
    if (!liveId) return host.remove();
    const spot = document.querySelector(".host-console-chat-viewport");
    if (spot) found = true;
    // Nunca apareció su chat (cambiaron la página): flotando. Si apareció y ahora no está, es que ves otra pestaña de ellos.
    const mode = cfg.donde === "pagina" && !spot && !found && Date.now() - since > WAIT_PAGE_MS ? "flota" : cfg.donde;
    const home = mode === "flota" ? document.body : spot ?? (mode === "no" ? document.body : null);
    if (!home) return host.remove();
    if (host.parentNode !== home) {
      home.append(host);
      if (atBottom) bottom();
    }
    if (spot && home === spot && getComputedStyle(spot).position === "static") spot.style.position = "relative";
    caja.hidden = mode === "no";
    abre.hidden = mode !== "no";
    abre.className = `abre ${home === spot ? "dentro" : "fuera"}`;
    caja.className = `caja ${mode === "flota" ? "flota" : "pagina"}`;
    jala.hidden = mode !== "flota";
    if (mode === "flota") {
      const w = clamp(cfg.w, 260, innerWidth - 16);
      const h = clamp(cfg.h, 200, innerHeight - 16);
      const x = clamp(cfg.x ?? innerWidth - w - 24, 8, innerWidth - w - 8);
      const y = clamp(cfg.y ?? 80, 8, innerHeight - h - 8);
      Object.assign(caja.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    } else caja.removeAttribute("style");
    caja.style.setProperty("--letra", `${cfg.letra}px`);
    const label = mode === "flota" ? ["Ponerlo en el lugar del chat de Palmstreet", "Fijar"] : ["Sacarlo a una ventana que puedes mover", "Flotar"];
    if (moverText.textContent !== label[1]) {
      moverText.textContent = label[1];
      mover.title = label[0];
      mover.setAttribute("aria-label", label[0]);
    }
    mover.hidden = mode === "flota" && !spot; // sin su chat a la vista no hay dónde fijarlo
    px.textContent = cfg.letra;
    menos.disabled = cfg.letra <= MIN_PX;
    mas.disabled = cfg.letra >= MAX_PX;
    for (const [key, b] of filters) b.setAttribute("aria-pressed", String(cfg.ver === key));
  }
  function set(patch) {
    const view = patch.ver && patch.ver !== cfg.ver;
    const back = cfg.donde === "no";
    Object.assign(cfg, patch);
    save();
    place();
    if (view) paint();
    if (back) pull();
  }
  function size(step) {
    const stay = atBottom;
    set({ letra: clamp(cfg.letra + step, MIN_PX, MAX_PX) });
    if (stay) bottom();
  }
  /** Mover (barra) y estirar (esquina) con ratón o dedo. */
  function drag(handle, apply) {
    handle.addEventListener("pointerdown", (e) => {
      if (e.button || !caja.classList.contains("flota") || e.target.closest("button")) return;
      const r = caja.getBoundingClientRect();
      const from = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, w: r.width, h: r.height };
      handle.setPointerCapture(e.pointerId);
      handle.classList.add("va");
      const move = (m) => {
        apply(from, m.clientX - from.px, m.clientY - from.py);
        place();
      };
      const end = () => {
        handle.classList.remove("va");
        handle.removeEventListener("pointermove", move);
        for (const type of ["pointerup", "pointercancel"]) handle.removeEventListener(type, end);
        save();
      };
      handle.addEventListener("pointermove", move);
      for (const type of ["pointerup", "pointercancel"]) handle.addEventListener(type, end);
      e.preventDefault();
    });
  }
  drag(barra, (from, dx, dy) => Object.assign(cfg, { x: clamp(from.x + dx, 8, innerWidth - from.w - 8), y: clamp(from.y + dy, 8, innerHeight - from.h - 8) }));
  drag(jala, (from, dx, dy) => Object.assign(cfg, { x: from.x, y: from.y, w: clamp(from.w + dx, 260, innerWidth - from.x - 8), h: clamp(from.h + dy, 200, innerHeight - from.y - 8) }));
  window.addEventListener("resize", () => place());

  // ── Reloj ─────────────────────────────────────────────────────────────────
  function tick() {
    if (!chrome.runtime?.id) {
      // El plugin se actualizó: el nuevo pone el suyo (o el aviso de recargar la pestaña).
      clearInterval(timer);
      host.remove();
      return;
    }
    const now = liveIdNow();
    if (now !== liveId) {
      liveId = now;
      since = Date.now();
      found = false;
      items = [];
      events = [];
      count(0);
      ids = new Set();
      loaded = false;
      problem = "";
      franja.hidden = true;
      nextAt = 0;
      paint();
    }
    place();
    if (caja.isConnected && !caja.hidden) pinned();
    if (liveId && Date.now() >= nextAt) pull();
  }
  let timer = 0;
  chrome.storage.local.get(KEY, (got) => {
    const old = got?.[KEY] ?? {};
    if (["pagina", "flota", "no"].includes(old.donde)) cfg.donde = old.donde;
    if (filters.some(([key]) => key === old.ver)) cfg.ver = old.ver;
    if (Number.isFinite(old.letra)) cfg.letra = clamp(Math.round(old.letra), MIN_PX, MAX_PX);
    for (const k of ["x", "y", "w", "h"]) if (Number.isFinite(old[k])) cfg[k] = old[k];
    timer = setInterval(tick, 400);
    if (document.body) tick();
  });
})();
