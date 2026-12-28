// La entrada de cada juego (dueño 2026-12-27: «una animación para dar un preview del juego… y que todos tengan a un personaje como host»):
// el lugar con el nombre del juego en grande → quien recibe (Ohara chan disfrazada) → una jugada de muestra → 3, 2, 1.
// Aquí va lo que es igual en todos: las barras de cine, el título, la ficha de quien recibe y lo que pasa una sola vez.
//   const entra = crearEntrada()
//   const u = entra.va(v, t, R.INTRO)      ms desde que empezó la entrada (null = no está en la entrada). Sale de la hora de la sala:
//                                          quien llega tarde o recarga cae en el mismo punto que los demás.
//   entra.pinta(u, { cine, titulo: { de, a, chico, grande }, fichas: [{ de, a, chico, grande, der }] })     en cada cuadro
//   entra.pasa("golpe", u, 3200)           true UNA vez al llegar a ese punto (nunca si llegó tarde)
// La jugada de muestra la dibuja cada juego con lo mismo de la partida (una «vista» inventada): por eso se ve idéntica.
import { calm } from "./escena.js";

const CSS = `
#cine{position:fixed;z-index:2;inset:0;pointer-events:none}#cine::before,#cine::after{content:"";position:absolute;left:0;right:0;height:var(--b,0px);background:#0b0710;transition:height .4s}#cine::before{top:0}#cine::after{bottom:0}
html.cine #cine{--b:clamp(20px,6vh,58px)}
#tags,#pad,#cruz,#say,#cuenta,#rivales,#reloj,#sacri{transition:opacity .25s}
html.cine :is(#tags,#pad,#cruz,#say,#cuenta,#rivales,#reloj,#sacri,#big,#pops){opacity:0!important;pointer-events:none!important}
#nombre-juego{position:fixed;z-index:3;inset:auto 10px 17%;text-align:center;pointer-events:none;color:#ffc53a;font:400 clamp(26px,min(8vw,7vh),58px)/1 var(--fat,"Lilita One",sans-serif);-webkit-text-stroke:.15em var(--ink,#14110f);paint-order:stroke fill;text-wrap:balance}
#nombre-juego b{display:block;font-weight:400;font-size:2.05em;line-height:.9;color:#fff}#nombre-juego>*{display:block;animation:entra-cae .55s cubic-bezier(.2,1.5,.4,1) both}#nombre-juego b{animation-delay:.16s}
@keyframes entra-cae{0%{transform:translateY(-70px) scale(1.6);opacity:0}}
.quien{position:fixed;z-index:3;left:0;bottom:15%;max-width:88vw;pointer-events:none;padding:13px 40px 15px 22px;background:linear-gradient(100deg,#14122b 0 calc(100% - 34px),#ffc53a calc(100% - 33px));color:#fff;border-block:4px solid #ffc53a;box-shadow:0 0 0 4px var(--ink,#14110f);clip-path:polygon(0 -20px,calc(100% + 20px) -20px,calc(100% - 22px) calc(100% + 20px),0 calc(100% + 20px));animation:entra-lado .42s cubic-bezier(.15,1.25,.35,1) both}
.quien small{display:block;font:800 clamp(15px,2.1vh,20px)/1.25 "Plus Jakarta Sans",sans-serif;text-wrap:balance}.quien b{display:block;font:400 clamp(34px,min(10.5vw,8vh),70px)/1 var(--fat,"Lilita One",sans-serif);color:#ffc53a}
.quien.der{left:auto;right:0;text-align:right;padding:13px 22px 15px 40px;background:linear-gradient(80deg,#ffc53a 33px,#14122b 34px);clip-path:polygon(22px -20px,100% -20px,100% calc(100% + 20px),-20px calc(100% + 20px));animation-name:entra-lado2}
@keyframes entra-lado{0%{transform:translateX(-105%)}}@keyframes entra-lado2{0%{transform:translateX(105%)}}
#saltar{position:fixed;z-index:4;right:12px;top:calc(72px + var(--sat,env(safe-area-inset-top)));min-height:46px;padding:6px 18px;border:2px solid #ffffff80;border-radius:14px;background:#0d2340e0;color:#fff;font:800 17px/1 "Plus Jakarta Sans",sans-serif;cursor:pointer}html.abriendo :is(#cards,#lives),html.cine #purse{visibility:hidden}
#nombre-juego.bye,.quien.bye{transition:opacity .2s;opacity:0}
#flash{position:fixed;z-index:2;inset:0;pointer-events:none;opacity:0;background:#fff}
@media(min-aspect-ratio:1/1){#nombre-juego{bottom:9%}.quien{bottom:10%}}
@media(prefers-reduced-motion:reduce){#nombre-juego>*,.quien{animation:none}}`;

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function crearEntrada() {
  document.head.append(el("style", { textContent: CSS })); const flash = el("div", { id: "flash" }); document.body.append(el("div", { id: "cine" }), flash);
  let hechas = new Set(), puesto = null, clave = "", antes = -1;
  const pon = (key, haz) => { if (key === clave) return; clave = key; if (puesto) { const e = puesto; e.classList.add("bye"); setTimeout(() => e.remove(), 230); } puesto = key ? haz() : null; if (puesto) document.body.append(puesto); };
  const entra = {
    va(v, t, dura) { if (v?.phase !== "intro" || v.again) { if (antes >= 0) entra.fuera(); return null; } const u = Math.max(0, dura - (v.until - t)); if (u < antes - 400) hechas = new Set(); antes = u; return u; },
    pinta(u, { cine = 0, titulo, fichas = [] }) {
      document.documentElement.classList.toggle("cine", u < cine); const f = fichas.find((q) => u >= q.de && u < q.a);
      if (titulo && u >= titulo.de && u < titulo.a) pon("titulo", () => el("div", { id: "nombre-juego" }, el("span", { textContent: titulo.chico }), el("b", { textContent: titulo.grande })));
      else if (f) pon(`q${f.de}`, () => el("div", { className: `quien${f.der ? " der" : ""}` }, el("small", { textContent: f.chico }), el("b", { textContent: f.grande }))); else pon("", null);
    },
    pasa(key, u, at, tarde = 450) { if (u < at || hechas.has(key)) return false; hechas.add(key); return u - at < tarde; },
    /** Un parpadeo de luz en el corte. */
    destello(color = "#fff", fuerza = 0.8) { if (calm) return; flash.style.background = color; flash.animate([{ opacity: fuerza }, { opacity: 0 }], { duration: 320, easing: "ease-out" }); },
    /** Juegos de una persona: la entrada corre en este teléfono (no en la sala) y se puede saltar. Sin `haz` (el stream) no sale el botón. */
    abre(texto, haz) { hechas = new Set(); document.documentElement.classList.add("cine", "abriendo"); if (haz) document.body.append(el("button", { id: "saltar", type: "button", textContent: texto, onclick: haz })); },
    fuera() { antes = -1; hechas = new Set(); document.documentElement.classList.remove("cine", "abriendo"); document.getElementById("saltar")?.remove(); pon("", null); },
    /** Lo que queda libre de pantalla durante las tomas (dentro de las barras). */
    get libre() { const b = Math.min(58, Math.max(20, innerHeight * 0.06)); return { top: b, bottom: b, left: 0, right: 0 }; },
  };
  return entra;
}
/** De 0 a 1 entre dos momentos, suave. */
export const paso = (u, a, b) => { const k = Math.min(1, Math.max(0, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
