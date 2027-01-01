// Las cartas y qué mano gana. Puro, sin azar ni dibujo: lo usan las reglas (en la sala), el teléfono («Tienes: par de reyes») y las pruebas.
// Una carta es un número de 0 a 51: valor = c >> 2 (0 = 2 … 12 = as) y palo = c & 3 (0 espadas, 1 corazones, 2 diamantes, 3 tréboles).
export const valor = (c) => c >> 2, palo = (c) => c & 3;
export const ESCALERA_REAL = 9, ESCALERA_COLOR = 8, POKER = 7, FULL = 6, COLOR = 5, ESCALERA = 4, TERCIA = 3, DOS_PARES = 2, PAR = 1, ALTA = 0;

/** La carta más alta de la escalera que hay en esa máscara de valores, o −1. El as también vale 1. */
const escalera = (m) => { for (let a = 12; a >= 4; a--) if (((m >> (a - 4)) & 31) === 31) return a; return (m & 0b1000000001111) === 0b1000000001111 ? 3 : -1; };
/** Los `n` valores más altos de la máscara, pegados en un número (base 16). */
const altas = (m, n) => { let k = 0; for (let a = 12; a >= 0 && n; a--) if ((m >> a) & 1) { k = k * 16 + a; n--; } return k; };
const pega = (cat, k) => cat * 1048576 + k; // 16^5: la categoría siempre manda

/** Qué tanto vale la mejor mano de 5 entre esas cartas (de 5 a 7). Más alto gana; igual = empate. */
export function evalua(cartas) {
  const veces = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], porPalo = [0, 0, 0, 0], cuantas = [0, 0, 0, 0]; let todas = 0;
  for (const c of cartas) { const v = c >> 2, p = c & 3; veces[v]++; porPalo[p] |= 1 << v; cuantas[p]++; todas |= 1 << v; }
  const color = cuantas.findIndex((n) => n >= 5);
  if (color >= 0) { const e = escalera(porPalo[color]); if (e >= 0) return pega(e === 12 ? ESCALERA_REAL : ESCALERA_COLOR, e); }
  let cuatro = -1, tercia = -1, par = -1, par2 = -1;
  for (let a = 12; a >= 0; a--) { const n = veces[a]; if (n === 4) cuatro = Math.max(cuatro, a); else if (n === 3 && tercia < 0) tercia = a; else if (n >= 2) { if (par < 0) par = a; else if (par2 < 0) par2 = a; } }
  if (cuatro >= 0) return pega(POKER, cuatro * 16 + altas(todas & ~(1 << cuatro), 1));
  if (tercia >= 0 && par >= 0) return pega(FULL, tercia * 16 + par);
  if (color >= 0) return pega(COLOR, altas(porPalo[color], 5));
  const e = escalera(todas); if (e >= 0) return pega(ESCALERA, e);
  if (tercia >= 0) return pega(TERCIA, tercia * 256 + altas(todas & ~(1 << tercia), 2));
  if (par2 >= 0) return pega(DOS_PARES, par * 256 + par2 * 16 + altas(todas & ~(1 << par) & ~(1 << par2), 1));
  if (par >= 0) return pega(PAR, par * 4096 + altas(todas & ~(1 << par), 3));
  return pega(ALTA, altas(todas, 5));
}
export const categoria = (v) => Math.floor(v / 1048576);

/** Cuáles 5 cartas forman esa mano (para iluminarlas). Con menos de 5, las que hacen el par o la tercia. */
export function mejores(cartas) {
  if (cartas.length <= 5) { const n = {}; for (const c of cartas) n[c >> 2] = (n[c >> 2] ?? 0) + 1; return cartas.length === 5 ? [...cartas] : cartas.filter((c) => n[c >> 2] > 1); }
  const meta = evalua(cartas), n = cartas.length;
  for (let a = 0; a < n; a++) for (let b = n === 7 ? a + 1 : n; b < (n === 7 ? n : n + 1); b++) { const cinco = cartas.filter((_, i) => i !== a && i !== b); if (cinco.length === 5 && evalua(cinco) === meta) return cinco; }
  return [...cartas].slice(0, 5);
}
/** Las que de verdad arman la mano: en un par, solo el par (las otras tres son de relleno). */
export function claves(cartas) {
  const cinco = mejores(cartas); if (cinco.length < 5) return cinco; const cat = categoria(evalua(cinco)); if (cat >= ESCALERA && cat !== POKER) return cinco; const n = {}; for (const c of cinco) n[c >> 2] = (n[c >> 2] ?? 0) + 1;
  return cat === ALTA ? [cinco.reduce((a, b) => (b >> 2 > a >> 2 ? b : a))] : cinco.filter((c) => n[c >> 2] > 1);
}

