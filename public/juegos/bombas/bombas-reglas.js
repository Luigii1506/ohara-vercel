// Reglas de «Bombazo en Alabasta» (dueño 2026-12-27, docs/boomberman.md), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 en un patio de 11 × 13 casillas con pilares. Dejas bombas, truenan en cruz, rompen barriles y de ahí salen poderes. Gana quien quede en pie.
//   · Se camina por carriles. Si llegas chueco a una esquina, te acomoda solo y sigues (`legs`, `CHUECO`): nadie se atora.
//   · Su bomba no te estorba mientras sigas encima; al salirte ya es pared para todos. Una bomba alcanzada por el fuego truena también.
//   · Poderes (`POR`): bomba (+1) · fruta Mera Mera (más fuego) · carne (más rápido) · bota (pateas bombas al caminar contra ellas) · puño de goma
//     (las avientas 3 casillas, también sobre paredes; a quien le caiga en la cabeza queda mareado) · fantasma de Perona (10 s de algo malo, `MAL`; se
//     pega al tocar a alguien).
//   · Quien pierde suelta los poderes que traía: salen volando y caen regados por el patio (`suelta`, como en el clásico; el fantasma no). Luego se
//     sube a un pato y corre por la barda aventando bombas para adentro.
//   · A los `sube` segundos suena la torre y caen piedras en espiral por la orilla. Como en el clásico, cierran dos anillos y PARAN: queda un centro
//     abierto para pelear (`PARA`). Solo si en `centro` segundos nadie gana, siguen hasta llenar todo: siempre hay ganador.
//   · Solo lo clásico (dueño: «no quiero funcionalidades extras… las mejores y más clásicas»): un toque y fuera, sin vidas ni nadie más que aviente bombas.
//   · Gana la partida quien gane `gana` rondas (1–3). Si los últimos caen juntos, UNA ronda de desempate solo ellos (los demás, en pato), más corta;
//     si ahí también caen juntos, o si una piedra los aplastó a todos, gana quien haya tumbado a más.
// Nadie manda su posición: el teléfono manda hacia dónde camina y a qué hora, y la sala y todos los teléfonos sacan la MISMA cuenta (`donde`).
//   { q: número, t: hora, d: 0 derecha · 1 abajo · 2 izquierda · 3 arriba · −1 parado, b: 1 = deja bomba, g: 1 = la avienta }
// Todo pasa en pasitos de `PASO` ms. La sala solo despierta en el pasito donde algo cambia (`proximo`). El teléfono corre lo que ya se sabe (`eco`: bombas,
// fuego, piedras) para que truene a su hora; quién cae, qué sale y quién gana lo dice la sala.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md). `ligero` = quien solo camina no manda todo el estado.
export const KEY = "bombas", MIN = 2, MAX = 4;
export const W = 11, H = 13, PASO = 50, DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
/** Hasta dónde perdona una esquina · velocidad máxima · cuántas bombas a la vez y cuánto fuego como máximo (el patio tiene 9 casillas de ancho) · lo que dura el fuego · lo que tarda en decidir la sala (por el internet). */
export const CHUECO = 0.72, TOPE_VEL = 6.2, TOPE_BOMBAS = 5, TOPE_FUEGO = 5, LLAMA = 500, GRACIA = 200;
/** Patada: ms por casilla · tiro: casillas, cuánto vuela, cada rebote · mareo · cada cuánto puede aventar quien va en pato · lo que dura lo malo · lo que vuelan los poderes de quien cayó. */
export const PATEA = 150, LEJOS = 3, VUELA = 450, REBOTE = 200, MAREO = 1000, CADA = 2600, MALO = 10000, PATO = 4.6, RIEGA = 750;
export const INTRO = 5400, LISTOS = 3400, GANA = 4200, SIGUE = 2600;
const ATRAS = 220, HEATS = 1, FIN = 350, YA = 16; // YA = segundos para que caigan piedras en un desempate

/** vel = casillas por segundo · mecha = ms · lleno = cuántos barriles · sale = cuántos traen algo · mal = de esos, cuántos son fantasma · sube = segundos para que
 *  caigan piedras · cae = cada cuántos ms · centro = segundos que paran al cerrar dos anillos · bombas/fuego = con lo que empiezas. */
