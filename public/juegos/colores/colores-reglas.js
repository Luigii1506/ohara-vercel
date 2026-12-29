// Reglas de «La trampa de colores» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 pintores en Little Garden. La isla empieza en blanco y Ohara chan de Miss Goldenweek quiere verla bonita: pinta de TU color y tapa el de los demás.
//   · Caminas y pintas solo por donde pasas. Sobre tu color vas más rápido; hacia el de otro, más lento.
//   · Un solo botón: Rodillazo. Manda volando al rival y deja una mancha grande de TU color donde cae.
//   · Si das una vuelta completa y encierras un pedazo con tu color, se llena todo. La orilla de la isla no cierra: la vuelta la tienes que dar tú.
//   · Los botes de Miss Goldenweek (sus Trampas de Colores): Arcoíris = explosión de tu color · Amarillo, risa = al rival más cercano y a todos los que estén cerca les
//     da un ataque de risa y no se pueden mover · Azul, tristeza = lo mismo, pero lloran y caminan lentísimo. En Fácil solo sale el arcoíris.
//   · Difícil: cruzan dinosaurios que tumban y se llevan la pintura (avisan con su raya). Extremo: estampidas y rocas del volcán que la queman (avisan con un círculo).
//   · Los últimos `LOCURA` ms truena el volcán: todos corren más y se esconden los porcentajes.
//   · GANA QUIEN TENGA MÁS PISO DE SU COLOR al terminar: `score` = cuántos cuadritos son suyos, siempre lo que se ve. Si empatan, quien tenga más piso junto al mantel
//     de Miss Goldenweek.
//   · Sacrificio: los dos que vuelan regresan a los `REGRESA` ms; su pintura se queda. Uno por partida.
//
// Nadie manda su posición ni qué pintó: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = un rodillazo }. Igual que en Davy Back: la sala lo forma en
// `cola`, espera `GRACIA` y `cuenta` avanza el juego en pasos de `PASO`; es la MISMA cuenta en la sala y en cada teléfono, así cada quien ve su pintura al instante y
// siempre acaba en lo mismo. El piso viaja apretado (`aprieta`). Lo que va a salir (`rng`, `prox…`) nunca sale en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "colores", MIN = 2, MAX = 4, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.1;
/** Cada cuadrito del piso, qué tan ancha es la brocha (radio) y las esquinas redondas de la isla. El centro de cada quien no pasa de `MARGEN` de la orilla. */
export const CELDA = 0.4, BROCHA = 0.52, ESQUINA = 2.4, MARGEN = 0.25;
/** Sobre tu color, sobre lo blanco y hacia el color de otro. Triste y con el volcán. */
export const MIO = 1.16, AJENO = 0.76, TRISTE = 0.45, PRISA = 1.28;
/** Los botes: qué tan cerca se agarran, hasta dónde llega su efecto, cuánto dura cada uno y qué tan grande es la explosión. */
export const ARCOIRIS = 0, RISA = 1, TRISTEZA = 2, AGARRA = 0.95, RADIO = 3.4, RIE = 1900, LLORA = 3200, EXPLOTA = 2.15, MANCHA = 1.3;
/** El rodillazo: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no le pueden volver a pegar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.6, ATRAS_PEGA = 1.05, EMPUJE = 2.9, VUELO = 460, MAREO = 1050, INMUNE = 1700, ENFRIA = 1000, AMAGO = 190;
/** Los dinosaurios: qué tan anchos, qué tan rápido corren y cuánto avisan. Las rocas del volcán: su círculo y cuánto avisan. */
export const BICHO = 1, CORRE = 7.5, AVISA_BICHO = 1600, ROCA = 1.45, AVISA = 1500;
export const LOCURA = 15_000, REGRESA = 3500, SIGUE = 2600;
/** La entrada: la isla en blanco con el nombre · Miss Goldenweek · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2400, miss: 3000, muestra: 8800 }, INTRO = TOMAS.lugar + TOMAS.miss + TOMAS.muestra;
/** Al final se cuenta el piso con barras que suben. */
export const FIN = 6400;
/** Un bote tarda esto en caer. `PREVIO` = cuánto antes de que se asome ya lo saben los teléfonos: así nada aparece a media caída. */
export const CAE = 1200, PREVIO = 750;
/** Cada cuánto se cuenta (ms), cuánto espera la sala a que llegue lo de todos, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 500;
/** Cuánto se guarda lo que acaba de pasar. */
const BORRA = 1600;

