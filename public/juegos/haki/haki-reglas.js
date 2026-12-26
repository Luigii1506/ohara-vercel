// Reglas de «Haki de armadura» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cuatro Ohara chan en la cubierta; los cañones están atrás, en la tarima de la capitana: disparan al cielo y la bala le CAE encima.
// Hay que ponerse dura con haki justo cuando llega: con haki no le pasa nada; sin haki, la bala le quita vida y la aturde un momento.
//   · Mantener el haki GASTA vida poco a poco; sin haki se recupera. Lo mejor es ponerse dura en el último instante.
//   · A TODOS les disparan lo mismo, a la misma hora: nadie tiene un cañón con más suerte.
//   · Hay amagos (el cañón truena pero no sale bala: quien se puso dura antes, gastó de más) y balas dobles, una tras otra.
//   · Se queda la última en pie. Todo va subiendo; después de `DURA` ya no se recupera vida. Si al tope (`TOPE`) quedan varias,
//     gana la de más vida. Si las últimas caen a la vez (o empatan en vida), desempate SOLO de ellas (máx. 3).
//   · Los niveles (1 Fácil … 4 Extremo) cambian qué tan seguido y qué tan rápido disparan, cuántos amagos y cuántas dobles.
// El teléfono manda { h: 1 | 0, t: hora de la sala } al ponerse o quitarse el haki. Las balas se enseñan poco antes de disparar
// (`queue` nunca sale en la vista): saber el futuro no sirve.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "haki", MIN = 2, MAX = 4;
export const BALA = 0, AMAGO = 1;
export const VIDA = 100, GOLPE = 34, GASTO = 28, RECUPERA = 6, ATURDE = 650;
export const DURA = 60000, TOPE = 120000, DESEMPATE = 30000, SIGUE = 2600, MECHA = 600;
const INTRO = 4200, FIN = 2600, EMPATE = 4200, GRACIA = 320, ATRAS = 360, VISTA = 3200, BORRA = 1600, HEATS = 3, LATE = 1000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cada nivel: [al empezar, al llegar a DURA]. gap = cada cuánto dispara (ms) · fly = cuánto tarda la bala · fake = qué parte son
 *  amagos · two = qué tan seguido viene una segunda bala detrás · after = cuánto después llega la segunda. */
const NIVEL = {
  1: { gap: [2300, 1250], fly: [1500, 1000], fake: [0, 0.1], two: [0, 0.12], after: [700, 520] },
  2: { gap: [1950, 1000], fly: [1300, 860], fake: [0.06, 0.18], two: [0.06, 0.22], after: [620, 440] },
  3: { gap: [1650, 820], fly: [1150, 730], fake: [0.12, 0.24], two: [0.12, 0.3], after: [540, 380] },
  4: { gap: [1400, 680], fly: [1000, 620], fake: [0.16, 0.3], two: [0.2, 0.4], after: [470, 330] },
};
const mix = ([a, b], f) => a + (b - a) * f;
export function ritmo(level, f) {
  const c = NIVEL[level] ?? NIVEL[2], k = Math.min(1, Math.max(0, f)), late = Math.max(0, f - 1); // después de DURA sigue apretando un poco
  return { gap: Math.round(Math.max(520, mix(c.gap, k) * (1 - late * 0.25))), fly: Math.round(mix(c.fly, k)), fake: mix(c.fake, k), two: mix(c.two, k), after: Math.round(mix(c.after, k)) };
}
/** Qué tanto va (el desempate empieza ya rápido). Mayor que 1 = pasó DURA. */
const avance = (s, t) => (s.heat ? 0.6 + (t - s.at) / DURA : (t - s.at) / DURA);
/** Cuánta vida recupera por segundo sin haki a esa hora: nada después de DURA. */
export const recupera = (s, t) => (avance(s, t) >= 1 ? 0 : RECUPERA);

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, cap: 0, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, id: 0, next: 0, done: now, wait: 0, shots: [], queue: [],
    players: Array.from({ length: count }, () => fresh(now)) };
}
const fresh = (now) => ({ vida: VIDA, on: false, in: true, out: null, stun: 0, last: now, hist: [[now, false]], hits: 0, blocks: 0, lvl: 0, end: 0 });
const alive = (p) => p.in && p.out === null;
/** ¿Tenía el haki puesto a esa hora? */
export function hakiAt(p, t) { for (let i = p.hist.length - 1; i >= 0; i--) if (p.hist[i][0] <= t) return p.hist[i][1]; return p.hist[0][1]; }

export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  let w = Math.min(s.cap, s.done + LATE) + GRACIA;
  const q = s.queue[0]; if (q) w = Math.min(w, q.at - q.f - MECHA);
  const open = s.shots.find((d) => !d.r); if (open) w = Math.min(w, open.at + GRACIA);
  for (const p of s.players) if (alive(p) && hakiAt(p, s.done)) w = Math.min(w, s.done + (p.vida / GASTO) * 1000 + GRACIA); // se queda sin aguante
  if (s.next <= s.cap) w = Math.min(w, s.next - VISTA + 400);
  return w;
}

