// El botón de sonido (#mute), igual en todos los juegos: Música · Efectos · Voz de Ohara, cada uno por su lado (dueño 2026-12-26). La voz solo
// sale cuando el juego está abierto dentro de /juegos durante el live. Lo que elijas vale para todos los juegos.
// `botonera({ T, abrir, efectos })`: `abrir()` despierta el sonido (aquí mismo se llama al entrar, `despierta`) y `efectos(on)` los prende o apaga. En OBS no se usa.
import { ponMusica } from "./habla.js";
import { despierta, suena } from "./sonido.js";
const lee = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, guarda = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } };
const LLAVE = { musica: "ohara-juegos-musica", efectos: "ohara-juegos-efectos" };
const ICONO = {
  musica: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  efectos: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 8.500a5 5 0 0 1 0 7"/>',
  voz: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm0 0a9 9 0 0 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z"/>',
};
const CSS = `#sonidos{position:fixed;z-index:60;width:248px;max-width:calc(100vw - 20px);padding:6px;border-radius:14px;background:#0d2340;border:2px solid #ffffff40;color:#fff;box-shadow:0 10px 30px #0007;font:700 16px/1.25 "Plus Jakarta Sans",system-ui,sans-serif}#sonidos[hidden]{display:none}
#sonidos button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:50px;padding:0 10px;border-radius:10px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#sonidos button[hidden]{display:none}
#sonidos button:focus-visible{outline:3px solid #fff;outline-offset:-3px}#sonidos svg{width:22px;height:22px;flex:none}#sonidos b{flex:1;font-weight:700}
#sonidos i{position:relative;flex:none;width:46px;height:27px;border-radius:14px;background:#ffffff38;transition:background .15s}#sonidos i::after{content:"";position:absolute;left:3px;top:3px;width:21px;height:21px;border-radius:50%;background:#fff;transition:transform .15s}
#sonidos [aria-checked=true] i{background:#e9b83f}#sonidos [aria-checked=true] i::after{transform:translateX(19px)}#sonidos [aria-checked=false] svg{opacity:.55}@media(prefers-reduced-motion:reduce){#sonidos i,#sonidos i::after{transition:none}}
#oye{position:fixed;z-index:59;pointer-events:none;padding:7px 12px;border-radius:10px;background:#e9b83f;color:#0d2340;font:800 15px/1.2 "Plus Jakarta Sans",system-ui,sans-serif;box-shadow:0 4px 14px #0006}`;
export function botonera({ T, abrir, efectos }) {
  const boton = document.getElementById("mute"), caja = document.createElement("div"), filas = {};
  // Quien tenía todo callado con el botón de antes sigue con todo callado.
  const antes = lee("ohara-juegos-mudo") === "1" || lee("ohara-mar-mute") === "1", va = { musica: true, efectos: true, voz: null };
  for (const k of ["musica", "efectos"]) { const v = lee(LLAVE[k]); va[k] = v === null ? !antes : v === "1"; }
  caja.id = "sonidos"; caja.hidden = true; caja.setAttribute("role", "group"); caja.setAttribute("aria-label", T("Sonido", "Sound"));
  const css = document.createElement("style"); css.textContent = CSS; document.head.append(css);
  const pinta = () => {
    for (const k in filas) { filas[k].hidden = va[k] === null; filas[k].setAttribute("aria-checked", String(va[k] === true)); }
    boton.classList.toggle("off", !va.musica && !va.efectos);
  };
  const aplica = () => { ponMusica(va.musica); efectos(va.efectos); pinta(); };
  for (const [k, texto] of [["musica", T("Música", "Music")], ["efectos", T("Efectos", "Sound effects")], ["voz", T("Voz de Ohara", "Ohara’s voice")]]) {
    const b = (filas[k] = document.createElement("button")); b.type = "button"; b.setAttribute("role", "switch");
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONO[k]}</svg><b></b><i></i>`; b.children[1].textContent = texto;
    b.addEventListener("click", () => {
      va[k] = !va[k];
      // Directo y en el mismo toque: el iPhone no deja sonar nada que llegue después.
      if (k === "voz") { window.oharaVoz?.(va.voz); return pinta(); }
      guarda(LLAVE[k], va[k] ? "1" : "0"); abrir(); aplica();
    });
    caja.append(b);
  }
  document.body.append(caja);
  const cierra = () => { caja.hidden = true; boton.setAttribute("aria-expanded", "false"); };
  const abre = () => {
    caja.hidden = false; boton.setAttribute("aria-expanded", "true"); const r = boton.getBoundingClientRect(), izq = r.left + r.width / 2 < innerWidth / 2;
    caja.style.top = `${Math.max(8, Math.min(r.bottom + 8, innerHeight - caja.offsetHeight - 8))}px`; caja.style.left = izq ? `${Math.max(10, r.left)}px` : "auto"; caja.style.right = izq ? "auto" : `${Math.max(10, innerWidth - r.right)}px`;
  };
  boton.setAttribute("aria-label", T("Sonido", "Sound")); boton.setAttribute("aria-expanded", "false"); boton.removeAttribute("aria-pressed");
  boton.addEventListener("click", (e) => { abrir(); if (e.detail) boton.blur(); caja.hidden ? abre() : cierra(); });
  // Lo que se toca aquí no es una jugada; tocar afuera lo cierra y sí cuenta como jugada.
  for (const n of ["pointerdown", "pointerup", "touchstart", "keydown"]) caja.addEventListener(n, (e) => { if (n !== "keydown" || e.key !== "Escape") e.stopPropagation(); }, { passive: true });
  document.addEventListener("pointerdown", (e) => { if (!caja.hidden && !boton.contains(e.target)) cierra(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !caja.hidden) { cierra(); boton.focus(); } }); addEventListener("resize", cierra);
  addEventListener("message", (e) => { if (e.origin === location.origin && e.data?.ohara === "habla" && typeof e.data.voz === "boolean") { va.voz = e.data.voz; pinta(); } });
  // Lo cambió en el juego que se abre adentro de «La ruta del Grand Line».
  addEventListener("storage", (e) => { for (const k in LLAVE) if (e.key === LLAVE[k]) { va[k] = e.newValue !== "0"; aplica(); } });
  // El teléfono todavía no lo deja sonar: se dice junto al botón y se quita con el primer toque (o solo, para no estorbar).
  const pide = () => {
    if (suena() || (!va.musica && !va.efectos) || !boton.offsetParent && getComputedStyle(boton).position !== "fixed") return; if (!boton.getBoundingClientRect().width) return;
    const aviso = document.createElement("div"); aviso.id = "oye"; aviso.textContent = T("Toca para oír", "Tap for sound"); document.body.append(aviso);
    const junto = () => { const r = boton.getBoundingClientRect(), izq = r.left + r.width / 2 < innerWidth / 2; aviso.style.top = `${r.top + (r.height - aviso.offsetHeight) / 2}px`; aviso.style[izq ? "left" : "right"] = `${izq ? r.right + 8 : innerWidth - r.left + 8}px`;
      const q = document.getElementById("pantalla")?.getBoundingClientRect(), v = aviso.getBoundingClientRect(); if (q?.width && v.left < q.right && v.right > q.left && v.top < q.bottom && v.bottom > q.top) { aviso.style.right = `${innerWidth - q.left + 8}px`; aviso.style.maxWidth = `${q.left - 16}px`; aviso.style.textAlign = "center"; } }; junto(); // el botón puede cambiar de lugar cuando sale el marcador
    const fin = Date.now() + 9000, reloj = setInterval(() => { if (suena() || Date.now() > fin) { clearInterval(reloj); aviso.remove(); } else junto(); }, 150);
  };
  aplica(); despierta(abrir); setTimeout(pide, 1200); return { aplica };
}