/** a, b = la mitad del ancho y del largo de la isla (parada, para que quepa completa en un teléfono) · bote, bicho, roca = cada cuántos segundos sale uno (0 = nunca) ·
 *  tipos = qué botes hay · manada = cuántos dinosaurios juntos. Siempre menos de 1,000 cuadritos: así dos cuentas distintas nunca se leen igual con un decimal. */
export const NIVEL = {
  1: { a: 4.4, b: 5.6, dura: 70, bote: 9, tipos: [ARCOIRIS], bicho: 0, manada: 0, roca: 0 },
  2: { a: 5, b: 6.6, dura: 75, bote: 6.5, tipos: [ARCOIRIS, RISA, TRISTEZA], bicho: 0, manada: 0, roca: 0 },
  3: { a: 5, b: 6.6, dura: 75, bote: 6.5, tipos: [ARCOIRIS, RISA, TRISTEZA], bicho: 10, manada: 1, roca: 0 },
  4: { a: 5.2, b: 7, dura: 75, bote: 6, tipos: [ARCOIRIS, RISA, TRISTEZA], bicho: 11, manada: 2, roca: 5 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
export const riendo = (p, t) => t < p.rie;
export const triste = (p, t) => t < p.llora;
export const locura = (s, t) => t >= s.until - LOCURA;

// ---------- El piso ----------
/** Lo que mide el piso de cada nivel: columnas, renglones, cuáles cuadritos son isla y cuántos son. */
const PISOS = new Map();
export function piso(level) {
  let g = PISOS.get(level); if (g) return g; const { a, b } = NIVEL[level], W = Math.round((2 * a) / CELDA), H = Math.round((2 * b) / CELDA), isla = new Uint8Array(W * H); let total = 0;
  for (let k = 0; k < W * H; k++) { const x = Math.abs(((k % W) + 0.5) * CELDA - a) - (a - ESQUINA), z = Math.abs((Math.floor(k / W) + 0.5) * CELDA - b) - (b - ESQUINA); if (x <= 0 || z <= 0 || Math.hypot(x, z) <= ESQUINA) { isla[k] = 1; total++; } }
  g = { W, H, a, b, isla, total, visto: new Uint8Array(W * H), pila: new Int32Array(W * H * 2) }; PISOS.set(level, g); return g;
}
export const centro = (g, k) => ({ x: ((k % g.W) + 0.5) * CELDA - g.a, z: (Math.floor(k / g.W) + 0.5) * CELDA - g.b });
/** Qué cuadrito hay ahí (−1 = afuera de la isla). */
export function cuadro(g, x, z) { const c = Math.floor((x + g.a) / CELDA), r = Math.floor((z + g.b) / CELDA); if (c < 0 || r < 0 || c >= g.W || r >= g.H) return -1; const k = r * g.W + c; return g.isla[k] ? k : -1; }
/** El piso apretado para mandarlo: de quién es y cuántos seguidos (hasta 35), en dos letras. 0 = en blanco, 1–4 = de quién. */
export function aprieta(m) { if (typeof m === "string") return m; let o = ""; for (let i = 0; i < m.length; ) { let n = 1; while (n < 35 && i + n < m.length && m[i + n] === m[i]) n++; o += m[i] + n.toString(36); i += n; } return o; }
export function abre(t) { if (typeof t !== "string") return t; const m = []; for (let i = 0; i < t.length; i += 2) { const v = t.charCodeAt(i) - 48; for (let n = parseInt(t[i + 1], 36); n > 0; n--) m.push(v); } return m; }
/** Pinta un círculo del color de `i` (−1 = lo deja en blanco). Regresa cuántos cuadritos cambiaron. */
function pinta(s, i, x, z, radio) {
  const g = piso(s.level), v = i + 1, c0 = Math.max(0, Math.floor((x - radio + g.a) / CELDA)), c1 = Math.min(g.W - 1, Math.floor((x + radio + g.a) / CELDA)), r0 = Math.max(0, Math.floor((z - radio + g.b) / CELDA)), r1 = Math.min(g.H - 1, Math.floor((z + radio + g.b) / CELDA)); let n = 0;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = r * g.W + c; if (!g.isla[k] || s.mapa[k] === v) continue; const dx = (c + 0.5) * CELDA - g.a - x, dz = (r + 0.5) * CELDA - g.b - z; if (dx * dx + dz * dz > radio * radio) continue; toma(s, k, v); n++; }
  return n;
}
function toma(s, k, v) { const antes = s.mapa[k]; if (antes) s.players[antes - 1].score -= 1; if (v) s.players[v - 1].score += 1; s.mapa[k] = v; }
/** Lo que quedó encerrado por su color se llena: todo lo que no alcanza la orilla sin pisarlo. */
function encierra(s, i, t) {
  const g = piso(s.level), { W, H, isla, visto, pila } = g, v = i + 1, m = s.mapa; let n = 0; visto.fill(0);
  const entra = (k) => { if (isla[k] && !visto[k] && m[k] !== v) { visto[k] = 1; pila[n++] = k; } };
  for (let k = 0; k < W * H; k++) { if (!isla[k]) continue; const c = k % W; if (c === 0 || c === W - 1 || k < W || k >= W * (H - 1) || !isla[k - 1] || !isla[k + 1] || !isla[k - W] || !isla[k + W]) entra(k); }
  while (n) { const k = pila[--n], c = k % W; if (c > 0) entra(k - 1); if (c < W - 1) entra(k + 1); if (k >= W) entra(k - W); if (k < W * (H - 1)) entra(k + W); }
  let cuantos = 0, x = 0, z = 0; for (let k = 0; k < W * H; k++) if (isla[k] && !visto[k] && m[k] !== v) { const o = centro(g, k); cuantos++; x += o.x; z += o.z; toma(s, k, v); }
  if (cuantos >= 6) { s.players[i].cerro += 1; di(s, { h: "cierra", key: `e${i}.${Math.round(t / 300)}`, i, n: cuantos, t, x: corta(x / cuantos), z: corta(z / cuantos) }); }
}

// ---------- Caminar ----------
/** Que no se salga: derecho en los lados (te resbalas por la orilla) y redondo en las esquinas. */
export function adentro(x, z, g, m = MARGEN) {
  const a = g.a - m, b = g.b - m, c = ESQUINA - m; x = Math.min(a, Math.max(-a, x)); z = Math.min(b, Math.max(-b, z)); const cx = Math.sign(x) * (a - c), cz = Math.sign(z) * (b - c), dx = x - cx, dz = z - cz;
  if (dx * cx > 0 && dz * cz > 0) { const l = Math.hypot(dx, dz); if (l > c) return { x: cx + (dx * c) / l, z: cz + (dz * c) / l }; } return { x, z };
}
/** ¿Dónde está a esa hora? La misma cuenta para todos. `level` = el de la partida. */
export function donde(p, t, level) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t || !p.v) return { x: p.x, z: p.z }; const m = (VEL * p.v * (t - p.t)) / 1000, h = hacia(p.d); return adentro(p.x + h.x * m, p.z + h.z * m, piso(level));
}
/** Lo deja ahí parado a esa hora, para que lo que cambie (rumbo, velocidad) cuente desde ese momento. */
function clava(s, p, t) { if (t <= p.t) return; const o = donde(p, t, s.level); p.x = o.x; p.z = o.z; p.t = t; }
/** A qué parte de su velocidad camina: según lo que tiene enfrente y lo que le pasa. */
function apura(s, p, t) {
  if (riendo(p, t)) return 0; let v = locura(s, t) ? PRISA : 1; if (triste(p, t)) v *= TRISTE; const i = s.players.indexOf(p) + 1, o = donde(p, t, s.level), h = hacia(p.d < 0 ? p.f : p.d), k = cuadro(piso(s.level), o.x + h.x * 0.8, o.z + h.z * 0.8), c = k < 0 ? i : s.mapa[k]; return corta(v * (c === i ? MIO : c ? AJENO : 1));
}

