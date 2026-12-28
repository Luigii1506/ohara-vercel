// Reglas de «Haki de armadura» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cuatro Ohara chan en un muelle; el barco pirata del fondo les dispara con sus cañones y las balas les CAEN encima (dueño
// 2026-12-26: «las rocas que sean bolas de un cañón pirata»). Hay que ponerse dura con haki justo cuando llega: con haki la bala se hace
// pedazos; sin haki, le quita un pedazo de vida.
//   · UNA sola barra: la vida. Mantener el haki la gasta poco a poco y NUNCA se recupera (dueño 2026-12-26, «como el original»).
//     Un golpe quita lo de ~2 s de haki: lo mejor es ponerse dura en el último instante.
//   · Zonas (dueño 2026-12-26: «fallo, good y perfect, súper calibrados con el círculo»), según cuánto antes de la bala te pusiste dura:
//       PERFECTO  de `PERFECTO` ms antes a `TARDE` ms después: no quita nada y la bala le regresa al barco.
//       BIEN      hasta `BIEN` ms antes (el amarillo): quita `CUESTA[1]`.
//       PRONTO    antes de eso (ya la traías puesta): aguanta, pero quita `CUESTA[4]` además de lo que gastó.
//       FALLO     sin haki: `GOLPE`.
//     El teléfono dibuja el blanco con ESTOS números; la cuenta perdona `MARGEN` ms más (un cuadro de pantalla): si lo viste verde, es verde.
//   · Un toque basta: aunque sueltes luego luego, el haki dura `MINIMO` ms o hasta que llega la bala (`pulsa`). Picarle muchas veces no
//     sirve: mientras sigue puesto cuenta desde el primer toque.
//   · A TODOS les disparan lo mismo, a la misma hora: nadie tiene más suerte. A veces vienen dos o tres seguidas, y no todas vuelan igual
//     de rápido: hay que ver la bala, no contar el compás.
//   · Se queda la última en pie. Todo va subiendo (más rápido y más seguido). Si al tope (`TOPE`) quedan varias, gana la de más
//     vida. Si las últimas caen a la vez (o empatan en vida), desempate SOLO de ellas (máx. 3).
//   · Ritmo medido del original: una tanda cada ~2 s → ~1.4 s, vuelo 1.2 s → 0.8 s, haki ~7 %/s, golpe ~13 %, ~40 s de juego.
//     Normal (2) = ese; Fácil más lento, Difícil y Extremo más rápido y con más seguidas.
// El teléfono manda { h: 1 | 0, t: hora de la sala } al ponerse o quitarse el haki. Las balas se enseñan poco antes de lanzarse
// (`queue` nunca sale en la vista): saber el futuro no sirve.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "haki", MIN = 2, MAX = 4;
export const VIDA = 100, GOLPE = 13, GASTO = 7, ATURDE = 150, PERFECTO = 120, TARDE = 60, BIEN = 320, MARGEN = 20, MINIMO = 360;
/** Vida que quita cada resultado: 1 = bien · 2 = le pegó · 3 = perfecto · 4 = muy pronto. */
export const CUESTA = { 1: 3, 2: GOLPE, 3: 0, 4: 7 };
export const RAMPA = 30000, TOPE = 90000, DESEMPATE = 30000, SIGUE = 2600, MECHA = 300;
/** La entrada (haki.js): el barco, la capitana Buggy, una bala de muestra y 3, 2, 1. */
export const INTRO = 9600;
const FIN = 2600, EMPATE = 4200, GRACIA = 320, ATRAS = 360, VISTA = 3200, BORRA = 1600, HEATS = 3, LATE = 1000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cada nivel: [al empezar, al llegar a RAMPA]. gap = cada cuánto cae una tanda (ms) · fly = cuánto tarda la bala en el aire ·
 *  two = qué tan seguido viene una segunda detrás · after = cuánto después llega la segunda. */
