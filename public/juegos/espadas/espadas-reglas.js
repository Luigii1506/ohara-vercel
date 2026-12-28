// Reglas de «Duelo de espadas» (dueño 2026-12-27), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1 de puros reflejos: las dos se quedan quietas, en silencio. De pronto TODO se pone rojo (la señal) y la primera que toque corta a la otra.
//   · Quien toca antes de la señal pierde la ronda (`falta`). Hay amagos (rayo, cuervo, farol, brindis de Shanks) para que caigas.
//   · Cada teléfono mide su propia reacción: desde que ÉL pintó la señal hasta el toque. Así no gana quien tiene mejor internet.
//   · Nadie reacciona en menos de `MINIMO`: eso es adivinar (o un programa) y cuenta como adelantarse.
//   · Casi al mismo tiempo (`CASI`) = chocan las espadas y se repite. A la tercera ya no: decide el milisegundo.
//   · Nadie tocó = se repite; a la tercera decide la suerte, así un duelo nunca se queda parado.
//   · Cuándo llega la señal NUNCA sale en `view`: se enseña `VISTA` antes, para que en las dos pantallas pase a la vez.
// El teléfono manda { r: milisegundos de reacción | null si tocó antes de la señal, t: hora de la sala en que tocó }.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "espadas", MIN = 2, MAX = 2;
/** Lo que dura cada parte (ms). La entrada: el lago, llega una, llega la otra, frente a frente. */
export const TOMAS = { lago: 4200, entra: 3900, cara: 4600 }, INTRO = TOMAS.lago + TOMAS.entra * 2 + TOMAS.cara;
export const RONDA = 2900, CORTE = 6600, FALTA = 5400, CHOQUE = 4200, NADIE = 3000, FINAL = 9200;
export const VISTA = 450, MINIMO = 100, CASI = 12, LIMITE = 2600;
/** Lo más que se espera a la otra cuando una ya tocó (pudo tocar antes y tener lento el internet) y cuando una se adelantó. */
export const GRACIA = 900, GRACIA_FALTA = 220;
/** `espera` = cuánto puede tardar la señal · `amagos` = cuántos · `cerca` = lo menos entre el último amago y la señal. */
export const NIVEL = {
  1: { espera: [2600, 5600], amagos: [0, 0], cerca: 0, tipos: [] },
  2: { espera: [2600, 7600], amagos: [0, 1], cerca: 900, tipos: ["cuervo", "farol", "rayo"] },
  3: { espera: [2800, 9500], amagos: [1, 2], cerca: 750, tipos: ["cuervo", "farol", "rayo", "salud"] },
  4: { espera: [2600, 11500], amagos: [2, 4], cerca: 600, tipos: ["cuervo", "farol", "rayo", "salud", "azul"] },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (s, [a, b]) => a + next(s) * (b - a);

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 3;
  return { phase: "intro", at: now, until: now + INTRO, level, gana, round: 0, repes: 0, choques: 0, quietas: 0, over: false, wait: 0, rng: seed >>> 0, plan: [], ya: null, amago: null, cierra: null, vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, mejor: null, r: null, t: null, f: false, log: [] })) };
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };

/** Lo que va a pasar en esta espera: los amagos y, al final, la señal. */
function planea(s, now) {
  const { espera, amagos, cerca, tipos } = NIVEL[s.level], total = entre(s, espera), list = []; let n = Math.floor(entre(s, [amagos[0], amagos[1] + 1])), last = "";
  const libre = total - 1100 - cerca; n = Math.max(0, Math.min(n, Math.floor(libre / 1000) + (libre > 0 ? 1 : 0)));
  // Se reparten en lo que sobra: siempre a 1 s o más uno del otro.
  const sobra = libre - Math.max(0, n - 1) * 1000, cortes = Array.from({ length: n }, () => next(s)).sort((a, b) => a - b);
  cortes.forEach((c, i) => { const can = tipos.filter((k) => k !== last); last = can[Math.floor(next(s) * can.length)]; list.push({ k: last, at: Math.round(now + 1100 + c * sobra + i * 1000) }); });
  s.plan = [...list, { k: "ya", at: Math.round(now + total) }];
}
export function wakeAt(s) {
  if (s.over) return null; if (s.phase !== "guardia") return s.until; if (s.cierra !== null) return s.cierra;
  return s.plan.length ? s.plan[0].at - VISTA : s.ya + LIMITE + VISTA;
}

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "guardia" || p.t !== null || !data || typeof data !== "object") return false;
  p.t = Number.isFinite(data.t) ? Math.min(now, Math.max(now - 700, data.t)) : now;
  const r = Number.isInteger(data.r) ? data.r : null;
  if (r === null || r < MINIMO || s.ya === null || now < s.ya + r - 45) { p.f = true; s.cierra = Math.min(s.cierra ?? Infinity, now + GRACIA_FALTA); return true; } // antes de la señal, o más rápido de lo que se puede
  p.r = Math.min(r, 9999); s.cierra = s.players.every((q) => q.t !== null) ? now : Math.max(now, s.ya + p.r) + GRACIA; return true;
}
function resuelve(s, now) {
  const [a, b] = s.players, f = s.players.map((p) => p.f); let won, como = "corte", trampa = null;
  if (f[0] || f[1]) {
    como = "falta"; const malo = f[0] && f[1] ? (a.t === b.t ? (next(s) < 0.5 ? 0 : 1) : a.t < b.t ? 0 : 1) : f[0] ? 0 : 1; won = 1 - malo;
    if (s.amago && s.players[malo].t >= s.amago.at + 60 && s.players[malo].t < s.amago.at + 1100) trampa = s.amago.k;
  } else if (a.r === null && b.r === null) { s.quietas += 1; como = s.quietas > 2 ? "suerte" : "nadie"; won = como === "nadie" ? -1 : next(s) < 0.5 ? 0 : 1; }
  else if (a.r === null || b.r === null) won = a.r === null ? 1 : 0;
  else if (Math.abs(a.r - b.r) <= CASI && s.choques < 2) { s.choques += 1; como = "choque"; won = -1; }
  else won = a.r === b.r ? (next(s) < 0.5 ? 0 : 1) : a.r < b.r ? 0 : 1;
  s.players.forEach((p) => { p.log.push(p.f ? -1 : p.r); if (p.r !== null && !p.f) p.mejor = Math.min(p.mejor ?? Infinity, p.r); });
  if (won >= 0) s.players[won].w += 1;
  s.vs = { won, como, trampa, r: s.players.map((p) => (p.f ? null : p.r)), antes: f, fin: won >= 0 && s.players[won].w >= s.gana };
  pasa(s, "corte", now, s.vs.fin ? FINAL : { choque: CHOQUE, nadie: NADIE, falta: FALTA }[como] ?? CORTE);
}
const limpia = (s) => { for (const p of s.players) { p.r = p.t = null; p.f = false; } s.vs = s.ya = s.amago = s.cierra = null; s.plan = []; };
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; limpia(s); return pasa(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { limpia(s); pasa(s, "guardia", now, 0); return planea(s, now); }
  if (s.phase === "guardia") {
    if (s.cierra !== null || !s.plan.length) return resuelve(s, now);
    const q = s.plan.shift(); if (q.k === "ya") s.ya = q.at; else s.amago = q; return;
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  if (s.vs.won < 0) s.repes += 1; else { s.round += 1; s.repes = s.choques = s.quietas = 0; }
  limpia(s); pasa(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba; si estaban en guardia, se vuelven a preparar (nadie adivina la señal al regresar). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt);
  if (s.phase === "guardia" && s.cierra === null) { limpia(s); return pasa(s, "ronda", now, RONDA); }
  s.at += d; s.until += d; if (s.ya !== null) s.ya += d; if (s.cierra !== null) s.cierra += d;
}

/** Lo que ven TODOS: en guardia no se sabe cuándo viene la señal, ni si la otra ya tocó. */
export const view = ({ rng, plan, cierra, quietas, choques, ...s }) => ({ ...s, until: s.phase === "guardia" ? null : s.until, players: s.players.map(({ w, mejor }) => ({ in: true, out: null, w, mejor })) });

/** `score` = rondas ganadas · `ms` = su mejor reacción. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
/** Las reacciones de cada quien (−1 = se adelantó, null = no tocó), solo para Ohara: lib/chests/reactions.ts dice si parecen de una persona. */
export const registro = (s) => s.players.map((p) => ({ g: KEY, v: 1, level: s.level, t: p.log }));