/** Dónde empieza cada quien: repartidos parejo y de frente al centro. */
export function salida(n, i, level) { const { a, b } = NIVEL[level], [x, z] = (n === 2 ? [[-0.5, 0.52], [0.5, -0.52]] : n === 3 ? [[-0.62, 0.56], [0.62, 0.56], [0, -0.62]] : [[-0.6, 0.6], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]])[i]; return { x: corta(x * a), z: corta(z * b) }; }
/** El mantel de Miss Goldenweek: atrás, al centro, justo afuera de la isla. Con esto se deciden los empates. */
export const mantel = (level) => ({ x: 0, z: -NIVEL[level].b });

const nuevo = () => ({ in: true, out: null, vuelve: false, regresa: 0, score: 0, x: 0, z: 0, t: 0, d: -1, f: 24, v: 1, k: null, g: 0, w: null, inm: 0, rie: 0, llora: 0, q: 0, gol: 0, cerro: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, g = piso(level);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, wait: 0, foto: 0, ya: now, mapa: new Array(g.W * g.H).fill(0), botes: [], manchas: [], bichos: [], rocas: [], cola: [], hechos: [], rng: seed >>> 0, sig: 1, proxBote: 0, proxBicho: 0, proxRoca: 0, antes: -1, players: Array.from({ length: count }, nuevo) };
  s.players.forEach((_, i) => casa(s, i, now)); return s;
}
function casa(s, i, t) { const p = s.players[i], b = salida(s.players.length, i, s.level); Object.assign(p, { x: b.x, z: b.z, t, d: -1, v: 1, f: rumbo(-b.x, -b.z), k: null, w: null, rie: 0, llora: 0, inm: t + 900 }); }
const di = (s, h) => s.hechos.push(h);

