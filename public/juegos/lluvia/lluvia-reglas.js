// Reglas de «Lluvia de tesoros» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cuatro Ohara chan en la cubierta, cada una en su carril con una canasta en la cabeza. Del cielo caen monedas (1), gemas (3),
// estrellas (5) y bombas: la bomba quita 4 y marea un momento (no se puede mover ni atrapar).
//   · Copiado del original en ritmo y forma (dueño 2026-12-26, medido de un video en «muy difícil»): caen `TOTAL` tesoros y se acaba
//     cuando cae el último (el teléfono enseña cuántos quedan). Gana quien junte más.
//   · A TODOS les cae lo mismo, a la misma hora y en el mismo lugar de su carril: nadie tiene un carril con más suerte.
//   · NUNCA caen dos tesoros a la vez: siempre se puede atrapar TODO (como el 100 % del original). Lo difícil son los PATRONES:
//     chorros que brincan de lado a lado, muros bomba-tesoro-bomba, una bomba justo donde estás, respiros, y al final una ráfaga.
//   · Cada carril tiene 3 lugares (izquierda, en medio, derecha). El teléfono manda a cuál se movió y a qué hora (la de la sala).
//   · Los niveles (1 Fácil … 4 Extremo = el «muy difícil» del original) cambian el compás, qué tan rápido caen y qué tanto brincan.
//   · Empate en primer lugar = desempate de `DESEMPATE` tesoros SOLO para ellos, las veces que haga falta (máx. 3; si nadie juega,
//     ya no se repite).
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "lluvia", MIN = 2, MAX = 4;
export const LUGARES = 3; // 0 izquierda · 1 en medio · 2 derecha
export const MONEDA = 0, GEMA = 1, ESTRELLA = 2, BOMBA = 3;
export const VALOR = [1, 3, 5, 0];
export const CASTIGO = 4, MAREO = 1000, DESEMPATE = 25, SIGUE = 2600;
/** Tesoros por partida según el nivel (las bombas aparte). */
export const TOTAL = { 1: 55, 2: 70, 3: 85, 4: 100 };
const INTRO = 4200, FIN = 2600, EMPATE = 4200, GRACIA = 320, ATRAS = 360, VISTA = 3600, BORRA = 1600, HEATS = 3, CAP = 240000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cada nivel: [al empezar, al final]. beat = el compás de los patrones (ms) · fall = cuánto tarda en caer · zig = qué tanto brinca
 *  de un lado al otro en los chorros. El avance es por tesoros (no por tiempo): empieza tranquilo, se pone denso y al final viene la
 *  ráfaga (`RAFAGA`). Extremo (dueño 2026-12-26: «se siente fácil, debe ser MUY difícil»): cae en 0.6 → 0.32 s, ráfaga de ~7 por
 *  segundo y trampas (`TRAMPA`). Medido con bots que deciden una cosa a la vez como una persona: quien reacciona en 0.3 s atrapa
 *  ~97 % en Fácil, ~83 % en Difícil y ~48 % en Extremo (con ~10 bombas); en Extremo uno muy rápido (0.18 s) ~76 %. */
const NIVEL = {
  1: { beat: [1000, 560], fall: [1750, 1250], zig: 0.12 },
  2: { beat: [760, 400], fall: [1450, 1000], zig: 0.25 },
  3: { beat: [520, 250], fall: [820, 460], zig: 0.5 },
  4: { beat: [380, 170], fall: [600, 320], zig: 0.75 },
};
const RAFAGA = 0.82, CALIENTA = 0.06, TRAMPA = { 1: 0, 2: 0, 3: 0.3, 4: 0.55 };
const mix = ([a, b], f) => a + (b - a) * f;
export function ritmo(level, f) {
  const c = NIVEL[level] ?? NIVEL[2], k = Math.min(1, Math.max(0, f));
  return { beat: Math.round(mix(c.beat, k) * (k >= RAFAGA ? 0.8 : 1)), fall: Math.round(mix(c.fall, k)), zig: c.zig };
}
/** Qué tanto va (por tesoros; el desempate empieza ya rápido). */
const avance = (s) => (s.heat ? 0.6 + (0.4 * s.made) / s.total : s.made / s.total);
const tesoro = (s) => { const x = next(s); return x < 0.05 ? ESTRELLA : x < 0.23 ? GEMA : MONEDA; };
const any3 = (s) => Math.floor(next(s) * LUGARES);
const other = (s, a) => { const b = Math.floor(next(s) * (LUGARES - 1)); return b >= a ? b + 1 : b; };

