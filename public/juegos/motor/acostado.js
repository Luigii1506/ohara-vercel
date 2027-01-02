// Parado o acostado en el teléfono. El juego se dibuja de un lado aunque el teléfono esté del otro: para verlo derecho hay que girarlo. Sirve igual con la rotación bloqueada y en la app
// instalada, que nunca giran solas; si el teléfono sí gira, se ve lo mismo.
// Quien gira es la página de afuera, no el juego: así recibe una pantalla acostada (o parada) de verdad y sus medidas y sus toques no cambian.
//   · Abierto dentro de /juegos se le pide a GameFrame (components/juegos/envivo/), que gira también la barra del live.
//   · Con el link directo se pasa a acostado.html, que hace lo mismo.
// Cómo empieza lo dice la sala (`lado`, desde motor/sala.js; en la prueba, `&lado=1`). En los juegos de `LIBRES`, cada quien lo cambia ahí mismo. Un juego nuevo no hace nada: solo verse bien de los dos lados.
const HASH = new URLSearchParams(location.hash.slice(1)), MIRA = HASH.has("obs") || HASH.has("ver"), TACTIL = matchMedia("(pointer: coarse)").matches, quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const T = (es, en) => (document.documentElement.lang === "en" ? en : es);
/** ¿Lo que está afuera sabe girarlo? (/juegos o acostado.html; una prueba abierta en Studio no) */
const MARCO = (() => { try { return parent !== window && frameElement?.dataset.gira !== undefined; } catch { return false; } })();
const LLAVE = "ohara-juegos-lado", JUEGO = location.pathname.split("/")[2];
/**
 * Juegos donde cada quien lo cambia desde su teléfono (dueño 2027-01-02, por ahora solo Marineford), con el botón de ./pantalla.js. Se guarda en ese teléfono, aparte por juego, y le gana a lo que
 * diga la sala. Mientras no escoja, «Acostado» vale solo en la app instalada; en el navegador, cuyas barras se comen la pantalla acostada, empieza como traiga el teléfono. Otro juego = su nombre aquí y en la primera línea de ./arranque.js (su link directo se abre de una vez adentro de acostado.html: cambiar de lado no vuelve a cargarlo).
 */
const LIBRES = ["marineford"];
export const sePuede = TACTIL && !MIRA && MARCO && LIBRES.includes(JUEGO);
const lee = () => { try { const v = JSON.parse(localStorage.getItem(LLAVE)); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
/** ¿Está abierta como app (instalada) y no en el navegador? */
const APP = (() => { try { return ["standalone", "fullscreen"].some((m) => parent.matchMedia(`(display-mode: ${m})`).matches) || parent.navigator.standalone === true; } catch { return false; } })();
let sala = false, mio = sePuede && typeof lee()[JUEGO] === "boolean" ? lee()[JUEGO] : null, va = null; // true = acostado · false = parado · null = como traiga el teléfono
function aplica() {
  const quiere = mio ?? (sala && (APP || !LIBRES.includes(JUEGO)) ? true : null); if (quiere === va || !TACTIL || MIRA) return; va = quiere;
  if (parent === window) { if (va) location.replace(`/juegos/motor/acostado.html#${location.pathname}${location.hash}`); return; }
  parent.postMessage({ ohara: "acuesta", on: va === true, parado: va === false }, location.origin); if (va !== null) setTimeout(pista, 150);
}
/** Lo que dice la sala. Se puede llamar en cada mensaje: solo hace algo cuando cambia. */
export function acuesta(on) { sala = on; aplica(); }
/** ¿Se está viendo acostado? */
export const acostado = () => innerWidth > innerHeight;
/** El otro lado, para este juego y este teléfono. */
export function gira() { mio = !acostado(); try { localStorage.setItem(LLAVE, JSON.stringify({ ...lee(), [JUEGO]: mio })); } catch { /* sin guardar: vale por esta vez */ } aplica(); }
/** «Gira tu teléfono», derecho para como lo trae ahorita. Se quita solo, o en cuanto el teléfono gira. */
function pista() {
  const ancho = acostado(), falta = () => acostado() === ancho && ancho !== parent.innerWidth > parent.innerHeight; if (!falta()) return; document.getElementById("gira")?.remove(); const e = document.createElement("div"); e.id = "gira";
  const vuelta = ancho ? -90 : parent.screen.orientation?.angle === 270 ? -90 : 90; // lo contrario de lo que giró la página de afuera
  e.innerHTML = `<style>#gira{position:fixed;z-index:70;left:50%;top:50%;transform:translate(-50%,-50%) rotate(${vuelta}deg);pointer-events:none;display:grid;justify-items:center;gap:12px;width:232px;padding:22px 18px 18px;border-radius:20px;background:#0d2340f2;box-shadow:0 0 0 3px #e9b83f,0 14px 40px #0008;color:#fff;font:800 21px/1.2 "Plus Jakarta Sans",system-ui,sans-serif;text-align:center;animation:gira 3.800s both}#gira svg{width:64px;height:64px;animation:gira-tel 1.9s ease-in-out 2 both}@keyframes gira{0%,100%{opacity:0}7%,90%{opacity:1}}@keyframes gira-tel{0%,22%{transform:rotate(${ancho ? 0 : 90}deg)}62%,100%{transform:rotate(${ancho ? -90 : 0}deg)}}</style><svg viewBox="0 0 48 48" fill="none" stroke="#e9b83f" stroke-width="3" stroke-linecap="round" aria-hidden="true"><rect x="13" y="4" width="22" height="40" rx="5"/><path d="M21 38h6"/></svg><span></span>`;
  if (quieto) e.style.animation = "none"; e.lastChild.textContent = ancho ? T("Gira tu teléfono para jugar", "Turn your phone sideways to play") : T("Endereza tu teléfono para jugar", "Turn your phone upright to play"); document.body.append(e);
  const fin = Date.now() + 3800, reloj = setInterval(() => { if (Date.now() > fin || !falta()) { clearInterval(reloj); e.remove(); } }, 150);
}
if (HASH.has("prueba") && HASH.has("lado")) sala = true; // en la prueba se sabe desde antes de cargar
aplica();
