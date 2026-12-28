// Reglas de «Cacería en Thriller Bark» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// La sombra de Moria se vuelve murciélagos y todos cazan con la resortera de Usopp. Un solo control: tocar el murciélago = disparar.
//   · A TODOS les salen los mismos, a la misma hora y por el mismo camino. Es de quien le dé PRIMERO (la hora del toque, no la del internet).
//   · Normal +1 · Dorado +5 (chico y rápido) · Relámpago +1 y te da un rayo: se lo avientas a quien quieras y se queda `RAYO` ms sin disparar ·
//     Bomba −3 y `CHAMUSCA` ms sin disparar · Fantasma de Perona (desde Difícil): `TRISTE` ms sin ganas de nada.
//   · Tres oleadas y al final el DORADO GIGANTE: cada golpe +1 y quien da el ÚLTIMO, +10.
//   · GANA QUIEN TENGA MÁS PUNTOS en la pantalla, nada más. Ni el sacrificio ni quién acabó tirado mueven los lugares. Empate en primer lugar = un
//     dorado solo para ellos. (En Kaido y en el puente no ganaba quien iba ganando: aquí el marcador ES el resultado.)
//   · Entre disparo y disparo hay que recargar (`RECARGA`); fallar tarda más (`FALLA`): picarle a lo loco no sirve.
//   · Un rayo en la mano se tiene que aventar en `SUELTA` ms; si no, cae solo en quien va ganando. Después de un rayo hay un ratito en que no te
//     pueden dar otro (`inm`): nadie se queda sin jugar.
//   · Sacrificio: los dos que vuelan regresan a los `REGRESA` ms, con sus puntos. Uno por oleada.
//   · El teléfono manda { n, p: [x, y], t } (número de tiro, dónde tocó y a qué hora; `x` suelta es la del sacrificio). La sala espera `GRACIA` y los cuenta en orden; `resuelve` es la MISMA
//     cuenta en la sala y en el teléfono, así tu tiro se ve al instante. Lo que viene (`mazo`, `rng`) nunca sale en `view`.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "caceria", MIN = 2, MAX = 4, REGRESAN = true;
/** El cielo donde vuelan: de −W a W y de 0 a H. */
export const W = 2.7, H = 5;
export const NORMAL = 0, DORADO = 1, RELAMPAGO = 2, BOMBA = 3, FANTASMA = 4, GIGANTE = 5;
export const VALE = [1, 5, 1, -3, 0, 1], ULTIMO = 10;
/** Qué tan cerca hay que tocar. */
const RADIO = [0.62, 0.54, 0.62, 0.5, 0.5, 1.3];
export const RECARGA = 380, FALLA = 680, CHAMUSCA = 1000, TRISTE = 2000, RAYO = 2000, CAE = 400, SUELTA = 3000, INMUNE = 2200, REGRESA = 3500, SIGUE = 2600;
/** Tomas de la entrada (caceria.js): el lugar · Moria · Perona · la jugada de muestra y 3, 2, 1. */
export const TOMAS = { lugar: 2700, moria: 2500, perona: 2500, muestra: 8100 }, INTRO = TOMAS.lugar + TOMAS.moria + TOMAS.perona + TOMAS.muestra;
export const GRACIA = 320, VISTA = 400, CUENTA = 4200, FIN = 2400, EMPATE = 3800, OLEADAS = 4;
const ATRAS = 360, VIEJO = 900, BORRA = 2200, LARGA = 17500, VIDA_GIGANTE = 17000, CAP = 90000, INTENTOS = 4;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a, b, k) => a + (b - a) * k, r2 = (x) => Math.round(x * 100) / 100, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Cada nivel: [primera oleada, última]. dur = cuánto tarda en cruzar · cada = cada cuánto sale uno (con 4 jugando) · bombas / fantasmas por oleada · zig = qué
 *  tan seguido vuelan en zigzag · junto = el dorado trae una bomba pegada · radio = qué tan fácil es darle. */
export const NIVEL = {
  1: { dur: [4300, 3300], cada: [720, 500], bombas: [1, 3], fantasmas: 0, zig: 0, junto: 0, radio: 1.15 },
  2: { dur: [3600, 2600], cada: [560, 380], bombas: [2, 5], fantasmas: 0, zig: 0.12, junto: 0, radio: 1 },
  3: { dur: [3000, 2150], cada: [480, 320], bombas: [4, 7], fantasmas: 2, zig: 0.35, junto: 0.25, radio: 0.95 },
  4: { dur: [2500, 1750], cada: [420, 280], bombas: [6, 10], fantasmas: 3, zig: 0.5, junto: 0.7, radio: 0.9 },
};
const POR_GENTE = { 2: 1.35, 3: 1.14, 4: 1 };