/** Un patrón: lista de [en qué compás, lugar, 0 tesoro | 1 bomba] y cuántos compases dura. Nunca dos tesoros al mismo tiempo. */
function patron(s, f) {
  const out = [], c = ritmo(s.level, f), rush = f >= RAFAGA; let spot = s.spot ?? 1;
  if (!s.heat && f < CALIENTA) { spot = any3(s); s.spot = spot; return { out: [[0, spot, 0]], len: 2.2 }; } // para calentar: de uno en uno
  const x = next(s);
  if (x < (rush ? 0.55 : 0.4)) { // chorro: uno tras otro, brincando
    const n = 3 + Math.floor(next(s) * (rush ? 6 : 4)); let dir = next(s) < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      if (i) { const y = next(s); if (y < c.zig) spot = spot === 1 ? (next(s) < 0.5 ? 0 : 2) : 2 - spot; else if (y < c.zig + 0.35) { spot += dir; if (spot < 0 || spot >= LUGARES) { dir = -dir; spot += 2 * dir; } } else if (y < 0.88) spot = other(s, spot); }
      out.push([i, spot, 0]);
    }
    // Trampa (Difícil y Extremo): medio compás después, una bomba donde acabas de atrapar si el siguiente va en otro lado. Quien se tarda
    // en irse ya no solo pierde el tesoro: le cae la bomba.
    if (TRAMPA[s.level]) for (let i = 0; i + 1 < n; i++) if (out[i][1] !== out[i + 1][1] && next(s) < TRAMPA[s.level]) out.push([i + 0.5, out[i][1], 1]);
    s.spot = spot; return { out, len: n };
  }
  if (x < (rush ? 0.85 : 0.65)) { // muro: bomba-tesoro-bomba (o bomba-bomba-tesoro), una o varias filas
    const n = 1 + Math.floor(next(s) * (s.level >= 3 ? 3 : 2)); spot = other(s, spot);
    for (let i = 0; i < n; i++) { if (i && next(s) < 0.6) spot = other(s, spot); for (let k = 0; k < LUGARES; k++) out.push([i * 1.4, k, k === spot ? 0 : 1]); }
    s.spot = spot; return { out, len: (n - 1) * 1.4 + 1 };
  }
  if (x < (rush ? 1 : 0.86)) { // te sacan de donde estás: bomba en tu lugar y el tesoro en otro, a la vez
    const n = 1 + Math.floor(next(s) * 2);
    for (let i = 0; i < n; i++) { const t = other(s, spot); out.push([i * 1.2, spot, 1], [i * 1.2, t, 0]); spot = t; }
    s.spot = spot; return { out, len: (n - 1) * 1.2 + 1 };
  }
  spot = any3(s); s.spot = spot; return { out: [[0, spot, 0]], len: 2.2 }; // respiro
}
function spawn(s, now) {
  while (s.made < s.total && s.next <= now + VISTA) {
    const f = avance(s), c = ritmo(s.level, f), { out, len } = patron(s, f); let last = s.next;
    out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (const [b, spot, bomb] of out) {
      const at = Math.round(s.next + b * c.beat);
      if (!bomb) { if (s.made >= s.total) continue; s.made += 1; last = at; } else if (s.made >= s.total && at > last) continue;
      s.drops.push({ id: ++s.id, at, f: c.fall, s: spot, k: bomb ? BOMBA : tesoro(s) });
    }
    s.next = Math.round(s.next + (len + 0.45) * c.beat + (!s.heat && f > CALIENTA && f < RAFAGA && next(s) < 0.1 ? 1.4 * c.beat : 0));
    if (s.made >= s.total) s.until = last + 120; // se acaba cuando cae el último tesoro
  }
}

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, id: 0, next: 0, done: now, wait: 0, drops: [], total: TOTAL[level], made: 0, spot: 1,
    players: Array.from({ length: count }, () => ({ slot: 1, score: 0, hs: 0, caught: 0, bombs: 0, lvl: 0, in: true, dizzy: 0, last: 0, hist: [[now, 1]] })) };
}
/** Dónde estaba a esa hora. */
function slotAt(p, t) { for (let i = p.hist.length - 1; i >= 0; i--) if (p.hist[i][0] <= t) return p.hist[i][1]; return p.hist[0][1]; }