/** `data` = { h: 1 | 0, t: a qué hora (la de la sala) }. Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], on = data?.h === 1 || data?.h === true;
  if (!p || s.phase !== "play" || !alive(p) || (data?.h !== 0 && data?.h !== 1 && typeof data?.h !== "boolean") || on === p.on) return false;
  let t = Number(data.t); if (!Number.isFinite(t)) t = now;
  t = Math.min(now, Math.max(t, now - ATRAS, s.done + 1, p.last));
  if (t > s.cap) return false;
  if (on && t < p.stun) return false; // aturdida no se pone dura
  p.on = on; p.last = t; p.hist.push([t, on]); s.played = true;
  return true;
}

function spawn(s, now) {
  while (s.next <= now + VISTA && s.next <= s.cap) {
    const c = ritmo(s.level, avance(s, s.next));
    s.queue.push({ id: ++s.id, at: s.next, f: c.fly, k: next(s) < c.fake ? AMAGO : BALA });
    if (next(s) < c.two) s.queue.push({ id: ++s.id, at: s.next + c.after, f: c.fly, k: BALA });
    s.next += c.gap + (next(s) - 0.5) * c.gap * 0.35; // no siempre al mismo compás
    s.next = Math.round(s.next);
  }
  s.queue.sort((a, b) => a.at - b.at);
  // Se enseña poco antes de que se encienda la mecha.
  while (s.queue.length && s.queue[0].at - s.queue[0].f - MECHA <= now) s.shots.push(s.queue.shift());
}

/** Vida de cada quien de `from` a `to` (sin cambios de haki en medio). */
function spend(s, from, to) {
  if (to <= from) return;
  for (const p of s.players) {
    if (!alive(p)) continue;
    if (hakiAt(p, from)) {
      const need = (p.vida / GASTO) * 1000;
      if (need <= to - from) { p.vida = 0; out(s, p, Math.round(from + need)); continue; }
      p.vida -= (GASTO * (to - from)) / 1000;
    } else p.vida = Math.min(VIDA, p.vida + (recupera(s, from) * (to - from)) / 1000);
  }
}
function out(s, p, t) { p.out = t; p.end = t; p.on = false; p.vida = Math.max(0, p.vida); }
/** Le llega la bala a todos a la misma hora: 1 = la paró con haki · 2 = le pegó · 0 = ya estaba fuera o fue amago. */
function land(s, d) {
  d.r = s.players.map((p) => {
    if (!alive(p) || d.k === AMAGO) return 0;
    if (hakiAt(p, d.at)) { p.blocks += 1; s.played = true; return 1; }
    p.hits += 1; p.vida -= GOLPE; p.stun = d.at + ATURDE;
    if (p.vida <= 0) { p.vida = 0; out(s, p, d.at); }
    return 2;
  });
}
/** Cuenta todo hasta `T`, en orden: cambios de haki, balas y quedarse sin aguante. */
function settle(s, T) {
  while (s.done < T) {
    let e = T;
    for (const d of s.shots) if (!d.r && d.at > s.done && d.at < e) e = d.at;
    for (const p of s.players) if (alive(p)) for (const h of p.hist) if (h[0] > s.done && h[0] < e) e = h[0];
    spend(s, s.done, e); s.done = e;
    for (const d of s.shots) if (!d.r && d.at <= e) land(s, d);
  }
  for (const p of s.players) { while (p.hist.length > 1 && p.hist[1][0] <= s.done) p.hist.shift(); p.vida = Math.round(p.vida * 10) / 10; }
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.cap = now + (s.heat ? DESEMPATE : TOPE); s.until = s.cap; s.shots = []; s.queue = []; s.done = now; s.wait = 0;
  s.next = now + ritmo(s.level, avance(s, now)).fly + MECHA + 900;
  for (const p of s.players) { const keep = { hits: p.hits, blocks: p.blocks, lvl: p.lvl, end: p.end, in: p.in }; Object.assign(p, fresh(now), keep); if (!p.in) p.out = p.end || now; }
}
/** Ya no puede seguir: queda una (o ninguna), o llegó al tope. */
function decided(s, now) { const left = s.players.filter(alive); return left.length <= 1 || now >= s.cap + GRACIA; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    settle(s, Math.min(now - GRACIA, s.cap));
    s.shots = s.shots.filter((d) => !d.r || d.at > now - BORRA);
    if (decided(s, now)) { for (const p of s.players) if (alive(p)) p.end = Number.MAX_SAFE_INTEGER; s.phase = "fin"; s.at = now; s.until = now + FIN; return; }
    spawn(s, now);
    return;
  }
  // Terminó la ronda: ¿hay una sola primera?
  const live = s.players.filter((p) => p.in), key = (p) => [p.end, p.vida], best = live.reduce((a, p) => (cmp(key(p), key(a)) > 0 ? p : a), live[0]);
  const tied = live.filter((p) => cmp(key(p), key(best)) === 0);
  if (tied.length > 1 && s.heat < HEATS && (s.heat === 0 || s.played)) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`): las balas en el aire se quedan donde iban (`o`). */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.cap += k; s.next += k; s.done += k; s.wait = now + SIGUE;
  for (const x of s.shots) { if (!x.r && pausedAt > x.at - x.f) x.o = Math.round(((pausedAt - x.at + x.f) / x.f) * 100) / 100; x.at += k; }
  for (const x of s.queue) x.at += k;
  // Nadie se queda con el haki puesto durante la pausa ni se gasta vida mientras tanto.
  for (const p of s.players) { if (p.stun) p.stun += k; p.last += k; for (const h of p.hist) h[0] += k; if (p.on && alive(p)) { const t = Math.max(p.last, s.done + 1); p.on = false; p.hist.push([t, false]); p.last = t; } }
}

export const view = ({ rng, queue, ...s }) => ({ ...s, players: s.players.map(({ hist, ...p }) => p) }); // sin el azar, lo que viene ni el historial

/** Lugares: quien aguantó más (la última en pie primero); luego quien llegó más lejos en los desempates, vida y balas paradas.
 *  `score` = balas que paró con haki. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lvl, p.end, p.vida, p.blocks, -p.hits], score: p.blocks }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
