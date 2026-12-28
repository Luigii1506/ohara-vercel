// El medidor de miedo (dueño 2026-12-28: «agrega un medidor de miedo o algo así para saber si me la juego o no»).
// Dice qué tan probable es que Moria despierte si sigues UN cuarto más. Sale solo de lo que todos ven (la señal, el cuarto y la dificultad):
// el teléfono no sabe en qué cuarto va a despertar, así que esto es una probabilidad de verdad, no una pista.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/** 0 a 1: la probabilidad de que despierte en el cuarto que sigue. `nivel` = una fila de NIVEL (thriller-reglas.js). */
export function riesgo(nivel, cuarto, senal) {
  const { riesgo: r, avisa } = nivel, h = (k) => (k > r.length ? 1 : r[k - 1]), ya = h(cuarto), luego = (1 - ya) * h(cuarto + 1), pesos = [ya, luego, 1 - ya - luego].map((p, i) => p * avisa[i][senal]), todo = pesos.reduce((a, b) => a + b, 0);
  return todo > 0 ? pesos[0] / todo : ya;
}
/** 0 sin miedo · 1 poco · 2 mucho · 3 pánico. De aquí salen el color, la cara de Perona y lo que aconseja. */
export const miedo = (p) => (p < 0.1 ? 0 : p < 0.3 ? 1 : p < 0.6 ? 2 : 3);

const FANTASMA = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4C13 4 8 12 8 22v20l5-4 5 5 6-5 6 5 5-5 5 4V22C40 12 35 4 24 4Z" fill="#fff" stroke="#120a22" stroke-width="3.4" stroke-linejoin="round"/><g class="f0"><path d="M15 20q3-4 6 0M27 20q3-4 6 0" fill="none" stroke="#120a22" stroke-width="2.8" stroke-linecap="round"/><path d="M18 26q6 7 12 0Z" fill="#ff7a9c" stroke="#120a22" stroke-width="2.4" stroke-linejoin="round"/></g><g class="f1"><ellipse cx="18" cy="20" rx="2.6" ry="3.6"/><ellipse cx="30" cy="20" rx="2.6" ry="3.6"/><circle cx="24" cy="29" r="2.6"/></g><g class="f2"><path d="M13.500 15l6-2.500M34.500 15l-6-2.500" stroke="#120a22" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="18" cy="20.500" rx="2.700" ry="3.600"/><ellipse cx="30" cy="20.500" rx="2.700" ry="3.600"/><path d="M17 30q2.300-3.500 4.700 0t4.700 0 4.700 0" fill="none" stroke="#120a22" stroke-width="2.6" stroke-linecap="round"/></g><g class="f3"><path d="M13.500 16l7 4-7 4M34.500 16l-7 4 7 4" fill="none" stroke="#120a22" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="24" cy="31.500" rx="5.200" ry="6" fill="#c2264d" stroke="#120a22" stroke-width="2.4"/></g></svg>`;

export function crearMedidor({ T, calm }) {
  const caja = document.getElementById("miedo"), aguja = el("i", { className: "aguja", innerHTML: FANTASMA }), tapa = el("i", { className: "tapa" }), nombre = el("b"), dato = el("span");
  caja.append(el("div", { className: "dice" }, nombre, dato), el("div", { className: "barra" }, tapa, aguja)); caja.setAttribute("role", "meter"); caja.setAttribute("aria-label", T("Medidor de miedo", "Fear meter")); caja.setAttribute("aria-valuemin", "0"); caja.setAttribute("aria-valuemax", "100");
  const NOMBRES = [T("Sin miedo", "No fear"), T("Poco miedo", "A little scary"), T("Mucho miedo", "Very scary"), T("¡¡Pánico!!", "Panic!!")], pon = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  let x = 0, vel = 0, meta = 0, tiembla = 0, clase = "", bajo = false;
  return {
    /** ¿A la vista? Escondido sigue ocupando su lugar, para que la cámara no brinque. */
    muestra(on) { if (bajo !== on) { bajo = on; caja.classList.toggle("fue", !on); } },
    /** `p` = 0 a 1, o null si todavía no se sabe · `texto` y `chico` cambian lo que dice. */
    marca(p, { texto, chico, nervios = 0 } = {}) {
      const b = p === null ? -1 : miedo(p), n = p === null ? 0 : Math.max(1, Math.round(p * 100)); meta = p ?? 0; tiembla = calm ? 0 : Math.max(nervios, b === 3 ? 0.9 : b === 2 ? 0.35 : 0);
      if (clase !== `b${b}`) { caja.classList.remove(clase || "x"); clase = `b${b}`; caja.classList.add(clase); } pon(nombre, texto ?? NOMBRES[b] ?? ""); pon(dato, chico ?? T(`${n} % de que despierte`, `${n}% he wakes up`)); caja.setAttribute("aria-valuenow", String(n));
    },
    /** Un cuadro: la aguja llega con resorte y tiembla más mientras más miedo da. */
    mueve(dt, ms) {
      if (calm) x = meta; else for (let t = Math.min(dt, 0.05); t > 0; t -= 0.008) { const h = Math.min(t, 0.008); vel += ((meta - x) * 150 - vel * 13) * h; x += vel * h; }
      const q = Math.min(1, Math.max(0, x + (Math.sin(ms / 31) + Math.sin(ms / 19)) * 0.006 * tiembla)); aguja.style.left = `${q * 100}%`; aguja.style.rotate = `${(vel * 9 + Math.sin(ms / 27) * 5 * tiembla).toFixed(1)}deg`; tapa.style.left = `${q * 100}%`;
    },
  };
}