export const NIVEL = {
  1: { vel: 3, mecha: 3000, lleno: 0.72, sale: 0.34, mal: 0, sube: 36, cae: 320, centro: 14, bombas: 1, fuego: 1 },
  2: { vel: 3.3, mecha: 2600, lleno: 0.88, sale: 0.24, mal: 0.08, sube: 44, cae: 320, centro: 14, bombas: 1, fuego: 1 },
  3: { vel: 3.7, mecha: 2200, lleno: 0.78, sale: 0.3, mal: 0.14, sube: 40, cae: 260, centro: 12, bombas: 1, fuego: 2 },
  4: { vel: 4.2, mecha: 1650, lleno: 0.72, sale: 0.34, mal: 0.18, sube: 30, cae: 180, centro: 8, bombas: 2, fuego: 2 },
};
/** 0 bomba · 1 fruta · 2 carne · 3 bota · 4 puño · 5 fantasma */
export const POR = { bomba: 0, fruta: 1, carne: 2, bota: 3, puno: 4, fantasma: 5 };
const PESO = [27, 20, 24, 16, 13];
/** Lo malo: 1 deja bombas solo · 2 corre de más · 3 al revés · 4 mecha corta · 5 lento. */
export const MAL = 5;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => { const r = Math.round(n); return Math.abs(n - r) < 0.006 ? r : Math.round(n * 1000) / 1000; }, dado = (s, n) => Math.floor(next(s) * n);
export const casilla = (x, z) => z * W + x, vivo = (p) => p.in && p.out === null, enPato = (p) => p.in && p.out !== null;
const dentro = (x, z) => x >= 0 && z >= 0 && x < W && z < H, piso = (s, x, z) => dentro(x, z) && s.m[casilla(x, z)] === ".";
/** La bomba que está en esa casilla (las que van por el aire no cuentan). */
export const bombaEn = (s, x, z) => s.bo.find((b) => !b.v && b.x === x && b.z === z);
export const libre = (s, x, z) => piso(s, x, z) && !bombaEn(s, x, z);

/** En qué orden caen las piedras: en espiral, de la orilla al centro. `PARA` = cuántas son los dos primeros anillos: ahí descansan. */
export const ESPIRAL = (() => { const out = []; let a = 1, b = 1, c = W - 2, d = H - 2; while (a <= c && b <= d) { for (let x = a; x <= c; x++) out.push([x, b]); for (let z = b + 1; z <= d; z++) out.push([c, z]); if (d > b) for (let x = c - 1; x >= a; x--) out.push([x, d]); if (c > a) for (let z = d - 1; z > b; z--) out.push([a, z]); a++; b++; c--; d--; } return out.filter(([x, z]) => x % 2 || z % 2); })();
export const PARA = ESPIRAL.filter(([x, z]) => Math.min(x, z, W - 1 - x, H - 1 - z) <= 2).length;
const ESQUINAS = [[1, 1], [W - 2, H - 2], [W - 2, 1], [1, H - 2]];

