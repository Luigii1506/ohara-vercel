// Reglas de «Cuerda de fuego» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Ace y Sabo (Ohara chan disfrazada) hacen girar una cuerda de fuego y las cuatro la saltan. Un toque de la cuerda y quedas fuera.
//   · Medido de un video (dueño 2026-12-26): cinco vueltas lentas de 2.0 s para agarrar el ritmo, unas a 1.8 s y después cada vuelta dura
//     distinto (1.2 a 1.8 s). Una sola vida; se queda la última en pie. Normal (2) = ese ritmo, y sigue apretando para que siempre termine.
//   · Un botón: tocar = brinquito, MANTENER = más alto y más tiempo en el aire. Con la cuerda lenta conviene alto; con la rápida, bajito
//     (si no, la siguiente vuelta te agarra en el aire todavía bajando).
//   · A TODAS les pasa la misma cuerda a la misma hora. Trucos (`TRUCOS`): se frena arriba y cae de golpe, o baja rápido y llega frenada.
//   · Las últimas caen en la misma vuelta = desempate SOLO de ellas (máx. 3), que empieza ya rápido.
// El teléfono manda { j: número de salto, a: a qué hora saltó, p: cuánto mantuvo el anterior } y al soltar { j, h: cuánto lo mantuvo }.
// Cada vuelta se enseña `VISTA` ms antes de que empiece: saber el futuro no sirve.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "cuerda", MIN = 2, MAX = 4;
/** Salto: un toque dura `CORTO`; manteniendo `AGARRA` ms o más, `LARGO`. `PIE` = lo que tarda en despegar (y en aterrizar) lo suficiente. */
export const CORTO = 400, LARGO = 680, AGARRA = 260, PIE = 65, PELO = 75, ANTES = 110;
export const TOPE = 150000, SIGUE = 2600, VISTA = 550, QUIETA = 0.13;
/** La entrada (cuerda.js): la playa, Ace y Sabo, dos vueltas de muestra y 3, 2, 1. */
export const INTRO = 9600;
const EMPATE = 4400, FIN = 2600, GRACIA = 320, ESPERA = 700, ATRAS = 720, HEATS = 3, TOQUE = 70;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** calma = vueltas lentas del principio (de `lento` ms) · de → a = cuánto dura la vuelta después, en `en` vueltas · var = qué tanto cambia
 *  de una a otra · truco = qué tan seguido hace un truco. */
const NIVEL = {
  1: { calma: 5, lento: 2150, de: 1900, a: 950, en: 34, var: 0.08, truco: 0 },
  2: { calma: 5, lento: 2000, de: 1800, a: 800, en: 28, var: 0.2, truco: 0.15 },
  3: { calma: 4, lento: 1700, de: 1500, a: 690, en: 22, var: 0.24, truco: 0.28 },
  4: { calma: 2, lento: 1400, de: 1200, a: 580, en: 17, var: 0.28, truco: 0.4 },
};
/** Cómo va la cuerda en la vuelta: `b` = qué tan rápido llega al suelo (1 = parejo). */
const TRUCOS = [{ b: 2.3, k: 1.18 }, { b: 0.55, k: 0.95 }];

/** Cuánto dura en el aire un salto que se mantuvo `h` ms (null = sigue apretado). */
export const dura = (h) => (h === null ? LARGO : CORTO + (LARGO - CORTO) * Math.min(1, Math.max(0, (h - TOQUE) / (AGARRA - TOQUE))));
/** ¿Ese salto la libra a esa hora? */
export const libra = (j, t) => t >= j.a + PIE && t <= j.a + dura(j.h) - PIE;
export const cae = (j) => j.a + dura(j.h);
/** Dónde va la cuerda en una vuelta (0 = apenas pasó por el suelo, 0.5 = arriba, 1 = vuelve a pasar). */
export function giro(v, t) {
  const u = Math.min(1, Math.max(0, (t - (v.at - v.d)) / v.d)), q = u * u, c = q * u;
  return v.c + (1 - v.c) * ((c - 2 * q + u) * v.a + (3 * q - 2 * c) + (c - q) * v.b);
}

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, cap: 0, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, n: 0, wait: 0, vueltas: [], players: Array.from({ length: count }, fresh) };
}
const fresh = () => ({ in: true, out: null, n: 0, pelo: 0, cerca: 0, lvl: 0, end: 0, saltos: [] });
const alive = (p) => p.in && p.out === null;

/** Lo que dura la vuelta `n`. El desempate empieza a media partida (con dos para agarrar el ritmo). */
function vuelta(s, n) {
  const c = NIVEL[s.level], k = s.heat ? n + c.calma + c.en * 0.45 : n;
  if (s.heat && n <= 2) return { d: Math.round(c.de), b: 1 };
  if (k <= c.calma) return { d: c.lento, b: 1 };
  const f = (k - c.calma) / c.en, base = f < 1 ? c.de + (c.a - c.de) * f : c.a * Math.pow(0.982, k - c.calma - c.en);
  const truco = next(s) < c.truco * Math.min(1, f * 2.5) ? TRUCOS[next(s) < 0.6 ? 0 : 1] : null, d = base * (1 + (next(s) * 2 - 1) * c.var) * (truco?.k ?? 1);
  return { d: Math.round(Math.max(430, d)), b: truco?.b ?? 1 };
}
function otra(s) {
  const last = s.vueltas[s.vueltas.length - 1], { d, b } = vuelta(s, ++s.n);
  // Empieza a la velocidad que traía: la cuerda nunca da un tirón.
  s.vueltas.push(last ? { n: s.n, at: last.at + d, d, a: Math.round(Math.min(2.4, Math.max(0.35, (last.b * d) / last.d)) * 100) / 100, b, c: 0 } : { n: s.n, at: s.at + 500 + d, d, a: 0, b, c: QUIETA });
}

