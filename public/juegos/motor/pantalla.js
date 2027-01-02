// Dos botones para acomodar la pantalla, siempre a la vista durante el juego (dueño 2027-01-02: «que cada jugador pueda cambiar si jugar parado o acostado» y «una forma de ocultar y aparecer el chat y
// lo de la voz para tener más espacio»). Por ahora solo en La batalla de Marineford.
//   · Girar: solo en el teléfono (./acostado.js). Cada teléfono recuerda el suyo, aparte por juego.
//   · Chat: solo durante el live, abierto dentro de /juegos (components/juegos/envivo/GameFrame.tsx): quita o regresa la barra con los comentarios y la voz. Lo que se oye no cambia: eso es el botón de sonido.
// `pantalla({ T, caja })` mete los botones en `caja`; dónde va la caja lo dice cada juego. Otro juego: `LIBRES` de ./acostado.js, `CHAT_OPTIONAL` de GameFrame y esto.
import { acostado, gira, sePuede } from "./acostado.js";
const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const GIRA = SVG('<rect x="7.500" y="3" width="9" height="18" rx="2.200" transform="rotate(-45 12 12)"/><path d="M14.500 2.500a8.500 8.500 0 0 1 7 7m0-3.200v3.200h-3.200M9.500 21.500a8.500 8.500 0 0 1-7-7m0 3.200v-3.200h3.200"/>');
const CHAT = SVG('<path d="M20.500 11.500a8 7.500 0 0 1-8 7.500H11l-5 3v-4.600a7.500 7.500 0 0 1-2.500-5.900A8 7.500 0 0 1 11.500 4h1a8 7.500 0 0 1 8 7.500z"/><path class="no" d="M3 3l18 18"/>');
export function pantalla({ T, caja }) {
  const hazlo = (id, svg, toca) => { const b = document.createElement("button"); b.id = id; b.type = "button"; b.hidden = true; b.innerHTML = svg; b.addEventListener("click", () => { b.blur(); toca(); }); caja.append(b); return b; };
  const di = (b, t) => { b.setAttribute("aria-label", t); b.title = t; };
  if (sePuede) { const b = hazlo("voltea", GIRA, gira), pinta = () => di(b, acostado() ? T("Jugar parado", "Play upright") : T("Jugar acostado", "Play sideways")); b.hidden = false; pinta(); addEventListener("resize", pinta); }
  let ve = null; const c = hazlo("chat", CHAT, () => window.oharaChat?.(!ve));
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== parent || e.data?.ohara !== "habla" || !("chat" in e.data)) return;
    ve = e.data.chat; c.hidden = typeof ve !== "boolean"; c.classList.toggle("off", ve === false); c.setAttribute("aria-pressed", String(ve === true)); di(c, ve ? T("Ocultar el chat y la voz", "Hide the chat and voice") : T("Ver el chat y la voz", "Show the chat and voice"));
  });
}