// ---------- Caminar ----------
export const velocidad = (s, p) => (p.out !== null ? PATO : p.c?.k === 2 ? 8 : p.c?.k === 5 ? 1.9 : p.v);
/** Los puntos por los que va a pasar: acomodarse al carril y seguir derecho hasta donde se pueda. Siempre va por un carril: una de sus dos medidas es exacta. */
function legs(s, p) {
  if (p.d < 0) return []; const h = p.d % 2 === 0, dir = h ? DX[p.d] : DZ[p.d], a0 = h ? p.x : p.z, c0 = h ? p.z : p.x, a = Math.round(a0), c = Math.round(c0), off = c0 - c, abre = (q, k) => (h ? libre(s, q, k) : libre(s, k, q)), P = (q, k) => (h ? [q, k] : [k, q]); let k = c;
  if (!abre(a + dir, c)) {
    const o = c + Math.sign(off), chueco = Math.abs(off) > 0.001; if (chueco && Math.abs(c0 - o) <= CHUECO && abre(a, o) && abre(a + dir, o)) k = o; else return !chueco && (a - a0) * dir > 0.001 ? [P(a, c)] : [];
  }
  let e = a + dir; while (abre(e + dir, k)) e += dir; return Math.abs(c0 - k) > 0.001 ? [P(a, k), P(e, k)] : [P(e, k)];
}
/** Los de pato corren por arriba de la barda: `x` = cuánto llevan de la vuelta. */
const LADOS = [W - 1, H - 1, W - 1, H - 1], VUELTA = LADOS[0] * 2 + LADOS[1] * 2, lado = (l) => { let i = 0, r = ((l % VUELTA) + VUELTA) % VUELTA; while (r >= LADOS[i]) r -= LADOS[i++]; return [i, r]; };
export const barda = (l) => { const [i, r] = lado(l); return i === 0 ? { x: r, z: 0 } : i === 1 ? { x: W - 1, z: r } : i === 2 ? { x: W - 1 - r, z: H - 1 } : { x: 0, z: H - 1 - r }; };
/** Hacia dónde avienta quien va en pato: siempre para adentro. */
export const adentro = (l) => (lado(l)[0] + 1) % 4;
function corre(p, m) { // cada quien jala para donde apunta; en la esquina se detiene hasta que apunte para el otro lado
  const [i, r] = lado(p.x), at = (j, q) => LADOS.slice(0, j).reduce((x, y) => x + y, 0) + q; if (p.d === i) return at(i, Math.min(LADOS[i], r + m)); if (p.d === (i + 2) % 4 && r > 0) return at(i, Math.max(0, r - m)); if (r === 0 && p.d === (i + 1) % 4) { const j = (i + 3) % 4; return at(j, Math.max(0, LADOS[j] - m)); } return p.x;
}
/** ¿Dónde está a esa hora? La misma cuenta para todos. Para antes de su último cambio usa el anterior (`h`). */
export function donde(s, p, t) {
  const v = velocidad(s, p) / 1000; if (p.out !== null) return barda(p.d < 0 || t <= p.t ? p.x : corre(p, v * (t - p.t)));
  if (t < p.t && p.h) { const [x, z, a] = p.h, l = Math.hypot(p.x - x, p.z - z), m = Math.max(0, t - a) * v; return m >= l ? { x: p.x, z: p.z } : { x: x + ((p.x - x) * m) / l, z: z + ((p.z - z) * m) / l }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z }; let x = p.x, z = p.z, m = v * (t - p.t);
  for (const [a, b] of legs(s, p)) { const l = Math.abs(a - x) + Math.abs(b - z); if (m < l) return { x: x + ((a - x) * m) / l, z: z + ((b - z) * m) / l }; m -= l; x = a; z = b; } return { x, z };
}
export const celda = (o) => ({ x: Math.round(o.x), z: Math.round(o.z) });
/** Deja apuntado dónde va a esa hora. */
function fija(s, p, t) { if (t <= p.t) return; if (p.out !== null) { p.x = p.d < 0 ? p.x : corta(corre(p, (velocidad(s, p) / 1000) * (t - p.t)) % VUELTA); p.t = t; return; } const o = donde(s, p, t); if (p.d >= 0 || p.h) p.h = [p.x, p.z, p.t]; p.x = corta(o.x); p.z = corta(o.z); p.t = t; }
/** Cambia el patio (una bomba, un barril, una piedra). A quien le cambia el camino se le apunta dónde iba; a los demás ni se les toca. */
function cambia(s, t, fn) { const antes = s.players.map((p) => (vivo(p) && p.d >= 0 && t > p.t ? donde(s, p, t) : null)); fn(); s.players.forEach((p, i) => { const o = antes[i]; if (!o) return; const n = donde(s, p, t); if (Math.abs(n.x - o.x) + Math.abs(n.z - o.z) > 0.002) { p.h = [p.x, p.z, p.t]; p.x = corta(o.x); p.z = corta(o.z); p.t = t; } }); }