// ---------- Lo que cae y lo que cruza ----------
const entre = (s, sec) => Math.round(sec * 1000 * (0.75 + next(s) * 0.5));
/** Solo la sala sabe qué viene: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined) return; const c = NIVEL[s.level], n = s.players.length, quedan = s.until - t;
  if (t >= s.proxBote && quedan > PREVIO + CAE + 1500) {
    s.proxBote = t + Math.round(entre(s, c.bote) * [0, 0, 1.3, 1.1, 1][n]); if (s.botes.length < 3) { let k = c.tipos[Math.floor(next(s) * c.tipos.length)]; if (k === s.antes && c.tipos.length > 1) k = c.tipos[(c.tipos.indexOf(k) + 1) % c.tipos.length]; s.antes = k; for (let j = 0; j < 20; j++) { const q = { x: (next(s) * 2 - 1) * (c.a - 1.2), z: (next(s) * 2 - 1) * (c.b - 1.4) }; if (j < 19 && (s.botes.some((o) => lejos(o, q) < 2.4) || s.players.some((p) => vivo(p) && lejos(donde(p, t, s.level), q) < 1.8))) continue; const o = adentro(q.x, q.z, piso(s.level), 1); s.botes.push({ id: s.sig++, k, x: corta(o.x), z: corta(o.z), at: t + PREVIO + CAE, cae: t + PREVIO }); break; } }
  }
  if (c.bicho && t >= s.proxBicho && quedan > 5000) {
    s.proxBicho = t + Math.round(entre(s, c.bicho) * [0, 0, 1.5, 1.2, 1][n]); const a = (next(s) < 0.5 ? 0 : Math.PI) + (next(s) - 0.5) * 0.9, d = (next(s) - 0.5) * (c.b * 1.3 - (c.manada - 1) * 2.2), L = c.a + 4.5, x = Math.cos(a), z = Math.sin(a), clase = Math.floor(next(s) * 3);
    for (let j = 0; j < c.manada; j++) { const w = d + (j - (c.manada - 1) / 2) * 2.3, en = t + PREVIO / 2 + AVISA_BICHO + j * 260; s.bichos.push({ id: s.sig++, k: (clase + j) % 3, x0: corta(-x * L - z * w), z0: corta(-z * L + x * w), x1: corta(x * L - z * w), z1: corta(z * L + x * w), a: t + PREVIO / 2, at: en, u: en + Math.round((L * 2 * 1000) / CORRE) }); }
  }
  const live = s.players.flatMap((p, i) => (vivo(p) ? [i] : []));
  if (c.roca && t >= s.proxRoca && quedan > 2500 && live.length) { s.proxRoca = t + Math.round(entre(s, c.roca) * [0, 0, 1.6, 1.25, 1][n] * (locura(s, t) ? 0.6 : 1)); const o = donde(s.players[live[Math.floor(next(s) * live.length)]], t, s.level), q = adentro(o.x + (next(s) - 0.5) * 2, o.z + (next(s) - 0.5) * 2, piso(s.level), 0.6); s.rocas.push({ id: s.sig++, x: corta(q.x), z: corta(q.z), a: t + PREVIO / 2, u: t + PREVIO / 2 + AVISA }); }
}
/** Dónde va corriendo un dinosaurio (null = todavía no sale). */
export function corriendo(b, t) { if (t < b.at || t > b.u) return null; const u = (t - b.at) / (b.u - b.at); return { x: b.x0 + (b.x1 - b.x0) * u, z: b.z0 + (b.z1 - b.z0) * u }; }