const NIVEL = {
  1: { gap: [2400, 1700], fly: [1400, 1000], two: [0, 0.1], after: [480, 400] },
  2: { gap: [2000, 1400], fly: [1200, 800], two: [0.05, 0.25], after: [420, 330] },
  3: { gap: [1750, 1150], fly: [1050, 700], two: [0.1, 0.32], after: [380, 300] },
  4: { gap: [1500, 950], fly: [900, 600], two: [0.15, 0.4], after: [340, 270] },
};
const mix = ([a, b], f) => a + (b - a) * f;
export function ritmo(level, f) {
  const c = NIVEL[level] ?? NIVEL[2], k = Math.min(1, Math.max(0, f)), late = Math.max(0, f - 1); // después de RAMPA sigue apretando: los perfectos no quitan vida, así que lo que acaba la partida es el ritmo
  return { gap: Math.round(Math.max(560, mix(c.gap, k) * (1 - Math.min(0.42, late * 0.42)))), fly: Math.round(mix(c.fly, k) * (1 - Math.min(0.15, late * 0.15))), two: mix(c.two, k) + Math.min(0.3, late * 0.3), after: Math.round(mix(c.after, k)) };
}
/** Qué tanto va (el desempate empieza ya rápido). Mayor que 1 = pasó RAMPA. */
const avance = (s, t) => (s.heat ? 0.6 + (t - s.at) / RAMPA : (t - s.at) / RAMPA);

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, cap: 0, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, id: 0, next: 0, done: now, wait: 0, shots: [], queue: [],
    players: Array.from({ length: count }, () => fresh(now)) };
}
const fresh = (now) => ({ vida: VIDA, on: false, in: true, out: null, stun: 0, last: now, hist: [[now, false]], hits: 0, blocks: 0, perf: 0, lvl: 0, end: 0 });
const alive = (p) => p.in && p.out === null;
/** ¿Desde cuándo tenía el haki puesto a esa hora? null = no lo tenía. */
export function desde(hist, t) { for (let i = hist.length - 1; i >= 0; i--) if (hist[i][0] <= t) return hist[i][1] ? hist[i][0] : null; return hist[0][1] ? hist[0][0] : null; }
/** ¿Tenía el haki puesto a esa hora? */
export function hakiAt(p, t) { for (let i = p.hist.length - 1; i >= 0; i--) if (p.hist[i][0] <= t) return p.hist[i][1]; return p.hist[0][1]; }

/** Se pone (`on`) o suelta el haki a la hora `t`: lo apunta en `hist`. Al soltar dura todavía hasta `MINIMO` desde que se puso, o hasta que
 *  le llega la bala. La usan la sala y el teléfono. */
export function pulsa(hist, on, t, shots) {
  const last = hist[hist.length - 1];
  if (on) { if (!last[1] && last[0] > t && hist.length > 1) hist.pop(); else if (!last[1]) hist.push([t, true]); return; } // todavía le duraba: sigue el mismo
  if (!last[1]) return;
  let fin = Math.max(t, last[0] + MINIMO); for (const d of shots) if (d.at + TARDE >= last[0] && d.at < fin) fin = Math.max(t, Math.min(fin, Math.max(d.at, last[0]) + 1));
  hist.push([fin, false]);
}
/** Cómo le fue con la bala que llega a las `at`: 1 = bien · 2 = le pegó · 3 = perfecto · 4 = muy pronto. */
export function veredicto(hist, at) {
  const on = desde(hist, at); if (on === null) return hist.some((h) => h[1] && h[0] > at && h[0] <= at + TARDE) ? 3 : 2;
  return at - on <= PERFECTO + MARGEN ? 3 : at - on <= BIEN + MARGEN ? 1 : 4;
}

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
  if (!p || s.phase !== "play" || !alive(p) || (data?.h !== 0 && data?.h !== 1 && typeof data?.h !== "boolean") || on === p.on || now < s.wait) return false; // en el 3, 2, 1 después de una pausa nadie se pone
  let t = Number(data.t); if (!Number.isFinite(t)) t = now;
  t = Math.min(now, Math.max(t, now - ATRAS, s.done + 1, p.last));
  if (t > s.cap) return false;
  if (on && t < p.stun) return false; // aturdida no se pone dura
  p.on = on; p.last = t; pulsa(p.hist, on, t, s.shots); s.played = true;
  return true;
}