/** Dónde va a esa hora. Una sola cuenta para la sala y para todos los teléfonos. */
export function pos(b, t) {
  const u = clamp((t - b.at) / b.dur, 0, 1), P = Math.PI;
  return { x: b.x0 + (b.x1 - b.x0) * u + b.ax * Math.sin(2 * P * b.fx * u), y: b.y0 + (b.y1 - b.y0) * u + b.ay * Math.sin(2 * P * b.fy * u) + b.d * Math.sin(P * u) };
}
export const radio = (b, level) => RADIO[b.k] * (NIVEL[level] ?? NIVEL[2]).radio;
/** ¿Ya se le puede dar? (vivo, en el aire y dentro de lo que ven todos: en una pantalla ancha nadie le da antes) */
export function vuela(b, t) { if (b.m !== null || t < b.at || t > b.at + b.dur) return false; const p = pos(b, t); return Math.abs(p.x) <= W + 0.15 && p.y >= -0.1 && p.y <= H + 0.3; }
const malo = (k) => k === BOMBA || k === FANTASMA;

function nace(s, k, at, extra = {}) {
  const c = NIVEL[s.level], f = s.extras ? 0.6 : Math.min(1, (s.ola - 1) / 2), b = { id: ++s.id, k, at: Math.round(at), dur: Math.round(mix(c.dur[0], c.dur[1], f) * (k === DORADO ? 0.68 : malo(k) ? 1.12 : 1) * (0.9 + next(s) * 0.2)), x0: 0, x1: 0, y0: 0, y1: 0, ax: 0, fx: 0, ay: 0, fy: 0, d: 0, m: null, por: null };
  const side = next(s) < 0.5 ? 1 : -1, FUERA = W + 0.8, tipo = next(s), zig = next(s) < c.zig, alto = () => 1.1 + next(s) * (H - 2.1);
  if (k === GIGANTE) Object.assign(b, { dur: VIDA_GIGANTE, x0: 0, x1: 0, y0: H * 0.55, y1: H * 0.55, ax: 1.35, fx: 5, ay: 1.15, fy: 7, v: 6 + 8 * s.players.length, de: 6 + 8 * s.players.length, g: null });
  else if (tipo < 0.42) { b.x0 = -side * FUERA; b.x1 = side * FUERA; b.y0 = alto(); b.y1 = alto(); b.ay = zig ? 0.75 : 0.22 + next(s) * 0.25; b.fy = zig ? 3 : 1 + Math.floor(next(s) * 2); } // cruza
  else if (tipo < 0.62) { b.x0 = -side * FUERA; b.x1 = side * FUERA; b.y0 = b.y1 = H - 0.45; b.d = -(1.7 + next(s) * 1.7); if (zig) { b.ay = 0.35; b.fy = 4; } } // se lanza y vuelve a subir
  else if (tipo < 0.82) { b.x0 = (next(s) * 2 - 1) * (W - 0.9); b.x1 = clamp(b.x0 + side * (0.4 + next(s)), -W + 0.7, W - 0.7); b.y0 = -0.5; b.y1 = H + 0.7; b.ax = zig ? 0.65 : 0.4; b.fx = zig ? 3 : 1.5; } // sale de las tumbas
  else { b.x0 = (next(s) - 0.5) * 1.2; b.x1 = side * FUERA; b.y0 = H - 0.5; b.y1 = alto(); b.d = -0.9; b.ay = zig ? 0.6 : 0.3; b.fy = zig ? 3 : 1; } // sale de la sombra de Moria
  if (k !== GIGANTE && !(tipo >= 0.62 && tipo < 0.82)) { const lo = Math.min(b.y0, b.y1) - b.ay + Math.min(0, b.d); if (lo < 0.55) { const q = 0.55 - lo; b.y0 += q; b.y1 += q; } const hi = Math.max(b.y0, b.y1) + b.ay * (b.d ? 0.5 : 1); if (hi > H - 0.2) { const q = hi - H + 0.2; b.y0 -= q; b.y1 -= q; } }
  Object.assign(b, extra); for (const q of ["x0", "x1", "y0", "y1", "ax", "ay", "d"]) b[q] = r2(b[q]);
  s.bats.push(b); return b;
}
/** Lo que trae cada oleada, revuelto: siempre salen dorados y relámpagos, nadie depende de la suerte. */
function mazo(s) {
  const c = NIVEL[s.level], n = s.ola, f = (n - 1) / 2, cada = mix(c.cada[0], c.cada[1], Math.min(1, f)) * (POR_GENTE[s.players.length] ?? 1), total = Math.round(LARGA / cada), pon = (k, q) => Array(q).fill(k);
  if (s.extras) return { cada: 0, lista: [] };
  if (n === OLEADAS) return { cada: 1500, lista: [RELAMPAGO, NORMAL, BOMBA, RELAMPAGO, NORMAL, BOMBA, RELAMPAGO, BOMBA] };
  const raros = [...pon(DORADO, n + 1), ...pon(RELAMPAGO, 2 + n), ...pon(BOMBA, Math.round(mix(c.bombas[0], c.bombas[1], f))), ...pon(FANTASMA, c.fantasmas ? c.fantasmas - 1 + (n > 1 ? 1 : 0) : 0)], lista = [...raros, ...pon(NORMAL, Math.max(4, total - raros.length))];
  for (let i = lista.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  for (let i = 0; i < 3; i++) if (lista[i] !== NORMAL) { const j = lista.lastIndexOf(NORMAL); [lista[i], lista[j]] = [lista[j], lista[i]]; } // los tres primeros, normales
  return { cada, lista };
}

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, ola: 0, extras: 0, over: false, rng: seed >>> 0, id: 0, wait: 0, abre: 0, mazo: [], cada: 0, sale: 0, bats: [], tiros: [], hechos: [], truenos: [], hecho: now, jugado: false,
    players: Array.from({ length: count }, () => ({ in: true, out: null, juega: true, vuelve: false, regresa: 0, score: 0, n: 0, listo: 0, stuns: [], inm: 0, rayos: 0, suelta: 0, golpes: 0, oros: 0, desde: 0 })) };
}
export const tirado = (p, t) => p.stuns.find((q) => t >= q.de && t < q.a) ?? null;
/** A quién se le puede aventar un rayo. */
export const blanco = (s, i, j, t) => i !== j && Boolean(s.players[j]) && s.players[j].in && t >= s.players[j].inm;

