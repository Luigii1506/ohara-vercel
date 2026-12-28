// Reglas de «El Mantra de Enel» (dueño 2026-12-27, «¿Qué carta es?»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Sale el dibujo de una carta tapado por la tormenta y se va aclarando; hay 4 nombres y se toca UNO.
//   · Mientras antes le atines, más puntos (1000 → 200). Fallar = te cae un rayo: 0 puntos en esa carta y pierdes tu racha.
//   · «¡Primero!» +100 a quien le atinó antes que todos · racha de aciertos +50…+200 · la última carta vale doble.
//   · Empate en primer lugar = otra carta solo ellos (máx. 3); si sigue, gana quien tardó menos y, si no, la suerte.
// Las cartas las arma Ohara (lib/chests/mantra.ts) y llegan en `options.lote`: [{ u, k, m, op, ok, n, c }]
//   u = el dibujo cifrado (todos los teléfonos lo bajan antes) · k = la llave de cada etapa y, al final, la de la carta completa
//   m = cómo se destapa · op = los 4 nombres · ok = cuál es · n y c = nombre y código.
// NADA que diga cuál es sale en `view` antes de tiempo: cada llave sale `VISTA` ms antes de su etapa y la respuesta hasta el final.
// El teléfono manda { c: qué carta, i: 0–3, t: ms desde que se empezó a ver }.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "mantra", MIN = 2, MAX = 4;
/** La entrada (ms): el arca en la tormenta, Enel, llegan los cuatro, se abre el marco. */
export const TOMAS = { arca: 4300, enel: 4200, gente: 4200, marco: 2800 }, INTRO = TOMAS.arca + TOMAS.enel + TOMAS.gente + TOMAS.marco;
/** Antes de cada carta: `LLEGA` hasta que se empieza a ver; los nombres salen `NOMBRES` antes. */
export const LLEGA = 2300, NOMBRES = 1000, SALE = 4600, SALE_FIN = 5600, EMPATE = 3400;
export const VISTA = 400, GRACIA = 700, CIERRA = 650, SIGUE = 3000, HEATS = 3;
/** Cuánto dura cada carta. */
export const TIEMPO = { 1: 12000, 2: 10000, 3: 8500, 4: 7000 };
/** Cuándo empieza cada etapa del dibujo (parte del tiempo). */
export const ETAPAS = [0, 0.13, 0.28, 0.45, 0.63, 0.81];
export const MODOS = ["nube", "cerca", "pedazos", "relampago"];
export const MAXIMO = 1000, MINIMO = 200, PRIMERO = 100, RACHA = [0, 0, 50, 100, 150, 200];