/** Cuándo se cuenta una vuelta: si todos la saltaron, luego luego; si a alguien le daría, se espera más por si su salto viene en camino (aquí un error
 *  te saca: nadie queda fuera por su internet). En los teléfonos no se nota: cada quien ve lo suyo al instante. */
const cuenta = (s, v) => v.at + (s.players.some((p) => alive(p) && !p.saltos.some((q) => libra(q, v.at))) ? ESPERA : GRACIA);
export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  const open = s.vueltas.find((v) => !v.r), last = s.vueltas[s.vueltas.length - 1];
  return Math.min(open ? cuenta(s, open) : Infinity, last.at - VISTA, s.cap + ESPERA);
}

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], j = data?.j; if (!p || s.phase !== "play" || !alive(p) || !Number.isInteger(j) || now < s.wait - 400) return false;
  const last = p.saltos[p.saltos.length - 1], hold = (h) => (Number.isFinite(h) ? Math.round(Math.min(AGARRA, Math.max(0, h))) : null);
  if (data.h !== undefined) { const h = hold(data.h); if (h === null || last?.i !== j || last.h !== null) return false; last.h = h; return true; }
  if (last && j <= last.i) return false;
  let a = Number(data.a); if (!Number.isFinite(a)) a = now;
  if (last && last.h === null) last.h = hold(data.p) ?? AGARRA; // se perdió el «ya solté»
  const done = s.vueltas.reduce((t, v) => (v.r ? Math.max(t, v.at) : t), 0);
  a = Math.round(Math.min(now, Math.max(a, now - ATRAS, done - LARGO)));
  if (last && a < cae(last)) { if (cae(last) - a > ANTES + 60) return false; a = Math.round(cae(last)); }
  p.saltos.push({ i: j, a, h: null }); if (p.saltos.length > 5) p.saltos.shift(); s.played = true;
  return true;
}

/** Pasa la cuerda: 1 = la saltó · 2 = la saltó por un pelo · 3 = le dio · 0 = ya estaba fuera. */
function pasa(s, v) {
  v.r = s.players.map((p) => {
    if (!alive(p)) return 0;
    const j = p.saltos.find((q) => libra(q, v.at));
    if (j) { p.n += 1; if (v.at - j.a <= PIE + PELO) { p.pelo += 1; return 2; } return 1; }
    p.cerca = Math.round(p.saltos.reduce((m, q) => Math.min(m, v.at < q.a + PIE ? q.a + PIE - v.at : v.at - cae(q) + PIE), 9999)); p.out = v.n; p.end = v.n; return 3;
  });
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.cap = now + TOPE; s.until = s.cap; s.vueltas = []; s.n = 0; s.wait = 0;
  for (const p of s.players) { p.saltos = []; p.out = p.in ? null : p.end; } otra(s);
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    for (const v of s.vueltas) if (!v.r) {
      if (cuenta(s, v) > now) break; // en orden: la siguiente espera a esta
      pasa(s, v);
      if (s.players.filter(alive).length <= 1) break;
    }
    if (s.players.filter(alive).length <= 1 || now >= s.cap + ESPERA) { for (const p of s.players) if (alive(p)) p.end = 1e6; s.phase = "fin"; s.at = now; s.until = now + FIN; s.vueltas = s.vueltas.filter((v) => v.r).slice(-2); return; }
    while (s.vueltas[s.vueltas.length - 1].at - VISTA <= now) otra(s);
    while (s.vueltas.length > 4 && s.vueltas[1].r) s.vueltas.shift();
    return;
  }
  // Terminó la ronda: ¿hay una sola primera?
  const live = s.players.filter((p) => p.in), best = Math.max(...live.map((p) => p.end)), tied = live.filter((p) => p.end === best);
  if (tied.length > 1 && s.heat < HEATS && (s.heat === 0 || s.played)) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; s.vueltas = []; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}

/** Después de una pausa la cuerda y quien iba en el aire siguen donde iban, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.cap += k; s.wait = now + SIGUE;
  for (const v of s.vueltas) v.at += k;
  for (const p of s.players) for (const j of p.saltos) j.a += k;
}

export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ saltos, ...p }) => ({ ...p, s: saltos[saltos.length - 1] ?? null })) }); // sin el azar; de cada quien, solo su último salto

/** Lugares: la última en pie; luego quien llegó más lejos en los desempates, quien duró más vueltas y quien falló por menos.
 *  `score` = vueltas que saltó. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lvl, p.end, p.n, -p.cerca, p.pelo], score: p.n }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
