// Jugar acostado en el teléfono (dueño 2026-12-29: «que siempre se inicie así y no se mueva, para obligarlos a jugar así»). El juego se dibuja acostado aunque el teléfono esté
// parado: para verlo derecho hay que girarlo. Sirve igual con la rotación bloqueada y en la app instalada, que nunca giran solas; si el teléfono sí gira, se ve lo mismo.
// Quien gira es la página de afuera, no el juego: así recibe una pantalla acostada de verdad y sus medidas y sus toques no cambian.
//   · Abierto dentro de /juegos se le pide a GameFrame (components/juegos/envivo/), que gira también la barra del live.
//   · Con el link directo se pasa a acostado.html, que hace lo mismo.
// Lo llama motor/sala.js con lo que dice la sala (`lado`), en todos los juegos de mesa; en la prueba, `&lado=1`. Un juego nuevo no hace nada: solo verse bien acostado.
const TACTIL = matchMedia("(pointer: coarse)").matches, quieto = matchMedia("(prefers-reduced-motion: reduce)").matches; let va = false;
const HASH = new URLSearchParams(location.hash.slice(1)), MIRA = HASH.has("obs") || HASH.has("ver"), T = (es, en) => (document.documentElement.lang === "en" ? en : es);
/** Se puede llamar en cada mensaje de la sala: solo hace algo cuando cambia. */
export function acuesta(on) {
  if (on === va || !TACTIL || MIRA) return; va = on;
  if (parent === window) { if (on) location.replace(`/juegos/motor/acostado.html#${location.pathname}${location.hash}`); return; }
  parent.postMessage({ ohara: "acuesta", on }, location.origin); if (on) setTimeout(pista, 150);
}
/** «Gira tu teléfono», derecho para quien lo trae parado. Se quita solo, o en cuanto el teléfono gira. */
function pista() {
  const parado = () => innerWidth > innerHeight && parent.innerHeight > parent.innerWidth; if (!parado()) return; const e = document.createElement("div"); e.id = "gira";
  e.innerHTML = `<style>#gira{position:fixed;z-index:70;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-90deg);pointer-events:none;display:grid;justify-items:center;gap:12px;width:232px;padding:22px 18px 18px;border-radius:20px;background:#0d2340f2;box-shadow:0 0 0 3px #e9b83f,0 14px 40px #0008;color:#fff;font:800 21px/1.2 "Plus Jakarta Sans",system-ui,sans-serif;text-align:center;animation:gira 3.800s both}#gira svg{width:64px;height:64px;animation:gira-tel 1.9s ease-in-out 2 both}@keyframes gira{0%,100%{opacity:0}7%,90%{opacity:1}}@keyframes gira-tel{0%,22%{transform:none}62%,100%{transform:rotate(-90deg)}}</style><svg viewBox="0 0 48 48" fill="none" stroke="#e9b83f" stroke-width="3" stroke-linecap="round" aria-hidden="true"><rect x="13" y="4" width="22" height="40" rx="5"/><path d="M21 38h6"/></svg><span></span>`;
  if (quieto) e.style.animation = "none"; e.lastChild.textContent = T("Gira tu teléfono para jugar", "Turn your phone sideways to play"); document.body.append(e);
  const fin = Date.now() + 3800, reloj = setInterval(() => { if (Date.now() > fin || !parado()) { clearInterval(reloj); e.remove(); } }, 150);
}
if (HASH.has("prueba") && HASH.has("lado")) acuesta(true); // en la prueba se sabe desde antes de cargar