// ---------- Armar ----------
const nuevo = () => ({ in: true, out: null, n: 0, sup: 0, ko: 0, q: 0, x: 0, z: 0, t: 0, d: -1, f: 1, h: null, v: 3, b: 1, r: 2, bota: false, puno: false, tr: [], inm: 0, c: null, k: null, g: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, gana, ronda: 1, heat: 0, wait: 0, rng: seed >>> 0, tk: now, idn: 0, m: "", oc: {}, bo: [], ll: [], it: [], ca: [], md: 0, mda: 0, fi: 0, g: null, players: Array.from({ length: count }, nuevo) };
  arma(s, s.players.map((_, i) => i)); return s;
}
function arma(s, juegan) {
  const c = NIVEL[s.level], m = []; for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) m.push(x === 0 || z === 0 || x === W - 1 || z === H - 1 || (x % 2 === 0 && z % 2 === 0) ? "#" : ESQUINAS.some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) < 2) ? "." : next(s) < c.lleno * (s.heat ? 0.6 : 1) ? "+" : ".");
  s.m = m.join(""); s.oc = {}; s.bo = []; s.ll = []; s.it = []; s.ca = []; s.md = 0; s.fi = 0; s.g = null;
  const cajas = m.flatMap((q, i) => (q === "+" ? [i] : [])); for (const i of cajas) if (next(s) < c.sale) { let k = POR.fantasma; if (next(s) >= c.mal) { let n = next(s) * 100; k = 0; while (n >= PESO[k]) n -= PESO[k++]; } s.oc[i] = k; }
  const giro = dado(s, 2); s.players.forEach((p, i) => {
    if (!p.in) return; const n = juegan.indexOf(i), e = ESQUINAS[juegan.length === 2 ? (n + giro * 2) % 4 : (n + giro) % 4]; Object.assign(p, { t: 0, d: -1, h: null, v: c.vel, b: c.bombas + (s.heat ? 1 : 0), r: c.fuego + (s.heat ? 1 : 0), bota: false, puno: false, tr: [], inm: 0, c: null, k: null, g: 0 });
    if (n >= 0) Object.assign(p, { out: null, x: e[0], z: e[1], f: e[1] === 1 ? 1 : 3 }); else Object.assign(p, { out: 0, x: 5 + i * 10, z: 0, f: 1 });
  });
}