function empieza(s, now) {
  s.ola += s.extras ? 0 : 1; s.phase = "play"; s.at = s.abre = now; s.until = now + CAP; s.wait = 0; s.bats = []; s.tiros = []; s.hechos = []; s.truenos = []; s.hecho = now;
  const m = mazo(s); s.mazo = m.lista; s.cada = m.cada; s.sale = now + 500; s.van = 0;
  for (const p of s.players) { p.in = p.juega; p.vuelve = false; p.regresa = 0; p.listo = now; p.stuns = []; p.inm = 0; if (p.rayos) p.suelta = now + SUELTA; }
  if (s.extras) { for (const p of s.players) p.rayos = 0; s.sale = now + 900 + next(s) * 1900; }
  else if (s.ola === OLEADAS) { nace(s, GIGANTE, now + 700); s.sale = now + 1700; }
}
/** ¿Falta que salga algo? */
const falta = (s) => (s.extras ? s.van < INTENTOS && s.bats.every((b) => b.m === null) : s.mazo.length > 0 && !(s.ola === OLEADAS && s.bats.some((b) => b.k === GIGANTE && b.m !== null)));
/** Saca lo que toca: solo `VISTA` ms antes de que se vea. */
function saca(s, now) {
  while (s.sale - VISTA <= now && falta(s)) {
    if (s.extras) { const b = nace(s, DORADO, s.sale); s.van += 1; s.sale = Math.round(b.at + b.dur + 500 + next(s) * 1500); continue; }
    const k = s.mazo.shift(), c = NIVEL[s.level], b = nace(s, k, s.sale), copia = (at, dy) => { const { id, m, por, ...x } = b; nace(s, 0, at, { ...x, k: x.k, at: Math.round(at), y0: x.y0 + dy, y1: x.y1 + dy }); };
    if (k === DORADO && next(s) < c.junto) { copia(s.sale + 170, 0.1); s.bats.at(-1).k = BOMBA; } // la bomba lo viene siguiendo
    let q = 1; if (k === NORMAL && s.ola < OLEADAS && s.mazo[0] === NORMAL && next(s) < 0.2) { s.mazo.shift(); copia(s.sale + 190, 0); if (s.mazo[0] === NORMAL) { s.mazo.shift(); copia(s.sale + 380, 0); q = 2.5; } else q = 1.8; } // parvada
    s.sale = Math.round(s.sale + s.cada * q * (0.75 + next(s) * 0.5));
  }
}
const suma = (p, d, t) => { const antes = p.score; p.score = Math.max(0, p.score + d); if (p.score !== antes) p.desde = t; return p.score - antes; };

