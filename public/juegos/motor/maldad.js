// La maldad en pantalla (dueño 2026-12-28), igual en los juegos que la tienen (El puente Bari Bari, La cara de Mr. 2, Kaido dormido y El libro de Mont-d'Or): el botón para
// fregar a los demás, el aviso mientras esperan y quién fue el más malo. Cada juego trae sus reglas (`options.maldad`, `s.maldad`); aquí no se decide nada.
// Apagada (así viene) no sale nada de esto: el juego es el de siempre.
export const MANO = '<svg viewBox="0 0 48 48"><path d="M14 43c-3-4-8-11-10-15-1-3 3-5 6-2l4 4V12c0-4 6-4 6 0v10-15c0-4 6-4 6 0v15-12c0-4 6-4 6 0v14-8c0-4 6-4 6 0v14c0 6-2 10-4 13z" fill="#fff" stroke="var(--o)" stroke-width="2.500" stroke-linejoin="round"/></svg>';
export const PIEDRA = '<svg viewBox="0 0 48 48"><path d="M8 32 12 18l11-8 13 4 6 13-6 11-15 3z" fill="#e6e9f2" stroke="var(--o)" stroke-width="2.500" stroke-linejoin="round"/><path d="m12 18 12 6 12-10M24 24l-3 17M24 24l12 14" fill="none" stroke="var(--o)" stroke-width="1.800" stroke-linejoin="round" opacity=".45"/></svg>';
const CSS = `#malo{--c1:#ffb0a0;--c2:#ee4636;--c3:#b81f22;--o:#7f1216;--s:126px;position:fixed;z-index:3;right:calc(18px + env(safe-area-inset-right));bottom:calc(26px + env(safe-area-inset-bottom));width:var(--s);height:var(--s);padding:0;border:0;border-radius:50%;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:#0000;background:radial-gradient(circle at 38% 26%,var(--c1),var(--c2) 50%,var(--c3));color:#fff;box-shadow:inset 0 3px 0 #ffffff80,inset 0 -4px 0 var(--o),0 6px 0 var(--o),0 12px 20px #0006;transition:transform .05s,opacity .2s}
#malo[hidden]{display:none}#malo.morado{--c1:#d9b8ff;--c2:#8a4be0;--c3:#5a22ab;--o:#36106e}#malo svg{display:block;width:46%;margin:0 auto 1px}#malo b{display:block;font:400 calc(var(--s)*.158)/1 "Lilita One",sans-serif}
#malo kbd{display:none}@media(hover:hover) and (pointer:fine){#malo kbd{display:block;position:absolute;z-index:1;top:-8px;left:50%;transform:translateX(-50%);padding:4px 9px;border-radius:7px;background:#160f22e6;color:#fff;font:800 13px/1 "Plus Jakarta Sans",sans-serif}}
#malo::after{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(#000a calc(var(--k,0)*1turn),#0000 0)}#malo.on{transform:translateY(5px) scale(.97)}#malo.no{filter:saturate(.3) brightness(.7)}#malo.ya{animation:malo .42s ease-in-out infinite alternate;box-shadow:inset 0 3px 0 #ffffff80,inset 0 -4px 0 var(--o),0 0 0 5px #ffe04a,0 12px 20px #0006}@keyframes malo{to{scale:1.09}}
#malo:focus-visible{outline:3px solid #fff;outline-offset:3px}body.sacri #malo,body.sacri-fuera #malo{visibility:hidden!important}
.malvado{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:0 8px;padding:7px 14px;border-radius:12px;background:#7a3fd040;box-shadow:inset 0 0 0 1.500px #b48cff80;font-size:15px;line-height:1.3;text-align:center}.malvado b{color:#dcc6ff}
.pop.malo{font-size:21px;animation-duration:1.9s;color:#e3d0ff;white-space:normal;width:max-content;max-width:calc(100vw - 24px);text-align:center}.pop.yo.malo{font-size:32px}
@media(max-aspect-ratio:1/1){#malo{--s:108px}}@media(max-height:480px){#malo{--s:100px;bottom:14px}}@media(prefers-reduced-motion:reduce){#malo.ya{animation:none}.pop.malo{transform:translate(var(--x),var(--y)) translate(-50%,-90%)}}`;
let puesto = false; export const estilo = () => { if (puesto) return; puesto = true; document.head.append(Object.assign(document.createElement("style"), { textContent: CSS })); };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/**
 * El botón. `texto` = [español, inglés] · `teclas` = con cuáles también · `tecla` = la que se enseña en computadora · `toca()` = en cada toque (abrir el sonido) · `aprieta()` = lo apretó. Un toque un poco antes de tiempo se guarda `ESPERA` ms:
 * el juego pregunta `pide()` en cada cuadro y dice `hecho()` cuando ya lo usó.
 */