// ---------- Bombas ----------
const suyas = (s, seat) => s.bo.filter((b) => b.by === seat && !b.pato).length;
export const puedeDejar = (s, seat, t) => { const p = s.players[seat]; if (!vivo(p) || (p.k && t < p.k.u) || suyas(s, seat) >= p.b) return false; const o = celda(donde(s, p, t)); return libre(s, o.x, o.z); };
const mecha = (s, p) => (p?.c?.k === 4 ? 800 : NIVEL[s.level].mecha);
/** Deja una bomba donde está parado. */
export function deja(s, seat, t, id) {
  const p = s.players[seat]; if (!puedeDejar(s, seat, t)) return false; const o = celda(donde(s, p, t)); cambia(s, Math.max(t, s.tk), () => s.bo.push({ id, by: seat, x: o.x, z: o.z, r: p.r, a: t, u: t + mecha(s, p) })); return true;
}
/** Qué aventaría: la que tiene en los pies, la de enfrente, o una nueva. En pato, siempre una nueva. */
export function agarra(s, seat, t) {
  const p = s.players[seat]; if (s.phase !== "play") return null; if (enPato(p)) return t >= p.g ? { nueva: true } : null; if (!vivo(p) || !p.puno || (p.k && t < p.k.u)) return null;
  const o = celda(donde(s, p, t)), b = [bombaEn(s, o.x, o.z), bombaEn(s, o.x + DX[p.f], o.z + DZ[p.f])].find((q) => q && !q.m); return b ? { b } : suyas(s, seat) < p.b ? { nueva: true } : null;
}
export function avienta(s, seat, t, id) {
  const p = s.players[seat], q = agarra(s, seat, t); if (!q) return false; const pato = enPato(p), l = pato ? corre2(s, p, t) : 0, f = pato ? adentro(l) : p.f, w = donde(s, p, t), o = pato ? { x: Math.min(W - 1, Math.max(0, Math.round(w.x))), z: Math.round(w.z) } : celda(w);
  if (pato) { if (f % 2) o.x = Math.min(W - 2, Math.max(1, o.x)); else o.z = Math.min(H - 2, Math.max(1, o.z)); p.g = t + CADA; }
  let b = q.b; if (!b) { b = { id, by: seat, x: o.x, z: o.z, r: pato ? NIVEL[s.level].fuego : p.r, a: t, u: t + mecha(s, p), ...(pato ? { pato: 1 } : {}) }; s.bo.push(b); b.v = 1; } else cambia(s, Math.max(t, s.tk), () => (b.v = 1)); lanza(b, f, LEJOS, t, VUELA); return true;
}
const corre2 = (s, p, t) => (p.d < 0 || t <= p.t ? p.x : corre(p, (velocidad(s, p) / 1000) * (t - p.t)));
function lanza(b, d, n, t, dura) { const x0 = b.x, z0 = b.z; b.x = (b.x + DX[d] * n + W) % W; b.z = (b.z + DZ[d] * n + H) % H; b.v = 1; b.m = { x0, z0, d, a: t, u: t + dura, n }; b.u = Math.max(b.u, t + dura + 700); }
/** Cayó: si ahí no cabe, rebota una más; si le cayó a alguien en la cabeza, queda mareado. */
function cayo(s, b) {
  const t = b.m.u, d = b.m.d; if (!libre(s, b.x, b.z)) return lanza(b, d, 1, t, REBOTE); cambia(s, t, () => { b.v = 0; b.m = null; });
  s.players.forEach((p, i) => { if (!vivo(p) || i === b.by || (p.k && t < p.k.u + 900)) return; const o = celda(donde(s, p, t)); if (o.x === b.x && o.z === b.z) marea(s, p, t); });
}
function marea(s, p, t) { fija(s, p, t); p.k = { a: t, u: t + MAREO }; p.t = Math.max(p.t, p.k.u); }
const cabe = (s, x, z, t) => libre(s, x, z) && !s.it.some((q) => q.x === x && q.z === z) && !s.players.some((p) => { if (!vivo(p)) return false; const o = celda(donde(s, p, t)); return o.x === x && o.z === z; });
/** Va rodando: una casilla más, o ahí se queda. */
function rueda(s, b, d, t) { const x = b.x + DX[d], z = b.z + DZ[d]; if (!cabe(s, x, z, t)) { b.m = null; return false; } cambia(s, t, () => { b.m = { x0: b.x, z0: b.z, d, a: t, u: t + PATEA }; b.x = x; b.z = z; }); return true; }
/** Las casillas con fuego de un tronido: el centro y sus cuatro brazos. */
export const fuego = (e) => [[e.x, e.z], ...e.n.flatMap((n, d) => Array.from({ length: n }, (_, i) => [e.x + DX[d] * (i + 1), e.z + DZ[d] * (i + 1)]))];
function truena(s, b, t) {
  s.bo.splice(s.bo.indexOf(b), 1); const e = { id: b.id, x: b.x, z: b.z, r: b.r, n: [0, 0, 0, 0], a: t, by: b.by, br: [] }, rotos = [];
  for (let d = 0; d < 4; d++) for (let i = 1; i <= b.r; i++) { const x = b.x + DX[d] * i, z = b.z + DZ[d] * i, q = dentro(x, z) ? s.m[casilla(x, z)] : "#"; if (q === "#") break; e.n[d] = i; if (q === "+") { rotos.push(casilla(x, z)); break; } }
  const c = fuego(e), arde = (o) => c.some(([x, z]) => x === o.x && z === o.z); s.it = s.it.filter((q) => t < q.a || !arde(q)); for (const o of s.bo) if (!o.v && arde(o)) o.u = Math.min(o.u, t + PASO);
  cambia(s, t, () => { if (rotos.length) { const m = [...s.m]; for (const i of rotos) m[i] = "."; s.m = m.join(""); } }); e.br = rotos; s.ll.push(e);
  if (s.oc) for (const i of rotos) if (s.oc[i] !== undefined) { s.it.push({ x: i % W, z: Math.floor(i / W), k: s.oc[i], a: t + LLAMA }); delete s.oc[i]; } // el recién salido no se quema con este fuego
}
/** ¿Hay fuego ahí a esa hora? Regresa el tronido. Lo último casi no quema: ya se está apagando. */
export const quema = (s, x, z, t) => s.ll.find((e) => t >= e.a && t < e.a + LLAMA - 60 && ((x === e.x && z >= e.z - e.n[3] && z <= e.z + e.n[1]) || (z === e.z && x >= e.x - e.n[2] && x <= e.x + e.n[0])));

// ---------- Jugadas ----------
/** Cambia de rumbo. Mareado: camina para allá en cuanto se le pase. */
export function camina(s, p, d0, t) { const d = d0 >= 0 && vivo(p) && p.c?.k === 3 ? (d0 + 2) % 4 : d0; if (d === p.d) return; fija(s, p, t); p.d = d; if (d >= 0) p.f = d; }
/** Lo que hace una jugada; también lo usa el teléfono para adelantarse. */
export function juega(s, seat, data, t) { const p = s.players[seat]; camina(s, p, data.d, t); const id = `${seat}.${data.q}`; if (s.bo.some((b) => b.id === id) || s.ll.some((e) => e.id === id)) return; if (data.b === 1) deja(s, seat, t, id); if (data.g === 1) avienta(s, seat, t, id); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p?.in || s.phase !== "play" || now < s.wait - 400) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || !Number.isInteger(data.d) || data.d < -1 || data.d > 3) return false;
  for (let i = 0; i < 40 && s.phase === "play" && wakeAt(s) <= now; i++) advance(s, now); if (s.phase !== "play") return false; alcorriente(s, now);
  const t = Math.round(Math.max(s.wait, s.at, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); p.q = data.q; juega(s, seat, data, t);
  if (vivo(p)) for (let k = t; k <= s.tk; k += PASO) recoge(s, seat, k); return true; // lo que pisó en lo que llegó su mensaje
}
export const ligero = (s, seat, data) => (data.b === 1 || data.g === 1 || !s.players[seat] ? null : { i: seat, p: s.players[seat] });