// ---------- Rodillazos ----------
export const puedePegar = (p, t) => vivo(p) && t >= p.g + ENFRIA && !tirado(p, t) && !riendo(p, t);
/** A quién le daría: enfrente hasta donde llega, a los lados o atrás solo si está pegado. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s.level), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm || tirado(q, t)) return; const a = donde(q, t, s.level), b = t - 130 >= q.t ? donde(q, t - 130, s.level) : a, at = lejos(a, o) < lejos(b, o) ? a : b, l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > 0.35 ? ALCANCE : ATRAS_PEGA)) return; const k = l - 0.5 * frente; if (k < best) { best = k; who = i; }
  });
  return who;
}
function lanza(s, i, dx, dz, t, by) {
  const p = s.players[i], o = donde(p, t, s.level), c = adentro(o.x + dx * EMPUJE, o.z + dz * EMPUJE, piso(s.level), 0.5);
  p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(c.x), z1: corta(c.z), a: t, u: t + MAREO, by }; p.x = p.k.x1; p.z = p.k.z1; p.t = p.k.u; p.rie = p.llora = 0; p.inm = p.k.u + INMUNE;
  if (by >= 0) s.manchas.push({ id: `${by}.${Math.round(t)}`, i: by, x: p.k.x1, z: p.k.z1, r: MANCHA, t: t + VUELO });
}
function pega(s, i, t, q) {
  const p = s.players[i]; if (!puedePegar(p, t)) return; const who = alcance(s, i, t); clava(s, p, t); p.g = t; p.t = Math.max(p.t, t + AMAGO); p.w = { a: t, v: who };
  if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t, x: p.x, z: p.z });
  const v = s.players[who], o = donde(v, t, s.level); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; }
  p.f = rumbo(dx, dz); p.gol += 1; lanza(s, who, dx, dz, t, i); di(s, { h: "pega", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}

// ---------- La cuenta ----------
/** Un paso: botes, manchas, lo que pinta cada quien, lo que tumba y lo que quedó encerrado. */
function pasa(s, t) {
  trae(s, t); const n = s.players.length, at = s.players.map((p) => (vivo(p) && !tirado(p, t) ? donde(p, t, s.level) : null)), cambio = new Array(n).fill(0);
  for (let c = s.botes.length - 1; c >= 0; c--) { // el bote es de quien esté más cerca
    const q = s.botes[c]; if (q.at > t) continue; let who = -1, best = AGARRA; for (let i = 0; i < n; i++) { if (!at[i] || riendo(s.players[i], t)) continue; const l = lejos(at[i], q); if (l < best) { best = l; who = i; } } if (who < 0) continue; s.botes.splice(c, 1); const a = [];
    if (q.k === ARCOIRIS) cambio[who] += pinta(s, who, q.x, q.z, EXPLOTA);
    else { const otros = s.players.flatMap((p, i) => (i !== who && at[i] ? [{ i, l: lejos(at[i], at[who]) }] : [])).sort((x, y) => x.l - y.l || x.i - y.i); otros.forEach((o, j) => { if (j && o.l > RADIO) return; const p = s.players[o.i]; clava(s, p, t); if (q.k === RISA) { p.rie = t + RIE; p.llora = 0; } else p.llora = t + LLORA; a.push(o.i); }); }
    di(s, { h: "bote", key: `b${q.id}`, i: who, k: q.k, a, t, x: q.x, z: q.z });
  }
  for (const m of s.manchas) if (m.t <= t) { cambio[m.i] += pinta(s, m.i, m.x, m.z, m.r); di(s, { h: "mancha", key: `m${m.id}`, i: m.i, t, x: m.x, z: m.z }); }
  if (s.manchas.length) s.manchas = s.manchas.filter((m) => m.t > t);
  for (let j = 0; j < n; j++) { const i = (j + t / PASO) % n; if (at[i]) cambio[i] += pinta(s, i, at[i].x, at[i].z, BROCHA); } // si dos pintan el mismo cuadrito, se turnan
  const tumba = (r, dx, dz, key) => { for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || tirado(p, t) || t < p.inm) continue; const o = donde(p, t, s.level), l = lejos(o, r); if (l > r.r) continue; let x = dx, z = dz; if (x === null) { x = (o.x - r.x) / (l || 1); z = (o.z - r.z) / (l || 1); if (l < 0.05) x = 1; } else { const lado = (o.x - r.x) * -dz + (o.z - r.z) * dx < 0 ? -1 : 1; [x, z] = [dx * 0.5 - dz * lado * 0.87, dz * 0.5 + dx * lado * 0.87]; } lanza(s, i, x, z, t, -1); di(s, { h: "tumba", key: `${key}.${i}`, i: -1, j: i, t, x: corta(o.x), z: corta(o.z) }); } };
  for (const b of s.bichos) { const q = corriendo(b, t); if (!q) continue; pinta(s, -1, q.x, q.z, BICHO); const L = Math.hypot(b.x1 - b.x0, b.z1 - b.z0); tumba({ ...q, r: BICHO }, (b.x1 - b.x0) / L, (b.z1 - b.z0) / L, `d${b.id}`); }
  for (const b of s.rocas) if (b.u <= t) { pinta(s, -1, b.x, b.z, ROCA); tumba({ x: b.x, z: b.z, r: ROCA }, null, null, `k${b.id}`); di(s, { h: "roca", key: `r${b.id}`, i: -1, t, x: b.x, z: b.z }); }
  for (let j = 0; j < n; j++) { const i = (j + t / PASO) % n; if (cambio[i]) encierra(s, i, t); }
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; casa(s, i, t); di(s, { h: "vuelve", key: `v${i}`, i, t }); } if (!vivo(p) || tirado(p, t) || t < p.t) return; const v = apura(s, p, t); if (v !== p.v) { clava(s, p, t); p.v = v; } });
  if (s.bichos.length) s.bichos = s.bichos.filter((b) => b.u > t); if (s.rocas.length) s.rocas = s.rocas.filter((b) => b.u > t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0) p.f = m.d; if (m.g) pega(s, m.i, m.t, m.q); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  if (typeof s.mapa === "string") s.mapa = abre(s.mapa);
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, tope = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= tope) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > tope) { s.ya = tope; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? Math.ceil(p.regresa / PASO) * PASO + 1 : 0; // la sala cuenta `GRACIA` atrás: quien ya regresó en su pantalla aquí todavía no, y sus primeros pasos sí valen
  if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, llega, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 200) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until;
  return Math.min(s.foto, s.until + GRACIA); // a hora fija, nunca contado desde el último movimiento
}
function empieza(s, now) {
  const c = NIVEL[s.level]; s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.until = now + c.dura * 1000; s.cola = []; s.botes = []; s.manchas = []; s.bichos = []; s.rocas = []; s.mapa = s.mapa.length ? abre(s.mapa).map(() => 0) : []; s.players.forEach((p, i) => { p.score = 0; casa(s, i, now); });
  s.proxBote = now + entre(s, 4.5); s.proxBicho = now + entre(s, Math.max(9, c.bicho)); s.proxRoca = now + entre(s, Math.max(7, c.roca)); s.players.forEach((p, i) => pinta(s, i, p.x, p.z, 1.05));
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) { cuenta(s, s.until); s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; s.botes = []; s.bichos = []; s.rocas = []; for (const p of s.players) { if (p.in && !tirado(p, now)) clava(s, p, s.ya); p.d = -1; p.rie = p.llora = 0; } } return; }
  for (const p of s.players) p.vuelve = false; s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; s.ya += d; for (const p of s.players) { p.t += d; p.inm += d; if (p.k) { p.k.a += d; p.k.u += d; } } return; }
  cuenta(s, pausedAt); const k = d + SIGUE; s.cola = [];
  s.players.forEach((p, i) => {
    clava(s, p, pausedAt); p.d = -1; for (const q of ["t", "g", "inm", "rie", "llora"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k;
    if (p.vuelve && !p.in && !p.regresa) { p.regresa = now + SIGUE + REGRESA; casa(s, i, now); } else if (p.regresa && !p.in) p.regresa += k;
  });
  for (const q of s.botes) { q.at += k; q.cae += k; } for (const m of s.manchas) m.t += k; for (const q of [...s.bichos, ...s.rocas]) { q.a += k; if (q.at) q.at += k; q.u += k; } for (const h of s.hechos) h.t += k;
  s.at += k; s.until += k; s.proxBote += k; s.proxBicho += k; s.proxRoca += k; s.ya = s.wait = now + SIGUE; s.foto = s.wait + LATIDO;
}
/** Los que se quedan siguen pintando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene, y con el piso apretado. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, proxBote, proxBicho, proxRoca, sig, antes, ...s }) => ({ ...s, mapa: aprieta(s.mapa), ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Qué parte de la isla es: en décimas de porcentaje (312 = 31.2 %). */
export const parte = (level, n) => Math.round((n * 1000) / piso(level).total);
/** En un empate: cuánto piso tiene cada quien junto al mantel de Miss Goldenweek. */
export function junto(s, i) { const g = piso(s.level), m = mantel(s.level), mapa = abre(s.mapa); let n = 0; for (let k = 0; k < mapa.length; k++) if (mapa[k] === i + 1 && lejos(centro(g, k), m) <= 4) n++; return n; }
/** Lugares: más piso de su color, nada más; con el mismo, quien tenga más junto al mantel. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, n: p.score, j: junto(s, seat) })).sort((a, b) => b.n - a.n || b.j - a.j || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: parte(s.level, r.n) }));
}