const ESPERA = 260;
export function botonMalo({ T, texto, icono = MANO, clase = "", tecla = "", teclas = ["Space", "KeyJ", "Enter", "KeyE"], toca = () => {}, sirve = () => true }) {
  estilo(); const b = el("button", { id: "malo", type: "button", tabIndex: -1, hidden: true, className: clase, innerHTML: icono }), dedos = new Set(); let desde = 0; b.append(el("b", { textContent: T(...texto) })); if (tecla) b.append(el("kbd", { textContent: tecla })); b.setAttribute("aria-label", T(...texto)); document.body.append(b);
  const on = () => { if (b.hidden || !sirve()) return; desde = performance.now(); b.classList.add("on"); }, off = () => b.classList.remove("on");
  b.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); e.stopPropagation(); toca(e); dedos.add(e.pointerId); on(); });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (dedos.delete(e.pointerId) && !dedos.size) off(); });
  addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || b.hidden || !teclas.includes(e.code)) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat) return; toca(e); on(); });
  addEventListener("keyup", (e) => { if (teclas.includes(e.code)) off(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { dedos.clear(); desde = 0; off(); } });
  return {
    nodo: b, muestra(si) { b.hidden = !si; if (!si) { desde = 0; off(); } }, pide: () => { if (desde && performance.now() - desde > ESPERA) desde = 0; return desde > 0; }, hecho() { desde = 0; }, /** Con otro control (el clic derecho). */ aprieta: on, deja: off,
    /** `ya` = si lo aprietas ahorita sirve · `no` = ahorita no se puede · `k` = cuánto le falta para volver a servir (1 → 0). */
    pinta(ya, no, k) { b.classList.toggle("ya", ya); b.classList.toggle("no", no); b.style.setProperty("--k", k); },
  };
}

/** Los más malos: quien más hizo (`mal` de cada quien). Vacío = nadie hizo nada. */
export const malvados = (players) => { const top = Math.max(0, ...players.map((p) => p.mal ?? 0)); return top ? players.flatMap((p, i) => (p.mal === top ? [i] : [])) : []; };
/** El renglón del final. `hizo(n, varios)` = qué hizo (o hicieron), ya en su idioma. Nada si no hubo maldad o si empatan más de dos. */
export function renglonMalo({ T, view, arroba, hizo }) {
  if (!view?.maldad) return []; const van = malvados(view.players); if (!van.length || van.length > 2) return []; estilo(); const n = view.players[van[0]].mal, quien = van.map(arroba).join(T(" y ", " and "));
  return [el("div", { className: "malvado" }, el("span", { textContent: van.length > 1 ? T("😈 Los más malos:", "😈 Meanest:") : T("😈 El más malo:", "😈 Meanest:") }), el("b", { textContent: quien }), el("span", { textContent: hizo(n, van.length > 1) }))];
}
/** Mientras esperan: que se sepa que se vale. */
export const avisoMalo = (texto) => { estilo(); return el("div", { className: "premio", textContent: `😈 ${texto}` }); };
/** En la prueba (Studio y /juegos): `&mal=1` = con maldad. */
export const malDePrueba = () => new URLSearchParams(location.hash.slice(1)).has("mal");