// ---------- Lo que pasa solo ----------
const poder = (s, p, t) => { const o = celda(donde(s, p, t)); return s.it.findIndex((q) => t >= q.a && q.x === o.x && q.z === o.z); };
/** Al revés: lo que ya traía apretado también se voltea, al empezar y al acabar. */
const voltea = (p) => { if (p.c?.k === 3 && p.d >= 0) p.d = p.f = (p.d + 2) % 4; };
function recoge(s, i, t) {
  const p = s.players[i], n = poder(s, p, t); if (n < 0) return false; const [q] = s.it.splice(n, 1); fija(s, p, t); p.ult = { k: q.k, a: t }; if (q.k < 5) p.tr.push(q.k);
  if (q.k === 0) p.b = Math.min(TOPE_BOMBAS, p.b + 1); if (q.k === 1) p.r = Math.min(TOPE_FUEGO, p.r + 1); if (q.k === 2) p.v = Math.min(TOPE_VEL, corta(p.v + 0.45)); if (q.k === 3) p.bota = true; if (q.k === 4) p.puno = true; if (q.k === 5) { voltea(p); p.c = { k: 1 + dado(s, MAL), a: t, u: t + MALO }; voltea(p); } return true;
}
/** La bomba contra la que está empujando (con la bota puesta). */
function empuja(s, p, t) { if (!p.bota || p.d < 0 || t < p.t) return null; const o = donde(s, p, t), c = celda(o); if (Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > 0.01) return null; const b = bombaEn(s, c.x + DX[p.d], c.z + DZ[p.d]); return b && !b.m && cabe(s, b.x + DX[p.d], b.z + DZ[p.d], t) ? b : null; }
/** ¿Cómo cae a esa hora? El fuego donde estaba, o la piedra que le cayó encima. */
function golpe(s, p, t) { const at = t - GRACIA; if (at < p.inm) return null; const o = celda(donde(s, p, at)), e = quema(s, o.x, o.z, at); if (e) return { by: e.by }; const c = s.ca.find((q) => q.x === o.x && q.z === o.z && q.a <= at); return c ? { by: -1, piedra: true } : null; }
/** ¿A quién le pega el fantasma? */
function contagia(s, i, t) { const p = s.players[i]; if (!p.c || t < p.c.a + 700) return -1; const o = donde(s, p, t); return s.players.findIndex((q, k) => { if (k === i || !vivo(q) || q.c) return false; const w = donde(s, q, t); return Math.abs(w.x - o.x) + Math.abs(w.z - o.z) < 0.6; }); }
/** ¿Pasa algo en este pasito? (No cambia nada.) `eco` = solo lo que cualquiera puede saber. */
function algo(s, t, eco) {
  if (s.bo.some((b) => (b.m && b.m.u <= t) || (!b.v && b.u <= t)) || s.mda <= t) return true; if (eco) return false; if ((s.fi && s.fi <= t)) return true;
  return s.players.some((p, i) => vivo(p) && ((p.c && (p.c.u <= t || (p.c.k === 1 && puedeDejar(s, i, t)) || contagia(s, i, t) >= 0)) || poder(s, p, t) >= 0 || golpe(s, p, t) || empuja(s, p, t)));
}
/** Lo que traía quien cayó sale volando y cae regado, donde haya lugar: cualquiera lo puede recoger. */
function suelta(s, p, x0, z0, t) {
  const hay = []; for (let i = 0; i < s.m.length; i++) if (cabe(s, i % W, Math.floor(i / W), t)) hay.push(i);
  for (const k of p.tr.splice(0)) { if (!hay.length) return; const [i] = hay.splice(dado(s, hay.length), 1); s.it.push({ x: i % W, z: Math.floor(i / W), k, a: t + RIEGA, o: [x0, z0] }); }
}
function paso(s, t, eco) {
  s.tk = t; s.ll = s.ll.filter((e) => t < e.a + LLAMA + GRACIA + 100); s.ca = s.ca.filter((c) => t < c.a + 3000);
  for (const b of [...s.bo]) if (b.m && b.m.u <= t) { if (b.v) cayo(s, b); else rueda(s, b, b.m.d, t); } for (const b of [...s.bo]) if (!b.v && b.u <= t) truena(s, b, t);
  if (s.mda <= t) cae(s, t); if (eco) return;
  s.players.forEach((p, i) => {
    if (!vivo(p)) return; if (p.c && p.c.u <= t) { fija(s, p, t); voltea(p); p.c = null; } if (p.c) { const j = contagia(s, i, t); if (j >= 0) { const q = s.players[j]; fija(s, p, t); fija(s, q, t); voltea(p); q.c = { ...p.c, a: t }; p.c = null; voltea(q); } }
    if (p.c?.k === 1) deja(s, i, t, `${i}.m${++s.idn}`); recoge(s, i, t); const b = empuja(s, p, t); if (b) { rueda(s, b, p.d, t); p.pat = t; }
  });
  const caen = s.players.flatMap((p, i) => { const g = vivo(p) && golpe(s, p, t); return g ? [[p, i, g]] : []; });
  const antes = s.players.length - s.players.filter(vivo).length; // a cuántos les ganó en esta ronda
  for (const [p, i, g] of caen) {
    if (s.practica) { p.inm = t + 1700; p.pego = t; continue; }
    const o = celda(donde(s, p, t - GRACIA)); fija(s, p, t); if (g.by >= 0 && g.by !== i) s.players[g.by].ko += 1; p.sup += antes; Object.assign(p, { out: t, mx: o.x, mz: o.z, por: g.by, piedra: Boolean(g.piedra), c: null, k: null, d: -1, h: null, t: t + 1600, g: t + 2600, x: hueco(s, p, subida(o)) });
  }
  if (s.players.filter(vivo).length > 1) for (const [p] of caen) if (p.out === t) suelta(s, p, p.mx, p.mz, t); // si ya ganó alguien, ¿para qué?
  if (!s.fi && !s.practica && s.players.filter(vivo).length <= 1) s.fi = t + FIN; if (s.fi && s.fi <= t) termina(s, t);
}
/** Por dónde se sube a la barda: lo más cerca de donde cayó. */
const subida = (o) => [[o.z, o.x], [W - 1 - o.x, W - 1 + o.z], [H - 1 - o.z, W - 1 + H - 1 + (W - 1 - o.x)], [o.x, 2 * (W - 1) + H - 1 + (H - 1 - o.z)]].sort((a, b) => a[0] - b[0])[0][1];
/** Si ahí ya hay alguien en su pato, el lugar libre más cercano: que nadie quede encimado. */
const hueco = (s, p, l) => { const otros = s.players.filter((o) => o !== p && o.in && o.out !== null).map((o) => o.x); for (const k of [0, 1, -1, 2, -2, 3, -3]) { const x = (l + k * 1.3 + VUELTA) % VUELTA; if (otros.every((o) => { const d = Math.abs(o - x); return Math.min(d, VUELTA - d) > 1.2; })) return corta(x); } return l; };
/** Lo que descansan las piedras con el centro abierto (ms). */
export const espera = (s) => (s.heat ? 6 : NIVEL[s.level].centro) * 1000;
/** Otra piedra de la espiral (se salta las que ya son pared). */
function cae(s, t) {
  while (s.md < ESPIRAL.length && s.m[casilla(...ESPIRAL[s.md])] === "#") s.md++; if (s.md >= ESPIRAL.length) return void (s.mda = 1e15); const [x, z] = ESPIRAL[s.md++]; s.bo = s.bo.filter((b) => b.v || b.x !== x || b.z !== z); s.it = s.it.filter((q) => q.x !== x || q.z !== z); if (s.oc) delete s.oc[casilla(x, z)];
  cambia(s, t, () => (s.m = s.m.slice(0, casilla(x, z)) + "#" + s.m.slice(casilla(x, z) + 1))); s.ca.push({ x, z, a: t }); s.mda += s.md === PARA ? espera(s) : NIVEL[s.level].cae;
}
function termina(s, t) {
  const live = s.players.flatMap((p, i) => (vivo(p) ? [i] : [])); let by = live[0] ?? -1; const juntos = s.players.flatMap((p, i) => (p.in && p.out !== null && p.out >= s.fi - FIN - PASO ? [i] : []));
  const mas = [...juntos].sort((a, b) => s.players[b].ko - s.players[a].ko || a - b), ko = (i) => s.players[mas[i]].ko; let votos = 0; // juntos: si una piedra los aplastó a todos, gana quien ha tumbado a más; si no, desempate (uno solo)
  if (by < 0 && (s.heat >= HEATS || (ko(0) > ko(1) && juntos.every((i) => s.players[i].piedra)))) { by = mas[0]; votos = 1; } if (by >= 0) { s.players[by].n += 1; s.players[by].sup += s.players.length; s.heat = 0; }
  s.phase = "gana"; s.g = { by, at: t, juntos: by < 0 ? juntos : [], ...(votos ? { mas: 1 } : {}) }; s.at = t; s.until = t + GANA; for (const p of s.players) { fija(s, p, t); p.d = -1; }
}
/** A los cuántos segundos empiezan las piedras en esta ronda. */
export const sube = (s) => (s.heat ? YA : NIVEL[s.level].sube);
const TICKS = 40;
/** Hasta esta hora ya se revisó todo y no pasó nada: lo de antes no se vuelve a contar (con lo que se mueva ahora saldría distinto). */
const alcorriente = (s, now) => { const n = Math.floor((now - s.tk) / PASO); if (n > 0) s.tk += n * PASO; };
/** El pasito en que pasa algo. Si no pasa nada en 2 s, despierta de todos modos. */
function proximo(s, eco) { let t = s.tk + PASO; for (let i = 1; i < TICKS && t < s.until; i++, t += PASO) if (algo(s, t, eco)) return t; return t; }
export const wakeAt = (s) => (s.over ? null : s.phase === "play" ? proximo(s, false) : s.until);
export function advance(s, now) {
  if (s.over) return; if (s.phase === "play") { const t = proximo(s, false); if (t <= now) paso(s, t, false); return; } if (now < s.until) return;
  if (s.phase === "gana") {
    if (s.players.some((p) => p.n >= s.gana)) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
    const todos = s.players.flatMap((p, i) => (p.in ? [i] : [])), solo = s.g.by < 0 && s.g.juntos.length > 1; if (s.g.by < 0) s.heat += 1; s.ronda += s.g.by < 0 ? 0 : 1; arma(s, solo ? s.g.juntos : todos); s.phase = "listos"; s.at = now; s.until = now + LISTOS; return;
  }
  s.phase = "play"; s.at = s.tk = now; s.wait = 0; s.until = 1e15; s.mda = now + sube(s) * 1000; for (const p of s.players) p.t = now;
}
/** El teléfono: lo que ya se sabe (mechas, fuego, bombas que ruedan o vuelan, piedras) pasa a su hora, sin esperar a la sala. */
export function eco(s, now) { if (s.phase !== "play") return; for (let i = 0; i < 60; i++) { const t = proximo(s, true); if (t > now) break; paso(s, t, true); } alcorriente(s, now); }

/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; if (s.g) s.g.at += d; return; }
  alcorriente(s, pausedAt); const k = d + SIGUE; s.wait = now + SIGUE; for (const p of s.players) { fija(s, p, pausedAt); p.d = -1; p.h = null; p.t += k; p.g += k; p.inm += k; if (p.out > 0) p.out += k; for (const x of [p.c, p.k]) if (x) { x.a += k; x.u += k; } for (const n of ["pat", "pego"]) if (p[n]) p[n] += k; if (p.ult) p.ult.a += k; }
  s.at += k; s.tk += k; if (s.mda < 1e14) s.mda += k; if (s.fi) s.fi += k; for (const x of [...s.ll, ...s.it, ...s.ca, ...s.bo]) { x.a += k; if (x.u) x.u += k; if (x.m) { x.m.a += k; x.m.u += k; } }
}
/** Sin el azar ni lo que traen los barriles. */
export const view = ({ rng, oc, idn, ...s }) => s;
/** Lugares: más rondas; luego quién aguantó más, luego a cuántos tumbó. `score` = rondas. */
export function places(s) {
  if (!s.over) return null; const rank = s.players.map((p, seat) => ({ seat, k: [p.n, p.sup, p.ko], score: p.n })); rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; }); return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
