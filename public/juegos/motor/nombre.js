// El nombre de cada quien en los juegos (dueño 2026-12-27: «debemos de poder saber quién está jugando»). TODO personaje que alguien juega lleva
// el suyo, siempre a la vista y completo: el que no cabe en un renglón se parte en dos (nunca «ROCIOBIG…»).
const css = document.createElement("style");
css.textContent = `b.nombre{white-space:normal!important;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;text-overflow:clip}
b.nombre.largo{line-height:1.08!important}
.tag.justo{padding-left:2px!important;padding-right:2px!important}.tag.justo b{letter-spacing:-.02em}.tag b.nombre{text-align:center}
.row small{max-width:min(39vw,180px);text-align:right;text-wrap:balance}.row b.nombre.muy{font-size:clamp(11.5px,1.2vw,14px)}
@media(max-height:480px){.row b.nombre.largo{font-size:14px}.row b.nombre.muy{font-size:12px}.row small{font-size:12.5px!important}}`;
document.head.append(css);

/** El que ni en dos renglones cabe en su etiqueta se hace un poco más chico (nunca menos de 9 px). Se vuelve a medir si cambia de tamaño. */
const pincel = document.createElement("canvas").getContext("2d"), mide = new ResizeObserver((list) => { for (const e of list) ajusta(e.target); });
function ajusta(tag) {
  const b = tag.querySelector("b.nombre"); if (!b || !tag.clientWidth) return; b.style.fontSize = ""; tag.classList.remove("justo");
  const f = getComputedStyle(b), t = getComputedStyle(tag), base = parseFloat(f.fontSize), max = t.maxWidth.endsWith("px") ? parseFloat(t.maxWidth) - tag.offsetWidth + tag.clientWidth : tag.clientWidth;
  const libre = () => max - parseFloat(t.paddingLeft) - parseFloat(t.paddingRight) - parseFloat(f.paddingLeft) - parseFloat(f.paddingRight);
  pincel.font = `${f.fontWeight} ${base}px ${f.fontFamily}`; const need = Math.max(...b.dataset.partes.split("|").map((s) => pincel.measureText(s).width)) * 1.03 + 2;
  if (need <= libre()) return;
  tag.classList.add("justo"); if (need > libre()) b.style.fontSize = `${Math.max(9, (base * libre()) / need)}px`; // primero le quita orilla, luego letra
}
document.fonts.ready.then(() => document.querySelectorAll(".tag").forEach(ajusta)); document.fonts.addEventListener("loadingdone", () => document.querySelectorAll(".tag").forEach(ajusta)); // medido con la letra de verdad
/** Vigila la etiqueta (`.tag`) para que su nombre siempre quepa. */
export const cuida = (tag) => (mide.observe(tag), tag);

/**
 * El podio: la cámara se acerca a quien ganó, pero a los lados se ven otras. Cada una conserva su nombre mientras salga en cuadro, sin meterse
 * detrás de la tabla. La muestra y regresa dónde va el centro de la etiqueta y su orilla de arriba; o la esconde y regresa null si esa ya no sale en cuadro.
 */
export function enPodio(tag, x, y) {
  const p = document.getElementById("panel"), r = p && !p.hidden ? p.getBoundingClientRect() : null, wide = innerWidth >= innerHeight, right = wide && r ? r.left : innerWidth, bottom = !wide && r ? r.top : innerHeight;
  tag.hidden = !(x > -30 && x < right + 30); if (tag.hidden) return null; const w = tag.offsetWidth / 2 + 4;
  return [Math.min(right - w, Math.max(w, x)), Math.min(y, bottom - tag.offsetHeight - 6)];
}

export const corto = (name) => String(name ?? "").replace(/^@/, "");

/** Dónde partirlo: tras un guion o punto, o donde empieza otra palabra (Santiago|Aguilar24), lo más cerca de la mitad; si no hay, a la mitad. */
function corte(s) {
  const mid = s.length / 2; let best = Math.ceil(mid), far = s.length * 0.3;
  for (let i = 2; i < s.length - 1; i++) if (/[_.\-]/.test(s[i - 1]) || (/[a-záéíóúñ]/.test(s[i - 1]) && /[A-ZÁÉÍÓÚÑ0-9]/.test(s[i]))) if (Math.abs(i - mid) < far) { far = Math.abs(i - mid); best = i; }
  return best;
}
/** `<b>` con el nombre, listo para la etiqueta (`arroba` = con su @, para la tabla del final). */
export function nombre(name, arroba = false) {
  const s = arroba ? String(name ?? "") : corto(name), b = document.createElement("b"); b.className = `nombre${s.length > 9 ? " largo" : ""}${s.length > 15 ? " muy" : ""}`; b.dataset.partes = s;
  if (s.length > 9) { const k = corte(s); b.dataset.partes = `${s.slice(0, k)}|${s.slice(k)}`; b.append(s.slice(0, k), document.createElement("wbr"), s.slice(k)); } else b.textContent = s;
  return b;
}