function spawn(s, now) {
  while (s.next <= now + VISTA && s.next <= s.cap) {
    const c = ritmo(s.level, avance(s, s.next));
    const fly = Math.round(c.fly * (0.86 + next(s) * 0.34)); // unas vienen directas y otras muy altas
    s.queue.push({ id: ++s.id, at: s.next, f: fly });
    let end = s.next;
    for (let k = 0; k < 2 && next(s) < c.two * (k ? 0.6 : 1); k++) { end += c.after; s.queue.push({ id: ++s.id, at: end, f: fly }); }
    s.next = Math.round(end + c.gap * (0.85 + next(s) * 0.3)); // no siempre al mismo compás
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
    } // sin haki no pasa nada: la vida nunca se recupera
  }
}
function out(s, p, t) { p.out = t; p.end = t; p.on = false; p.vida = Math.max(0, p.vida); }
/** Le llega la bala a todos a la misma hora: `veredicto`, o 0 = ya estaba fuera. */
function land(s, d) {
  d.r = s.players.map((p) => {
    if (!alive(p)) return 0;
    const r = veredicto(p.hist, d.at); p.vida -= CUESTA[r];
    if (r === 2) { p.hits += 1; p.stun = d.at + ATURDE; } else { p.blocks += 1; s.played = true; if (r === 3) p.perf += 1; }
    if (p.vida <= 0) { p.vida = 0; out(s, p, d.at); }
    return r;
  });
}
/** Cuenta todo hasta `T`, en orden: cambios de haki, balas y quedarse sin vida. */
function settle(s, T) {
  while (s.done < T) {
    let e = T;
    for (const d of s.shots) if (!d.r && d.at > s.done && d.at < e) e = d.at;
    for (const p of s.players) if (alive(p)) for (const h of p.hist) if (h[0] > s.done && h[0] < e) e = h[0];
    spend(s, s.done, e); s.done = e;
    for (const d of s.shots) if (!d.r && d.at <= e) land(s, d);
  }
  for (const p of s.players) { while (p.hist.length > 1 && p.hist[1][0] <= s.done) p.hist.shift(); p.vida = Math.round(p.vida * 10) / 10; if (alive(p) && p.vida <= 0) out(s, p, s.done); }
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.cap = now + (s.heat ? DESEMPATE : TOPE); s.until = s.cap; s.shots = []; s.queue = []; s.done = now; s.wait = 0;
  s.next = now + ritmo(s.level, avance(s, now)).fly + MECHA + 900;
  for (const p of s.players) { const keep = { hits: p.hits, blocks: p.blocks, perf: p.perf, lvl: p.lvl, end: p.end, in: p.in }; Object.assign(p, fresh(now), keep); if (!p.in) p.out = p.end || now; }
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

export const view = ({ rng, queue, ...s }) => ({ ...s, players: s.players.map(({ hist, ...p }) => { const z = hist[hist.length - 1], y = z[1] ? z : hist[hist.length - 2]; return { ...p, ya: y?.[1] ? y[0] : 0, fin: y?.[1] && !z[1] ? z[0] : 0 }; }) }); // sin el azar, lo que viene ni el historial; `ya` = desde cuándo trae el haki · `fin` = hasta cuándo (0 = lo sigue apretando)

/** Lugares: quien aguantó más (la última en pie primero); luego quien llegó más lejos en los desempates, vida, perfectas y paradas.
 *  `score` = balas que paró con haki. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lvl, p.end, p.vida, p.perf, p.blocks, -p.hits], score: p.blocks }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