/** Un tiro: `d` = cuánto sumó · `k` = a qué le dio (null = a nada) · `robo` = quién se lo ganó. */
function dispara(s, { i, n, x, y, t }) {
  const p = s.players[i], di = (o) => s.hechos.push({ i, n, x, y, t, k: null, b: null, d: 0, ...o });
  if (!p.in || t < p.listo - 60 || tirado(p, t)) return di({ nada: true });
  let mejor = null, cerca = 1, robo = null;
  for (const b of s.bats) {
    const muerto = b.m !== null; if (muerto ? b.por === i || Math.abs(t - b.m) > 700 || t < b.at || t > b.at + b.dur : !vuela(b, t)) continue;
    const q = pos(b, t), e = Math.hypot(q.x - x, q.y - y) / radio(b, s.level); if (e > 1) continue; if (muerto) robo ??= b; else if (e < cerca || !mejor) { mejor = b; cerca = e; }
  }
  s.jugado = true;
  if (!mejor) { p.listo = t + (robo ? RECARGA : FALLA); return di(robo ? { robo: robo.por, b: robo.id } : {}); }
  p.listo = t + RECARGA; p.golpes += 1; let d = VALE[mejor.k];
  if (mejor.k === GIGANTE) { mejor.v -= 1; mejor.g = t; if (mejor.v <= 0) { d = ULTIMO; mejor.m = t; mejor.por = i; } } else { mejor.m = t; mejor.por = i; }
  if (mejor.k === DORADO) p.oros += 1; if (mejor.k === RELAMPAGO) { p.rayos = Math.min(3, p.rayos + 1); p.suelta = t + SUELTA; }
  if (malo(mejor.k)) p.stuns.push({ de: t, a: t + (mejor.k === BOMBA ? CHAMUSCA : TRISTE), k: mejor.k, por: i });
  di({ k: mejor.k, b: mejor.id, d: suma(p, d, t), fin: mejor.k === GIGANTE && mejor.m !== null });
}
/** Cuenta en orden los tiros hechos hasta esa hora. En la sala `hasta` = ahora − GRACIA; el teléfono los cuenta todos para adivinar. */
export function resuelve(s, hasta) { while (s.tiros.length && s.tiros[0].o <= hasta) { const q = s.tiros.shift(); s.hecho = Math.max(s.hecho, q.o); dispara(s, q); } }
export function mete(s, tiro) { let k = s.tiros.length; while (k && (s.tiros[k - 1].o > tiro.o || (s.tiros[k - 1].o === tiro.o && s.tiros[k - 1].t > tiro.t))) k--; s.tiros.splice(k, 0, tiro); }

function avienta(s, i, j, now) {
  const p = s.players[i], q = s.players[j]; p.rayos -= 1; p.suelta = p.rayos ? now + SUELTA : 0; const de = now + CAE; q.stuns.push({ de, a: de + RAYO, k: RELAMPAGO, por: i }); q.inm = de + RAYO + INMUNE; s.truenos.push({ i, j, at: now });
}
/** Se le acabó el tiempo con el rayo en la mano: cae en quien va ganando (nunca en uno mismo). */
function solo(s, i, now) {
  const van = s.players.flatMap((p, j) => (j !== i && p.in ? [j] : [])), libres = van.filter((j) => blanco(s, i, j, now)), p = s.players[i];
  if (!libres.length) { if (van.length) p.suelta = Math.min(...van.map((j) => s.players[j].inm)); else p.suelta = now + 1000; return; }
  const top = Math.max(...libres.map((j) => s.players[j].score)), ellos = libres.filter((j) => s.players[j].score === top); avienta(s, i, ellos[Math.floor(next(s) * ellos.length)], now);
}

/** `data` = { n, p: [x, y], t } un tiro · { r, t } el rayo a ese lugar. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !p.in || now < s.wait || !data || typeof data !== "object") return false;
  if (data.r !== undefined) { if (!Number.isInteger(data.r) || !p.rayos || now >= s.until || tirado(p, now) || !blanco(s, seat, data.r, now)) return false; avienta(s, seat, data.r, now); s.jugado = true; return true; }
  if (!Array.isArray(data.p)) return false; const { n, p: [x, y] } = data; let t = Number(data.t); if (!Number.isInteger(n) || n <= p.n || n > p.n + 400 || !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 40 || Math.abs(y) > 40) return false;
  if (!Number.isFinite(t)) t = now; t = Math.min(now, Math.max(t, now - VIEJO, s.abre, s.wait)); if (t > s.until || s.tiros.filter((q) => q.i === seat).length > 5) return false;
  p.n = n; mete(s, { i: seat, n, x: r2(x), y: r2(y), t, o: Math.min(now, Math.max(t, now - ATRAS, s.hecho + 1)) }); return true; // con internet lento el tiro vale donde lo viste, pero no le gana a quien ya contó
}
/** Un tiro no cambia nada hasta que se cuenta: a los demás les basta el tiro para verlo salir. */
export const ligero = (s, seat, data) => { if (data?.n === undefined) return null; const q = s.tiros.find((x) => x.i === seat && x.n === data.n); return q ? { tiro: q } : null; };