export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  let w = s.until + GRACIA;
  const open = s.drops.find((d) => !d.r); if (open) w = Math.min(w, open.at + GRACIA);
  if (s.made < s.total) w = Math.min(w, s.next - VISTA + 400); // pide más antes de que se vean
  return w;
}

/** `data` = { s: a qué lugar, t: a qué hora (la de la sala) }. Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], to = data?.s;
  if (!p || s.phase !== "play" || !p.in || !Number.isInteger(to) || to < 0 || to >= LUGARES || to === p.slot) return false;
  let t = Number(data.t); if (!Number.isFinite(t)) t = now;
  t = Math.min(now, Math.max(t, now - ATRAS, s.done + 1, p.last));
  if (t < p.dizzy || t > s.until) return false; // mareada no se mueve
  p.slot = to; p.last = t; p.hist.push([t, to]); s.played = true;
  return true;
}

/** Lo que cayó: 1 = la atrapó · 2 = le cayó la bomba · 0 = no. */
function land(s, d) {
  d.r = s.players.map((p) => {
    if (!p.in || d.at < p.dizzy || slotAt(p, d.at) !== d.s) return 0;
    if (d.k === BOMBA) { p.bombs += 1; p.dizzy = d.at + MAREO; if (s.heat) p.hs = Math.max(0, p.hs - CASTIGO); else p.score = Math.max(0, p.score - CASTIGO); return 2; }
    if (s.heat) p.hs += VALOR[d.k]; else p.score += VALOR[d.k];
    p.caught += 1; s.played = true; return 1;
  });
  s.done = d.at;
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.until = now + CAP; s.drops = []; s.done = now; s.wait = 0;
  s.total = s.heat ? DESEMPATE : TOTAL[s.level] ?? TOTAL[2]; s.made = 0; s.spot = 1;
  s.next = now + ritmo(s.level, avance(s)).fall + 600;
  for (const p of s.players) { p.dizzy = 0; p.last = now; p.hist = [[now, p.slot]]; if (p.in && s.heat) p.hs = 0; }
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    for (const d of s.drops) if (!d.r && d.at + GRACIA <= now) land(s, d);
    for (const p of s.players) while (p.hist.length > 1 && p.hist[1][0] <= s.done) p.hist.shift();
    s.drops = s.drops.filter((d) => !d.r || d.at > now - BORRA);
    spawn(s, now);
    if (now >= s.until + GRACIA && s.drops.every((d) => d.r)) { s.phase = "fin"; s.at = now; s.until = now + FIN; }
    return;
  }
  // Cayó el último tesoro: ¿hay un primer lugar?
  const pts = (p) => (s.heat ? p.hs : p.score), live = s.players.filter((p) => p.in), top = Math.max(...live.map(pts)), tied = live.filter((p) => pts(p) === top);
  if (tied.length > 1 && s.heat < HEATS && (s.heat === 0 || s.played)) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`): lo que ya venía cayendo se queda arriba (`o` = dónde iba) hasta seguir. */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.next += k; s.done += k; s.wait = now + SIGUE;
  for (const x of s.drops) { if (!x.r && pausedAt > x.at - x.f) x.o = Math.round(((pausedAt - x.at + x.f) / x.f) * 100) / 100; x.at += k; }
  for (const p of s.players) { if (p.dizzy) p.dizzy += k; p.last += k; for (const h of p.hist) h[0] += k; }
}

export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ hist, ...p }) => p) }); // sin el azar ni el historial

/** Lugares: más puntos; en empate, quien llegó más lejos en los desempates, luego su último desempate, luego lo atrapado y menos bombas. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.score, p.lvl, p.hs, p.caught, -p.bombs], score: p.score }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