/** Lo que vale atinarle a los `t` ms. */
export const vale = (t, T) => Math.round((MAXIMO - (MAXIMO - MINIMO) * Math.min(1, Math.max(0, t / T))) / 10) * 10;
export const extra = (racha) => RACHA[Math.min(racha, RACHA.length - 1)];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function create(count, seed, now, options) {
  const lote = Array.isArray(options?.lote) ? options.lote : []; if (lote.length < 2) throw new Error("mantra: faltan las cartas");
  const level = TIEMPO[options?.level] ? options.level : 2, pide = [5, 6, 8].includes(options?.cartas) ? options.cartas : 6;
  return {
    phase: "intro", at: now, until: now + INTRO, wait: 0, over: false, level, T: TIEMPO[level], total: Math.min(pide, lote.length - 1), i: -1, heat: 0, abre: 0, e: 0, cierra: null, fin: null, rng: seed >>> 0, lote,
    players: Array.from({ length: count }, () => ({ in: true, out: null, pts: 0, bien: 0, racha: 0, ms: 0, d: 0, luz: 0, r: null })),
  };
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
export const doble = (s) => !s.heat && s.i === s.total - 1;
/** A qué hora empieza la etapa `n`. */
export const etapa = (s, n) => s.abre + Math.round(ETAPAS[n] * s.T);

function carta(s, now) {
  s.i += 1; s.e = 0; s.cierra = null; s.fin = null; for (const p of s.players) p.r = null;
  pasa(s, "play", now, LLEGA + s.T + GRACIA); s.abre = now + LLEGA;
}
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "play") return s.until;
  const fin = Math.min(s.until, s.cierra ?? Infinity); return s.e < ETAPAS.length ? Math.min(fin, etapa(s, s.e) - VISTA) : fin;
}

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p?.in || s.phase !== "play" || p.r || !data || typeof data !== "object" || data.c !== s.i || ![0, 1, 2, 3].includes(data.i)) return false;
  const llega = now - s.abre; if (llega < 0 || now < s.wait) return false;
  // La hora es la de su dedo; la sala no le cree más de 900 ms antes de que llegó.
  const t = Math.round(Math.max(0, Math.min(llega, Math.max(llega - 900, Number.isFinite(data.t) ? data.t : llega)))); if (t > s.T) return false;
  const bien = data.i === s.lote[s.i].ok; p.r = { i: data.i, t, bien, g: 0, x: 0, primero: false };
  if (bien) {
    const k = doble(s) ? 2 : 1; if (!s.heat) { p.racha += 1; p.bien += 1; p.ms += t; }
    p.r.g = vale(t, s.T) * k; p.r.x = s.heat ? 0 : extra(p.racha) * k; if (s.heat) p.d += p.r.g; else p.pts += p.r.g + p.r.x;
  } else if (!s.heat) p.racha = 0;
  if (s.players.every((q) => !q.in || q.r)) s.cierra = Math.min(s.until, now + CIERRA);
  return true;
}
/** Se acabó esa carta: quién fue el primero y qué carta era. */
function cierra(s, now) {
  const buenos = s.players.filter((p) => p.in && p.r?.bien).sort((a, b) => a.r.t - b.r.t), q = s.lote[s.i];
  if (buenos.length && !s.heat && s.players.filter((p) => p.in).length > 1 && buenos[0].r.t !== buenos[1]?.r.t) { const g = PRIMERO * (doble(s) ? 2 : 1); buenos[0].r.primero = true; buenos[0].r.x += g; buenos[0].pts += g; }
  for (const p of s.players) if (p.in && !p.r && !s.heat) p.racha = 0;
  s.fin = { ok: q.ok, n: q.n, c: q.c }; pasa(s, "sale", now, s.heat || doble(s) ? SALE_FIN : SALE);
}
/** Quiénes siguen empatados en primer lugar. */
function punteros(s) { const live = s.players.filter((p) => p.in), top = Math.max(...live.map((p) => p.pts)), uno = live.filter((p) => p.pts === top), d = Math.max(...uno.map((p) => p.d)); return uno.filter((p) => p.d === d); }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return carta(s, now);
  if (s.phase === "play") {
    if (now >= Math.min(s.until, s.cierra ?? Infinity)) return cierra(s, now);
    while (s.e < ETAPAS.length && now >= etapa(s, s.e) - VISTA) s.e += 1; return;
  }
  if (!s.heat && s.i < s.total - 1) return carta(s, now);
  const top = punteros(s); if (top.length === 1) return acaba(s, now);
  if (s.heat >= HEATS || s.i >= s.lote.length - 1) { // ni así: el que tardó menos y, si no, la suerte
    const ms = Math.min(...top.map((p) => p.ms)), rap = top.filter((p) => p.ms === ms); rap[Math.floor(next(s) * rap.length)].luz = 1; return acaba(s, now);
  }
  s.heat += 1; for (const p of s.players) if (!top.includes(p)) p.in = false; pasa(s, "empate", now, EMPATE);
}
const acaba = (s, now) => { s.phase = "over"; s.over = true; s.at = s.until = now; };

/** Después de una pausa: 3, 2, 1 y la carta sigue donde iba (mientras, la tapa la nube). */
export function resume(s, now, pausedAt) {
  if (s.over) return; let d = Math.max(0, now - pausedAt); if (s.phase === "play") { s.wait = now + SIGUE; d += SIGUE; s.abre += d; if (s.cierra !== null) s.cierra += d; else if (s.i >= 0 && s.players.every((q) => !q.in || q.r)) s.cierra = now + SIGUE + CIERRA; }
  s.at += d; s.until += d;
}

/** Lo que ven TODOS. De quien ya contestó se sabe si le atinó, pero no qué nombre tocó. */
export function view({ rng, lote, e, cierra, players, ...s }) {
  const q = lote[s.i], ver = s.phase === "sale" || s.phase === "over", play = s.phase === "play";
  return {
    ...s, lista: lote.map((c) => c.u), m: q?.m ?? null, doble: doble(s), op: play || ver ? q?.op ?? null : null, k: q && (play || ver) ? (ver ? q.k : q.k.slice(0, e)) : [],
    players: players.map(({ d, luz, r, ...p }) => ({ ...p, r: r && { t: r.t, bien: r.bien, g: r.g, x: r.x, ...(ver ? { i: r.i, primero: r.primero } : {}) } })),
  };
}
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.pts - a.p.pts || b.p.d - a.p.d || b.p.luz - a.p.luz || a.p.ms - b.p.ms || a.seat - b.seat).map(({ seat, p }, k) => ({ seat, place: k + 1, score: p.pts }));
}