/** ¿Ya no queda nada que cazar? (las bombas que sobren se van solas) */
const vacio = (s, t) => (s.extras ? s.bats.some((b) => b.m !== null) || (s.van >= INTENTOS && s.bats.every((b) => t > b.at + b.dur)) : s.ola === OLEADAS ? s.bats.every((b) => b.k !== GIGANTE || b.m !== null || t > b.at + b.dur) : !s.mazo.length && s.bats.every((b) => b.m !== null || malo(b.k) || t > b.at + b.dur));

export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until;
  const w = [s.until + GRACIA]; if (s.tiros.length) w.push(s.tiros[0].o + GRACIA);
  if (s.until > s.at + CAP - 1) { if (falta(s)) w.push(s.sale - VISTA); for (const b of s.bats) if (b.m === null && !b.f) w.push(b.at + b.dur + 1); }
  for (const p of s.players) { if (p.in && p.rayos && s.until > s.at + CAP - 1) w.push(p.suelta); if (p.vuelve && !p.in && p.regresa) w.push(p.regresa); }
  return Math.max(Math.min(...w), s.wait);
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "cuenta" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") {
    resuelve(s, now - GRACIA); if (now < s.until) saca(s, now);
    for (const p of s.players) { if (p.vuelve && !p.in && p.regresa && now >= p.regresa) p.in = true; p.stuns = p.stuns.filter((q) => q.a > now - BORRA); }
    if (now < s.until) s.players.forEach((p, i) => { if (p.in && p.rayos && now >= p.suelta) solo(s, i, now); });
    s.hechos = s.hechos.filter((q) => q.t > now - BORRA); s.truenos = s.truenos.filter((q) => q.at > now - BORRA); for (const b of s.bats) if (b.m === null && now > b.at + b.dur) b.f = true; s.bats = s.bats.filter((b) => b.k === GIGANTE || (b.m === null ? b.at + b.dur : b.m) > now - BORRA);
    if (s.until > now && !s.tiros.length && vacio(s, now)) s.until = now; // desde aquí ya no se dispara; se espera por si viene un tiro atrasado
    if (now >= s.until + GRACIA && !s.tiros.length) { if (s.extras || s.ola >= OLEADAS) { s.phase = "fin"; s.at = now; s.until = now + FIN; } else { s.phase = "cuenta"; s.at = now; s.until = now + CUENTA; } }
    return;
  }
  // Se acabó: ¿hay UN primer lugar?
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.filter((p) => p.score === top);
  if (van.length > 1 && !s.extras && s.jugado) { s.extras = 1; for (const p of s.players) p.juega = p.in = van.includes(p); if (s.espera) s.espera = null; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return; }
  for (const p of s.players) p.vuelve = false; s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todo sigue donde iba, con 3, 2, 1. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; for (const q of ["at", "abre", "until", "sale", "hecho"]) s[q] += k; s.wait = now + SIGUE;
  for (const b of s.bats) { b.at += k; if (b.m !== null) b.m += k; if (b.g) b.g += k; } for (const q of s.tiros) { q.t += k; q.o += k; } for (const q of s.hechos) q.t += k; for (const q of s.truenos) q.at += k;
  for (const p of s.players) { for (const q of p.stuns) { q.de += k; q.a += k; } for (const q of ["listo", "inm", "suelta", "regresa"]) if (p[q]) p[q] += k; if (p.vuelve && !p.in && !p.regresa) p.regresa = s.wait + REGRESA; }
}
/** Los que se quedan siguen cazando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin lo que viene. Quien voló y ya regresó juega como si nada (y ese sacrificio ya no se enseña). */
export const view = ({ rng, mazo: m, sale, van, hecho, cada, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });

/** El marcador ES el resultado: más puntos, mejor lugar. Con los mismos, quien los juntó primero. */
export function places(s) {
  if (!s.over) return null; const rank = s.players.map((p, seat) => ({ seat, score: p.score, desde: p.desde })); rank.sort((a, b) => b.score - a.score || a.desde - b.desde || a.seat - b.seat);
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