const UNO = { es: ["dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "J", "Q", "K", "as"], en: ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king", "ace"] };
const VARIOS = { es: ["doses", "treses", "cuatros", "cincos", "seises", "sietes", "ochos", "nueves", "dieces", "J", "Q", "K", "ases"], en: ["twos", "threes", "fours", "fives", "sixes", "sevens", "eights", "nines", "tens", "jacks", "queens", "kings", "aces"] };
/** Cómo se dice, con palabras de todos los días. */
export function dice(v, lang = "es") {
  const cat = categoria(v), k = v % 1048576, U = UNO[lang], M = VARIOS[lang], es = lang === "es", d = (i) => Math.floor(k / 16 ** i) % 16;
  switch (cat) {
    case ESCALERA_REAL: return es ? "Escalera real" : "Royal flush";
    case ESCALERA_COLOR: return es ? "Escalera de color" : "Straight flush";
    case POKER: return es ? `Póker de ${M[d(1)]}` : `Four ${M[d(1)]}`;
    case FULL: return es ? `Full de ${M[d(1)]} y ${M[d(0)]}` : `Full house, ${M[d(1)]} over ${M[d(0)]}`;
    case COLOR: return es ? "Color" : "Flush";
    case ESCALERA: return es ? `Escalera al ${U[d(0)]}` : `Straight to the ${U[d(0)]}`;
    case TERCIA: return es ? `Tercia de ${M[d(2)]}` : `Three ${M[d(2)]}`;
    case DOS_PARES: return es ? `Dos pares: ${M[d(2)]} y ${M[d(1)]}` : `Two pair, ${M[d(2)]} and ${M[d(1)]}`;
    case PAR: return es ? `Par de ${M[d(3)]}` : `Pair of ${M[d(3)]}`;
    default: return es ? `Carta alta: ${U[d(4)]}` : `${U[d(4)][0].toUpperCase()}${U[d(4)].slice(1)} high`;
  }
}
/** Lo que traes con tus dos cartas y las que van en la mesa, también antes de que salga ninguna. */
export function tienes(mias, mesa, lang = "es") {
  if (mesa.length >= 3) return dice(evalua([...mias, ...mesa]), lang);
  const [a, b] = mias.map(valor); return a === b ? (lang === "es" ? `Par de ${VARIOS.es[a]}` : `Pair of ${VARIOS.en[a]}`) : dice(pega(ALTA, Math.max(a, b) * 65536), lang);
}

/**
 * Con todas las cartas boca arriba: de cada 100 veces, cuántas gana cada quien (un empate se reparte). Exacto si faltan una o dos cartas; si faltan más, con
 * muchas pruebas y siempre las mismas (`semilla`), para que en todas las pantallas salga igual.
 */
export function chances(manos, mesa, fuera = [], semilla = 7) {
  const usadas = new Set([...manos.flat(), ...mesa, ...fuera]), quedan = []; for (let c = 0; c < 52; c++) if (!usadas.has(c)) quedan.push(c);
  const gana = manos.map(() => 0); let total = 0;
  const prueba = (extra) => { const t = [...mesa, ...extra], v = manos.map((m) => evalua([...m, ...t])), top = Math.max(...v), n = v.filter((x) => x === top).length; v.forEach((x, i) => { if (x === top) gana[i] += 1 / n; }); total++; };
  const faltan = 5 - mesa.length;
  if (faltan === 0) prueba([]); else if (faltan === 1) for (const c of quedan) prueba([c]); else if (faltan === 2) { for (let a = 0; a < quedan.length; a++) for (let b = a + 1; b < quedan.length; b++) prueba([quedan[a], quedan[b]]); }
  else { let r = semilla >>> 0; const al = (n) => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return Math.floor((r / 4294967296) * n); }; for (let k = 0; k < 1500; k++) { const saca = []; while (saca.length < faltan) { const c = quedan[al(quedan.length)]; if (!saca.includes(c)) saca.push(c); } prueba(saca); } }
  const pct = gana.map((g) => Math.round((g / total) * 100)); return pct;
}
